import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

function getUserDisplayName(userId) {
  if (!userId) return 'Staff';
  const u = (db.data.users || []).find((x) => Number(x.id) === Number(userId));
  return u ? u.full_name || u.username : 'Staff';
}

function getCustomerLedgerList(customerId) {
  return (db.data.khata_transactions || [])
    .filter((t) => Number(t.customer_id) === Number(customerId))
    .map((t) => ({
      ...t,
      created_by_name: getUserDisplayName(t.created_by),
    }));
}

function enrichCustomerSummary(customer) {
  const txs = (db.data.khata_transactions || []).filter((t) => Number(t.customer_id) === Number(customer.id));
  const totalAdded = Number(
    txs.filter((t) => t.type === 'credit_add').reduce((sum, t) => sum + Number(t.amount || 0), 0).toFixed(2)
  );
  const totalPaid = Number(
    txs.filter((t) => t.type === 'payment_received').reduce((sum, t) => sum + Number(t.amount || 0), 0).toFixed(2)
  );
  const totalDeducted = Number(
    txs.filter((t) => t.type === 'deduct_balance').reduce((sum, t) => sum + Number(t.amount || 0), 0).toFixed(2)
  );
  const lastPaymentTx = txs.find((t) => t.type === 'payment_received') || null;
  const lastActivityTx = txs[0] || null;
  return {
    ...customer,
    transactions_count: txs.length,
    total_added: totalAdded,
    total_paid: totalPaid,
    total_deducted: totalDeducted,
    last_payment_amount: lastPaymentTx ? lastPaymentTx.amount : null,
    last_payment_at: lastPaymentTx ? lastPaymentTx.created_at : null,
    last_payment_prev_balance: lastPaymentTx ? lastPaymentTx.previous_balance : null,
    last_activity_type: lastActivityTx ? lastActivityTx.type : null,
    last_activity_amount: lastActivityTx ? lastActivityTx.amount : null,
    last_activity_at: lastActivityTx ? lastActivityTx.created_at : null,
  };
}

function applyKhataEntry(customer, { action, amount, notes, userId }) {
  const amt = Number(amount);
  const prevBalance = Number(customer.current_balance || 0);
  let nextBalance = prevBalance;
  if (action === 'credit_add') {
    nextBalance = Number((prevBalance + amt).toFixed(2));
  } else {
    nextBalance = Math.max(0, Number((prevBalance - amt).toFixed(2)));
  }

  const appliedAmt = action === 'credit_add'
    ? Number(amt.toFixed(2))
    : Number(Math.min(amt, Math.max(0, prevBalance)).toFixed(2)) || Number(amt.toFixed(2));

  customer.current_balance = nextBalance;
  const tx = db.addKhataTransaction({
    customerId: customer.id,
    customerName: customer.full_name,
    type: action,
    amount: appliedAmt,
    previousBalance: prevBalance,
    newBalance: nextBalance,
    notes: notes || '',
    userId,
  });
  db.save();
  return { prevBalance, nextBalance, appliedAmt, tx };
}

// GET /api/customers
router.get('/customers', requireAuth, (req, res) => {
  const enriched = db.data.customers.map(enrichCustomerSummary);
  return res.json({ success: true, count: enriched.length, customers: enriched });
});

// GET /api/customers/:id/ledger (Full timestamped Khata detail & previous payment info)
router.get('/customers/:id/ledger', requireAuth, (req, res) => {
  const customer = db.data.customers.find((c) => c.id === Number(req.params.id));
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });
  const summaryCust = enrichCustomerSummary(customer);
  const transactions = getCustomerLedgerList(customer.id);
  return res.json({
    success: true,
    customer: summaryCust,
    transactions,
  });
});

// POST /api/customers
router.post('/customers', requireAuth, requireRole(['admin', 'manager', 'cashier', 'accountant']), (req, res) => {
  const full_name = String(req.body?.full_name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const { address, customer_type, opening_balance } = req.body || {};
  if (!full_name) {
    return res.status(400).json({ success: false, error: 'Customer full name is required' });
  }

  let existing = phone
    ? db.data.customers.find((c) => c.phone && c.phone === phone)
    : db.data.customers.find((c) => String(c.full_name || '').trim().toLowerCase() === full_name.toLowerCase());
  if (existing) {
    existing.full_name = full_name;
    if (phone && !existing.phone) existing.phone = phone;
    existing.address = address || existing.address;
    if (customer_type) existing.customer_type = customer_type;
    db.save();
    return res.json({ success: true, message: 'Customer updated', customer: enrichCustomerSummary(existing) });
  }

  const initBal = Math.max(0, Number(opening_balance) || 0);
  const nextId = db.data.customers.length ? Math.max(...db.data.customers.map((c) => c.id)) + 1 : 1;
  const newCust = {
    id: nextId,
    full_name,
    phone,
    address: address || '',
    customer_type: customer_type || 'regular',
    opening_balance: initBal,
    current_balance: initBal,
    created_at: new Date().toISOString(),
  };

  db.data.customers.push(newCust);
  if (initBal > 0) {
    db.addKhataTransaction({
      customerId: newCust.id,
      customerName: newCust.full_name,
      type: 'credit_add',
      amount: initBal,
      previousBalance: 0,
      newBalance: initBal,
      notes: 'Opening Khata Balance',
      userId: req.user.id,
    });
  }
  db.save();
  return res.status(201).json({ success: true, message: 'Customer created', customer: enrichCustomerSummary(newCust) });
});

// POST /api/customers/:id/payment (Receive Khata credit payment)
router.post('/customers/:id/payment', requireAuth, requireRole(['admin', 'manager', 'cashier', 'accountant']), (req, res) => {
  const { amount, notes } = req.body;
  const customer = db.data.customers.find((c) => c.id === Number(req.params.id));
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

  const payAmt = Number(amount) || 0;
  if (payAmt <= 0) {
    return res.status(400).json({ success: false, error: 'Valid positive amount is required' });
  }

  const { nextBalance, tx } = applyKhataEntry(customer, {
    action: 'payment_received',
    amount: payAmt,
    notes: notes || 'Khata Payment Received',
    userId: req.user.id,
  });

  db.logAudit(req.user.id, 'CUSTOMER_PAYMENT', 'Customer', `Received Rs. ${payAmt} credit payment from ${customer.full_name}`);
  return res.json({
    success: true,
    message: 'Payment collected successfully',
    new_balance: nextBalance,
    transaction: { ...tx, created_by_name: getUserDisplayName(req.user.id) },
    customer: enrichCustomerSummary(customer),
  });
});

// POST /api/customers/:id/khata (Unified Add Udhar, Collect Payment, or Deduct/Nikalna entry)
router.post('/customers/:id/khata', requireAuth, requireRole(['admin', 'manager', 'cashier', 'accountant']), (req, res) => {
  const customer = db.data.customers.find((c) => c.id === Number(req.params.id));
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

  const actionMap = {
    add_credit: 'credit_add',
    credit_add: 'credit_add',
    receive_payment: 'payment_received',
    payment_received: 'payment_received',
    deduct_balance: 'deduct_balance',
  };
  const normalizedType = actionMap[req.body?.action];
  const amt = Number(req.body?.amount);
  const notes = String(req.body?.notes || '').trim();

  if (!normalizedType) {
    return res.status(400).json({ success: false, error: 'Invalid Khata action type' });
  }
  if (!Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({ success: false, error: 'Amount 0 se zyada honi chahiye' });
  }
  if (normalizedType !== 'credit_add' && Number(customer.current_balance || 0) <= 0) {
    return res.status(400).json({ success: false, error: 'Customer ka Khata balance pehle se Rs. 0 hai' });
  }

  const defaultNote =
    normalizedType === 'credit_add'
      ? 'Manual Udhar / Bill Added'
      : normalizedType === 'payment_received'
        ? 'Khata Payment Collected'
        : 'Khata Deduction / Adjustment (Nikala)';

  const { prevBalance, nextBalance, appliedAmt, tx } = applyKhataEntry(customer, {
    action: normalizedType,
    amount: amt,
    notes: notes || defaultNote,
    userId: req.user.id,
  });

  db.logAudit(
    req.user.id,
    normalizedType === 'credit_add' ? 'KHATA_ADD' : normalizedType === 'payment_received' ? 'CUSTOMER_PAYMENT' : 'KHATA_DEDUCT',
    'Customer',
    `${customer.full_name}: ${normalizedType} Rs. ${appliedAmt} (Prev: Rs. ${prevBalance} -> New: Rs. ${nextBalance})`
  );

  return res.json({
    success: true,
    message: 'Khata updated cleanly',
    previous_balance: prevBalance,
    new_balance: nextBalance,
    customer: enrichCustomerSummary(customer),
    transaction: { ...tx, created_by_name: getUserDisplayName(req.user.id) },
    transactions: getCustomerLedgerList(customer.id),
  });
});

// DELETE /api/customers/:id/khata/:txId (Remove/reverse a Khata transaction safely)
router.delete('/customers/:id/khata/:txId', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const customer = db.data.customers.find((c) => c.id === Number(req.params.id));
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

  const list = db.data.khata_transactions || [];
  const idx = list.findIndex((t) => Number(t.id) === Number(req.params.txId) && Number(t.customer_id) === Number(customer.id));
  if (idx === -1) return res.status(404).json({ success: false, error: 'Khata entry not found' });

  const [removed] = list.splice(idx, 1);
  const currentBal = Number(customer.current_balance || 0);
  if (removed.type === 'credit_add') {
    customer.current_balance = Math.max(0, Number((currentBal - Number(removed.amount || 0)).toFixed(2)));
  } else {
    customer.current_balance = Number((currentBal + Number(removed.amount || 0)).toFixed(2));
  }
  db.save();

  db.logAudit(
    req.user.id,
    'KHATA_ENTRY_DELETE',
    'Customer',
    `Removed Khata entry #${removed.id} (${removed.type} Rs. ${removed.amount}) for ${customer.full_name}`
  );

  return res.json({
    success: true,
    message: 'Khata entry removed & balance adjusted',
    customer: enrichCustomerSummary(customer),
    transactions: getCustomerLedgerList(customer.id),
  });
});

// DELETE /api/customers/:id
router.delete('/customers/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const idx = db.data.customers.findIndex((c) => c.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, error: 'Customer not found' });
  const target = db.data.customers[idx];
  db.data.customers.splice(idx, 1);
  if (Array.isArray(db.data.khata_transactions)) {
    db.data.khata_transactions = db.data.khata_transactions.filter((t) => Number(t.customer_id) !== Number(target.id));
  }
  db.save();
  db.logAudit(req.user.id, 'CUSTOMER_DELETE', 'Customer', `Removed customer ${target.full_name}`);
  return res.json({ success: true, message: 'Customer deleted' });
});

export default router;
