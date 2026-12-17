// Shared ledger helper for timestamped Staff & Supplier Khata accounts

export function getActorDisplayName(db, userId) {
  if (!userId) return 'Staff';
  const u = (db.data.users || []).find((x) => Number(x.id) === Number(userId));
  return u ? u.full_name || u.username : 'Staff';
}

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function sortTransactionsNewestFirst(list = []) {
  return [...list].sort((a, b) => {
    const ta = Date.parse(a.created_at || 0) || 0;
    const tb = Date.parse(b.created_at || 0) || 0;
    if (tb !== ta) return tb - ta;
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

export function summarizeEntityLedger(transactions = [], { addTypes = [], paidTypes = [], deductTypes = [] } = {}) {
  const sorted = sortTransactionsNewestFirst(transactions);
  const sumBy = (types) =>
    round2(sorted.filter((t) => types.includes(t.type)).reduce((s, t) => s + Number(t.amount || 0), 0));
  const lastPayTx = sorted.find((t) => paidTypes.includes(t.type)) || null;
  const lastAddTx = sorted.find((t) => addTypes.includes(t.type)) || null;
  const lastTx = sorted[0] || null;
  return {
    transactions_count: sorted.length,
    total_added: sumBy(addTypes),
    total_paid: sumBy(paidTypes),
    total_deducted: sumBy(deductTypes),
    last_payment_amount: lastPayTx ? lastPayTx.amount : null,
    last_payment_at: lastPayTx ? lastPayTx.created_at : null,
    last_payment_prev_balance: lastPayTx ? lastPayTx.previous_balance : null,
    last_add_amount: lastAddTx ? lastAddTx.amount : null,
    last_add_at: lastAddTx ? lastAddTx.created_at : null,
    last_activity_type: lastTx ? lastTx.type : null,
    last_activity_amount: lastTx ? lastTx.amount : null,
    last_activity_at: lastTx ? lastTx.created_at : null,
    last_activity_prev_balance: lastTx ? lastTx.previous_balance : null,
    last_activity_notes: lastTx ? lastTx.notes || '' : '',
  };
}

export function mapTransactionsWithActor(db, transactions = []) {
  return sortTransactionsNewestFirst(transactions).map((t) => ({
    ...t,
    created_by_name: getActorDisplayName(db, t.created_by),
  }));
}

/**
 * Returns full timestamped Supplier ledger transactions, merging any historical
 * purchases/payments not yet mirrored into supplier_transactions.
 */
export function getSupplierTransactionsMerged(db, supplierId) {
  const sid = Number(supplierId);
  const direct = (db.data.supplier_transactions || []).filter((t) => Number(t.supplier_id) === sid);
  const coveredPurchaseIds = new Set(direct.filter((t) => t.purchase_id).map((t) => Number(t.purchase_id)));
  const coveredPaymentIds = new Set(direct.filter((t) => t.payment_id).map((t) => Number(t.payment_id)));

  const extra = [];
  for (const p of db.data.purchases || []) {
    if (Number(p.supplier_id) !== sid || coveredPurchaseIds.has(Number(p.id))) continue;
    const itemDesc = Array.isArray(p.items) && p.items.length
      ? p.items.map((it) => `${it.quantity} ${it.ingredient_name || 'Item #' + it.ingredient_id}`).join(', ')
      : p.notes || '';
    extra.push({
      id: `legacy_pur_${p.id}`,
      legacy_readonly: true,
      supplier_id: sid,
      supplier_name: p.supplier_name || '',
      type: 'purchase_add',
      amount: Number(p.total_amount || 0),
      paid_on_invoice: Number(p.paid_amount || 0),
      previous_balance: null,
      new_balance: null,
      notes: `Invoice #${p.invoice_number}${itemDesc ? ' — ' + itemDesc : ''}`,
      purchase_id: p.id,
      created_by: p.created_by || null,
      created_at: p.created_at || p.purchase_date || new Date().toISOString(),
    });
  }
  for (const pay of db.data.supplier_payments || []) {
    if (Number(pay.supplier_id) !== sid || coveredPaymentIds.has(Number(pay.id))) continue;
    extra.push({
      id: `legacy_spay_${pay.id}`,
      legacy_readonly: true,
      supplier_id: sid,
      supplier_name: pay.supplier_name || '',
      type: 'payment_paid',
      amount: Number(pay.amount || 0),
      previous_balance: null,
      new_balance: null,
      notes: pay.notes || 'Supplier Payment',
      payment_id: pay.id,
      created_by: pay.created_by || null,
      created_at: pay.created_at || pay.payment_date || new Date().toISOString(),
    });
  }

  return mapTransactionsWithActor(db, [...direct, ...extra]);
}

/**
 * Returns full timestamped Staff ledger transactions, merging any historical
 * salary_payments created before staff_transactions existed.
 */
export function getStaffTransactionsMerged(db, employeeId) {
  const eid = Number(employeeId);
  const direct = (db.data.staff_transactions || []).filter((t) => Number(t.employee_id) === eid);
  const coveredPaymentIds = new Set(direct.filter((t) => t.payment_id).map((t) => Number(t.payment_id)));

  const extra = [];
  for (const sp of db.data.salary_payments || []) {
    if (Number(sp.employee_id) !== eid || coveredPaymentIds.has(Number(sp.id))) continue;
    extra.push({
      id: `legacy_pay_${sp.id}`,
      legacy_readonly: true,
      employee_id: eid,
      type: sp.payment_type === 'bonus' ? 'add_amount' : sp.payment_type || 'salary_payment',
      amount: Number(sp.amount || 0),
      previous_balance: null,
      new_balance: null,
      payment_method: sp.payment_method || 'cash',
      notes: sp.notes || `Payroll (${sp.payment_type || 'salary'})`,
      payment_id: sp.id,
      created_by: sp.created_by || null,
      created_at: sp.created_at || sp.payment_date || new Date().toISOString(),
    });
  }

  return mapTransactionsWithActor(db, [...direct, ...extra]);
}
