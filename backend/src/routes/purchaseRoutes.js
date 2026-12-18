import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { applyStockAdjustment, receivePurchaseItemsIntoStock } from '../inventory/inventoryService.js';
import { getActorDisplayName, round2, summarizeEntityLedger, getSupplierTransactionsMerged } from '../utils/ledgerHelper.js';

const router = express.Router();

function enrichSupplierSummary(supplier) {
  const txs = getSupplierTransactionsMerged(db, supplier.id);
  const summary = summarizeEntityLedger(txs, {
    addTypes: ['purchase_add', 'credit_add'],
    paidTypes: ['payment_paid', 'payment_received'],
    deductTypes: ['deduct_balance'],
  });
  return {
    ...supplier,
    ...summary,
  };
}

function applySupplierLedgerEntry(supplier, { action, amount, paymentMethod = 'cash', notes = '', userId = null }) {
  const amt = round2(amount);
  const prevBalance = Number(supplier.current_balance || 0);
  let nextBalance = prevBalance;
  let payment = null;

  if (action === 'credit_add') {
    nextBalance = round2(prevBalance + amt);
    supplier.current_balance = nextBalance;
    const tx = db.appendLedgerTransaction('supplier_transactions', {
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      type: 'credit_add',
      amount: amt,
      previous_balance: prevBalance,
      new_balance: nextBalance,
      payment_method: paymentMethod,
      notes: notes || 'Supplier Bill / Khata Added',
      created_by: userId,
    });
    db.save();
    return { prevBalance, nextBalance, appliedAmt: amt, payment: null, tx };
  }

  const appliedAmt = round2(Math.min(amt, Math.max(0, prevBalance))) || amt;
  nextBalance = Math.max(0, round2(prevBalance - amt));
  supplier.current_balance = nextBalance;

  if (action === 'payment_paid') {
    const nextPayId = db.data.supplier_payments.length ? Math.max(...db.data.supplier_payments.map((p) => p.id)) + 1 : 1;
    payment = {
      id: nextPayId,
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      amount: amt,
      payment_method: paymentMethod || 'cash',
      payment_date: new Date().toISOString().slice(0, 10),
      notes: notes || 'Supplier balance payment',
      created_by: userId,
      created_at: new Date().toISOString(),
    };
    db.data.supplier_payments.unshift(payment);
  }

  const tx = db.appendLedgerTransaction('supplier_transactions', {
    supplier_id: supplier.id,
    supplier_name: supplier.name,
    type: action === 'payment_paid' ? 'payment_paid' : 'deduct_balance',
    amount: amt,
    previous_balance: prevBalance,
    new_balance: nextBalance,
    payment_method: paymentMethod,
    payment_id: payment ? payment.id : null,
    notes: notes || (action === 'payment_paid' ? 'Supplier Payment Paid (Jama)' : 'Supplier Deduction / Adjustment (Nikala)'),
    created_by: userId,
    created_at: payment ? payment.created_at : new Date().toISOString(),
  });

  db.save();
  return { prevBalance, nextBalance, appliedAmt, payment, tx };
}

// GET /api/purchases
router.get('/purchases', requireAuth, requireRole(['admin', 'manager', 'inventory', 'accountant']), (req, res) => {
  const purchases = db.getPurchases();
  return res.json({ success: true, count: purchases.length, purchases });
});

// GET /api/purchases/receipts (GRN history)
router.get('/purchases/receipts', requireAuth, requireRole(['admin', 'manager', 'inventory', 'accountant']), (req, res) => {
  return res.json({ success: true, receipts: db.data.purchase_receipts || [] });
});

// POST /api/purchases
router.post('/purchases', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  const {
    supplier_id,
    supplier_name,
    invoice_number,
    purchase_date,
    discount = 0,
    tax_amount = 0,
    transport_cost = 0,
    total_amount,
    paid_amount,
    payment_method,
    receipt_status = 'received',
    notes,
    items,
  } = req.body;
  if (!supplier_id || (total_amount === undefined && (!Array.isArray(items) || items.length === 0))) {
    return res.status(400).json({ success: false, error: 'supplier_id and total_amount (or items) are required' });
  }

  const itemsSum = Array.isArray(items)
    ? items.reduce((s, it) => s + (Number(it.total_cost) || (Number(it.quantity || 0) * Number(it.unit_cost || 0))), 0)
    : 0;
  const discNum = Math.max(0, Number(discount) || 0);
  const taxNum = Math.max(0, Number(tax_amount) || 0);
  const transNum = Math.max(0, Number(transport_cost) || 0);
  const computedTotal = Math.max(0, Number((itemsSum - discNum + taxNum + transNum).toFixed(2)));
  const total = total_amount !== undefined && total_amount !== '' ? Number(total_amount) : computedTotal;
  if (!Number.isFinite(total) || total < 0) {
    return res.status(400).json({ success: false, error: 'total_amount must be a valid non-negative number' });
  }
  const paid = Math.max(0, Number(paid_amount) || 0);
  const remaining = Math.max(0, Number((total - paid).toFixed(2)));

  try {
    const purchase = db.createPurchase(
      {
        supplier_id,
        supplier_name,
        invoice_number,
        purchase_date,
        discount: discNum,
        tax_amount: taxNum,
        transport_cost: transNum,
        total_amount: total,
        paid_amount: paid,
        remaining_balance: remaining,
        payment_method: payment_method || 'cash',
        receipt_status,
        notes,
        items: items || [],
      },
      req.user.id
    );

    db.logAudit(req.user.id, 'PURCHASE_CREATE', 'Purchasing', `Created Purchase #${purchase.invoice_number} (Rs. ${total}, status=${purchase.receipt_status})`);
    return res.status(201).json({ success: true, message: 'Purchase invoice created successfully', purchase });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/purchases/:id/receive (Goods Receipt / Partial Delivery with idempotency protection)
router.post('/purchases/:id/receive', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  const purchase = (db.data.purchases || []).find((p) => Number(p.id) === Number(req.params.id));
  if (!purchase) return res.status(404).json({ success: false, error: 'Purchase invoice not found' });

  const { items, idempotency_key } = req.body || {};
  const linesToReceive = Array.isArray(items) && items.length > 0
    ? items
    : (purchase.items || []).map((it) => ({
        ingredient_id: it.ingredient_id,
        quantity: Math.max(0, Number(it.quantity || 0) - Number(it.received_quantity || 0)),
        unit: it.unit,
        unit_cost: it.unit_cost,
      })).filter((x) => x.quantity > 0);

  if (linesToReceive.length === 0) {
    return res.status(400).json({ success: false, error: 'All items on this purchase invoice are already received.' });
  }

  try {
    const grnRes = receivePurchaseItemsIntoStock(db, purchase, linesToReceive, {
      userId: req.user.id,
      idempotencyKey: idempotency_key || `grn:${purchase.id}:${Date.now()}`,
      allocateOverhead: false,
    });
    if (grnRes.idempotent_replay) {
      return res.json({ success: true, idempotent_replay: true, purchase, receipt: grnRes.receipt });
    }

    for (const recLine of grnRes.receipt.items || []) {
      const pItem = (purchase.items || []).find((x) => Number(x.ingredient_id) === Number(recLine.ingredient_id));
      if (pItem) {
        pItem.received_quantity = Number(((Number(pItem.received_quantity || 0)) + Number(recLine.quantity_received || 0)).toFixed(3));
      }
    }
    const allDone = (purchase.items || []).every((x) => Number(x.received_quantity || 0) >= Number(x.quantity || 0));
    purchase.receipt_status = allDone ? 'received' : 'partial';
    db.save();

    db.logAudit(req.user.id, 'PURCHASE_RECEIVE', 'Purchasing', `Received ${grnRes.receipt.grn_number} for Purchase #${purchase.invoice_number}`);
    return res.json({ success: true, message: `Goods receipt ${grnRes.receipt.grn_number} posted`, purchase, receipt: grnRes.receipt });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/purchases/:id/return (Return purchased items back to supplier & deduct stock safely)
router.post('/purchases/:id/return', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  const purchase = (db.data.purchases || []).find((p) => Number(p.id) === Number(req.params.id));
  if (!purchase) return res.status(404).json({ success: false, error: 'Purchase invoice not found' });

  const { ingredient_id, quantity, unit, credit_amount = 0, reason = 'Returned to supplier' } = req.body || {};
  if (!ingredient_id || !(Number(quantity) > 0)) {
    return res.status(400).json({ success: false, error: 'ingredient_id and positive return quantity are required' });
  }

  try {
    const adj = applyStockAdjustment(db, {
      ingredient_id,
      quantity: Number(quantity),
      input_unit: unit,
      movement_type: 'supplier_return',
      reason: `Supplier Return (#${purchase.invoice_number}): ${reason}`,
      reference_type: 'purchase_return',
      reference_id: purchase.id,
      user_id: req.user.id,
      skipSave: true,
    });

    const retVal = Number(credit_amount) > 0 ? round2(credit_amount) : round2(adj.movement.total_cost);
    const sup = (db.data.suppliers || []).find((s) => Number(s.id) === Number(purchase.supplier_id));
    if (sup && retVal > 0) {
      const prevBal = Number(sup.current_balance || 0);
      const nextBal = Math.max(0, round2(prevBal - retVal));
      sup.current_balance = nextBal;
      db.appendLedgerTransaction('supplier_transactions', {
        supplier_id: sup.id,
        supplier_name: sup.name,
        type: 'deduct_balance',
        amount: retVal,
        previous_balance: prevBal,
        new_balance: nextBal,
        purchase_id: purchase.id,
        invoice_number: purchase.invoice_number,
        notes: `Supplier Return (#${purchase.invoice_number}): ${adj.ingredient.name} - ${reason}`,
        created_by: req.user.id,
      });
    }
    db.save();
    db.logAudit(req.user.id, 'SUPPLIER_RETURN', 'Purchasing', `Returned ${quantity} ${unit || adj.ingredient.unit} of ${adj.ingredient.name} (#${purchase.invoice_number})`);
    return res.json({ success: true, message: 'Supplier return recorded & stock deducted', movement: adj.movement, ingredient: adj.ingredient });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/suppliers
router.get('/suppliers', requireAuth, requireRole(['admin', 'manager', 'inventory', 'accountant']), (req, res) => {
  const enriched = (db.data.suppliers || []).map(enrichSupplierSummary);
  return res.json({ success: true, count: enriched.length, suppliers: enriched });
});

// GET /api/suppliers/:id/ledger (Full timestamped Supplier Purchases & Payments History)
router.get('/suppliers/:id/ledger', requireAuth, requireRole(['admin', 'manager', 'inventory', 'accountant']), (req, res) => {
  const supplier = (db.data.suppliers || []).find((s) => Number(s.id) === Number(req.params.id));
  if (!supplier) return res.status(404).json({ success: false, error: 'Supplier not found' });
  const transactions = getSupplierTransactionsMerged(db, supplier.id);
  const purchases = (db.data.purchases || []).filter((p) => Number(p.supplier_id) === Number(supplier.id));
  return res.json({
    success: true,
    supplier: enrichSupplierSummary(supplier),
    transactions,
    purchases,
  });
});

// POST /api/suppliers
router.post('/suppliers', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  const { name, phone, contact_person, address } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ success: false, error: 'Supplier name is required' });
  }
  const sup = db.createSupplier({
    name: String(name).trim(),
    phone: phone || '',
    contact_person: contact_person || '',
    address: address || '',
  });
  db.logAudit(req.user.id, 'SUPPLIER_CREATE', 'Purchasing', `Added supplier ${sup.name}`);
  return res.status(201).json({ success: true, supplier: enrichSupplierSummary(sup) });
});

// DELETE /api/suppliers/:id
router.delete('/suppliers/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const ok = db.deleteSupplier(req.params.id);
  if (!ok) return res.status(404).json({ success: false, error: 'Supplier not found' });
  db.logAudit(req.user.id, 'SUPPLIER_DELETE', 'Purchasing', `Deleted supplier #${req.params.id}`);
  return res.json({ success: true, message: 'Supplier deleted' });
});

// POST /api/suppliers/:id/ledger (Unified Add, Pay/Jama, or Deduct/Nikalna entry with Date/Time history)
router.post('/suppliers/:id/ledger', requireAuth, requireRole(['admin', 'manager', 'accountant', 'inventory']), (req, res) => {
  const supplier = (db.data.suppliers || []).find((s) => Number(s.id) === Number(req.params.id));
  if (!supplier) return res.status(404).json({ success: false, error: 'Supplier not found' });

  const actionMap = {
    add_credit: 'credit_add',
    credit_add: 'credit_add',
    pay_supplier: 'payment_paid',
    payment_paid: 'payment_paid',
    deduct_balance: 'deduct_balance',
  };
  const normalizedType = actionMap[req.body?.action];
  const amt = round2(req.body?.amount);
  const paymentMethod = req.body?.payment_method || 'cash';
  const notes = String(req.body?.notes || '').trim();

  if (!normalizedType) {
    return res.status(400).json({ success: false, error: 'Invalid Supplier action type' });
  }
  if (!Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({ success: false, error: 'Amount 0 se zyada honi chahiye' });
  }
  if (normalizedType !== 'credit_add' && Number(supplier.current_balance || 0) <= 0) {
    return res.status(400).json({ success: false, error: 'Supplier ka payable balance pehle se Rs. 0 hai' });
  }

  const { prevBalance, nextBalance, payment, tx } = applySupplierLedgerEntry(supplier, {
    action: normalizedType,
    amount: amt,
    paymentMethod,
    notes,
    userId: req.user.id,
  });

  db.logAudit(
    req.user.id,
    `SUPPLIER_${normalizedType.toUpperCase()}`,
    'Purchasing',
    `${supplier.name}: ${normalizedType} Rs. ${amt} (Prev: Rs. ${prevBalance} -> New: Rs. ${nextBalance})`
  );

  return res.json({
    success: true,
    message: 'Supplier hisab update ho gaya',
    previous_balance: prevBalance,
    new_balance: nextBalance,
    payment,
    supplier: enrichSupplierSummary(supplier),
    transaction: { ...tx, created_by_name: getActorDisplayName(db, req.user.id) },
    transactions: getSupplierTransactionsMerged(db, supplier.id),
  });
});

// DELETE /api/suppliers/:id/ledger/:txId (Remove/reverse a Supplier ledger entry cleanly)
router.delete('/suppliers/:id/ledger/:txId', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const supplier = (db.data.suppliers || []).find((s) => Number(s.id) === Number(req.params.id));
  if (!supplier) return res.status(404).json({ success: false, error: 'Supplier not found' });

  const list = db.data.supplier_transactions || [];
  const idx = list.findIndex((t) => Number(t.id) === Number(req.params.txId) && Number(t.supplier_id) === Number(supplier.id));
  if (idx === -1) return res.status(404).json({ success: false, error: 'Supplier ledger entry not found' });

  const [removed] = list.splice(idx, 1);
  if (removed.payment_id && Array.isArray(db.data.supplier_payments)) {
    db.data.supplier_payments = db.data.supplier_payments.filter((p) => Number(p.id) !== Number(removed.payment_id));
  }

  const curBal = Number(supplier.current_balance || 0);
  const delta =
    removed.type === 'purchase_add'
      ? Math.max(0, round2(Number(removed.amount || 0) - Number(removed.paid_on_invoice || 0)))
      : round2(removed.amount);

  if (removed.type === 'credit_add' || removed.type === 'purchase_add') {
    supplier.current_balance = Math.max(0, round2(curBal - delta));
  } else {
    supplier.current_balance = round2(curBal + delta);
  }
  db.save();

  db.logAudit(req.user.id, 'SUPPLIER_LEDGER_DELETE', 'Purchasing', `Removed ledger entry #${removed.id} (${removed.type} Rs. ${removed.amount}) for ${supplier.name}`);

  return res.json({
    success: true,
    message: 'Supplier entry removed & balance adjusted',
    supplier: enrichSupplierSummary(supplier),
    transactions: getSupplierTransactionsMerged(db, supplier.id),
  });
});

// POST /api/suppliers/:id/pay (Backward-compatible supplier balance payment endpoint)
router.post('/suppliers/:id/pay', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const { amount, payment_method, notes } = req.body;
  if (!amount || Number(amount) <= 0) {
    return res.status(400).json({ success: false, error: 'Valid payment amount is required' });
  }

  const supplier = db.data.suppliers.find((s) => s.id === Number(req.params.id));
  if (!supplier) return res.status(404).json({ success: false, error: 'Supplier not found' });

  const { nextBalance, payment } = applySupplierLedgerEntry(supplier, {
    action: 'payment_paid',
    amount: Number(amount),
    paymentMethod: payment_method || 'cash',
    notes: notes || 'Supplier balance payment',
    userId: req.user.id,
  });

  db.logAudit(req.user.id, 'SUPPLIER_PAYMENT', 'Purchasing', `Paid Rs. ${Number(amount)} to supplier ${supplier.name}`);
  return res.json({
    success: true,
    message: 'Payment recorded successfully',
    payment,
    new_balance: nextBalance,
    supplier: enrichSupplierSummary(supplier),
  });
});

export default router;
