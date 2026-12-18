import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getActorDisplayName, round2, summarizeEntityLedger, getStaffTransactionsMerged } from '../utils/ledgerHelper.js';

const router = express.Router();

function findCurrentSalaryRecord(empId) {
  const d = new Date();
  const curMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const id = Number(empId);
  return (
    (db.data.salary_records || []).find((r) => Number(r.employee_id) === id && r.month === curMonth) ||
    (db.data.salary_records || []).find((r) => Number(r.employee_id) === id) ||
    null
  );
}

function enrichEmployeeSummary(emp) {
  const rec = findCurrentSalaryRecord(emp.id);
  const txs = getStaffTransactionsMerged(db, emp.id);
  const summary = summarizeEntityLedger(txs, {
    addTypes: ['add_amount', 'bonus'],
    paidTypes: ['salary_payment', 'advance', 'pay_jama'],
    deductTypes: ['deduct_amount'],
  });
  const baseSalary = Math.max(0, Number(emp.salary) || 0);
  const netPayable = rec ? Number(rec.net_payable || 0) : baseSalary;
  const remainingBalance = rec ? Number(rec.remaining_balance || 0) : baseSalary;
  return {
    ...emp,
    ...summary,
    net_payable: netPayable,
    remaining_balance: remainingBalance,
    advance_paid: rec ? Number(rec.advance_paid || 0) : 0,
    deductions: rec ? Number(rec.deductions || 0) : 0,
    bonus: rec ? Number(rec.bonus || 0) : 0,
    salary_status: rec ? rec.status : 'unpaid',
  };
}

// GET /api/employees
router.get('/employees', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const enriched = (db.data.employees || []).map(enrichEmployeeSummary);
  return res.json({ success: true, count: enriched.length, employees: enriched });
});

// GET /api/employees/:id/ledger (Full Date & Time Staff Khata/Payroll History)
router.get('/employees/:id/ledger', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const emp = (db.data.employees || []).find((e) => Number(e.id) === Number(req.params.id));
  if (!emp) return res.status(404).json({ success: false, error: 'Employee not found' });
  const rec = findCurrentSalaryRecord(emp.id);
  const transactions = getStaffTransactionsMerged(db, emp.id);
  return res.json({
    success: true,
    employee: enrichEmployeeSummary(emp),
    salary_record: rec,
    transactions,
  });
});

// POST /api/employees
router.post('/employees', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { full_name, phone, job_title, salary, salary_type, address } = req.body || {};
  if (!full_name || !String(full_name).trim()) {
    return res.status(400).json({ success: false, error: 'Employee full_name is required' });
  }
  const emp = db.createEmployee({
    full_name: String(full_name).trim(),
    phone: phone || '',
    job_title: job_title || 'Staff',
    salary: Number(salary) || 0,
    salary_type: salary_type || 'monthly',
    address: address || '',
  });
  db.logAudit(req.user.id, 'EMPLOYEE_CREATE', 'HR', `Added staff member ${emp.full_name} (Salary Rs. ${emp.salary})`);
  return res.status(201).json({ success: true, employee: enrichEmployeeSummary(emp) });
});

// DELETE /api/employees/:id
router.delete('/employees/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const ok = db.deleteEmployee(req.params.id);
  if (!ok) return res.status(404).json({ success: false, error: 'Employee not found' });
  db.logAudit(req.user.id, 'EMPLOYEE_DELETE', 'HR', `Removed employee #${req.params.id}`);
  return res.json({ success: true, message: 'Employee removed' });
});

// POST /api/employees/:id/ledger (Add Amount, Pay/Jama/Advance, or Nikalna/Deduct with full timestamped record)
router.post('/employees/:id/ledger', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const emp = (db.data.employees || []).find((e) => Number(e.id) === Number(req.params.id));
  if (!emp) return res.status(404).json({ success: false, error: 'Employee not found' });

  const actionMap = {
    add_amount: 'add_amount',
    add_credit: 'add_amount',
    bonus: 'add_amount',
    pay_jama: 'salary_payment',
    salary_payment: 'salary_payment',
    advance: 'advance',
    deduct_amount: 'deduct_amount',
    deduct_balance: 'deduct_amount',
  };
  const normalizedType = actionMap[req.body?.action];
  const amt = round2(req.body?.amount);
  const paymentMethod = req.body?.payment_method || 'cash';
  const notes = String(req.body?.notes || '').trim();

  if (!normalizedType) {
    return res.status(400).json({ success: false, error: 'Invalid Staff action type' });
  }
  if (!Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({ success: false, error: 'Amount 0 se zyada honi chahiye' });
  }

  const rec = db.getOrCreateSalaryRecord(emp.id);
  const prevBalance = Number(rec.remaining_balance || 0);

  if (normalizedType === 'deduct_amount' && prevBalance <= 0) {
    return res.status(400).json({ success: false, error: 'Is staff member ka baqi payable pehle se Rs. 0 hai' });
  }

  let tx = null;
  if (normalizedType === 'salary_payment' || normalizedType === 'advance') {
    const defaultNote = normalizedType === 'advance' ? 'Staff Advance Paid' : 'Staff Payment Jama / Paid';
    const payment = db.paySalary({
      employee_id: emp.id,
      amount: amt,
      payment_type: normalizedType,
      payment_method: paymentMethod,
      notes: notes || defaultNote,
      user_id: req.user.id,
    });
    tx = (db.data.staff_transactions || []).find((t) => Number(t.payment_id) === Number(payment.id)) || payment;
  } else if (normalizedType === 'add_amount') {
    rec.bonus = round2((Number(rec.bonus) || 0) + amt);
    rec.net_payable = round2((Number(rec.net_payable) || 0) + amt);
    rec.remaining_balance = Math.max(0, round2(Number(rec.net_payable) - (Number(rec.paid_amount) || 0)));
    rec.status = rec.remaining_balance === 0 ? 'paid' : (Number(rec.paid_amount) > 0 ? 'partial' : 'unpaid');
    tx = db.appendLedgerTransaction('staff_transactions', {
      employee_id: emp.id,
      employee_name: emp.full_name,
      salary_record_id: rec.id,
      type: 'add_amount',
      amount: amt,
      previous_balance: prevBalance,
      new_balance: rec.remaining_balance,
      payment_method: paymentMethod,
      notes: notes || 'Extra Allowance / Bonus / Amount Added',
      created_by: req.user.id,
    });
    db.save();
  } else {
    // deduct_amount (Nikalna / Katoti)
    const appliedDeduct = round2(Math.min(amt, prevBalance));
    rec.deductions = round2((Number(rec.deductions) || 0) + appliedDeduct);
    rec.net_payable = Math.max(Number(rec.paid_amount) || 0, round2((Number(rec.net_payable) || 0) - appliedDeduct));
    rec.remaining_balance = Math.max(0, round2(rec.net_payable - (Number(rec.paid_amount) || 0)));
    rec.status = rec.remaining_balance === 0 ? 'paid' : (Number(rec.paid_amount) > 0 ? 'partial' : 'unpaid');
    tx = db.appendLedgerTransaction('staff_transactions', {
      employee_id: emp.id,
      employee_name: emp.full_name,
      salary_record_id: rec.id,
      type: 'deduct_amount',
      amount: appliedDeduct,
      previous_balance: prevBalance,
      new_balance: rec.remaining_balance,
      payment_method: paymentMethod,
      notes: notes || 'Staff Deduction / Nikala',
      created_by: req.user.id,
    });
    db.save();
  }

  db.logAudit(
    req.user.id,
    `STAFF_LEDGER_${normalizedType.toUpperCase()}`,
    'HR',
    `${emp.full_name}: ${normalizedType} Rs. ${amt} (Prev: Rs. ${prevBalance} -> New: Rs. ${rec.remaining_balance})`
  );

  return res.json({
    success: true,
    message: 'Staff hisab update ho gaya',
    previous_balance: prevBalance,
    new_balance: rec.remaining_balance,
    employee: enrichEmployeeSummary(emp),
    salary_record: rec,
    transaction: { ...tx, created_by_name: getActorDisplayName(db, req.user.id) },
    transactions: getStaffTransactionsMerged(db, emp.id),
  });
});

// DELETE /api/employees/:id/ledger/:txId (Remove/reverse an individual Staff transaction)
router.delete('/employees/:id/ledger/:txId', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const emp = (db.data.employees || []).find((e) => Number(e.id) === Number(req.params.id));
  if (!emp) return res.status(404).json({ success: false, error: 'Employee not found' });

  const list = db.data.staff_transactions || [];
  const idx = list.findIndex((t) => Number(t.id) === Number(req.params.txId) && Number(t.employee_id) === Number(emp.id));
  if (idx === -1) return res.status(404).json({ success: false, error: 'Staff ledger entry not found' });

  const [removed] = list.splice(idx, 1);
  if (removed.payment_id && Array.isArray(db.data.salary_payments)) {
    db.data.salary_payments = db.data.salary_payments.filter((p) => Number(p.id) !== Number(removed.payment_id));
  }

  const rec = (db.data.salary_records || []).find((r) => Number(r.id) === Number(removed.salary_record_id)) || findCurrentSalaryRecord(emp.id);
  const amt = round2(removed.amount);
  if (rec) {
    if (removed.type === 'add_amount' || removed.type === 'bonus') {
      rec.bonus = Math.max(0, round2((Number(rec.bonus) || 0) - amt));
      rec.net_payable = Math.max(0, round2((Number(rec.net_payable) || 0) - amt));
      if (removed.type === 'bonus') {
        rec.paid_amount = Math.max(0, round2((Number(rec.paid_amount) || 0) - amt));
      }
    } else if (removed.type === 'deduct_amount') {
      rec.deductions = Math.max(0, round2((Number(rec.deductions) || 0) - amt));
      rec.net_payable = round2((Number(rec.net_payable) || 0) + amt);
    } else {
      rec.paid_amount = Math.max(0, round2((Number(rec.paid_amount) || 0) - amt));
      if (removed.type === 'advance') {
        rec.advance_paid = Math.max(0, round2((Number(rec.advance_paid) || 0) - amt));
      }
    }
    rec.remaining_balance = Math.max(0, round2((Number(rec.net_payable) || 0) - (Number(rec.paid_amount) || 0)));
    rec.status = rec.remaining_balance === 0 ? 'paid' : (Number(rec.paid_amount) > 0 ? 'partial' : 'unpaid');
  }

  db.save();
  db.logAudit(req.user.id, 'STAFF_LEDGER_DELETE', 'HR', `Removed staff ledger entry #${removed.id} (${removed.type} Rs. ${amt}) for ${emp.full_name}`);

  return res.json({
    success: true,
    message: 'Staff entry removed & balance adjusted',
    employee: enrichEmployeeSummary(emp),
    salary_record: rec,
    transactions: getStaffTransactionsMerged(db, emp.id),
  });
});

// POST /api/attendance
router.post('/attendance', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { records } = req.body;
  if (!records || !Array.isArray(records)) {
    return res.status(400).json({ success: false, error: 'Records array is required' });
  }

  const updated = db.recordAttendance(records);
  db.logAudit(req.user.id, 'ATTENDANCE_RECORD', 'HR', `Updated attendance for ${records.length} staff members`);
  return res.json({ success: true, message: 'Attendance recorded successfully', attendance: updated });
});

// GET /api/attendance/today
router.get('/attendance/today', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const list = db.data.attendance.filter((a) => a.date === today);
  return res.json({ success: true, count: list.length, attendance: list });
});

// GET /api/payroll/records
router.get('/payroll/records', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  return res.json({
    success: true,
    salary_records: db.data.salary_records,
    salary_payments: db.data.salary_payments,
  });
});

// POST /api/payroll/pay (Salary advance or monthly salary payment)
router.post('/payroll/pay', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const { employee_id, amount, payment_type, notes, payment_method } = req.body || {};
  const payAmt = Number(amount);
  if (!employee_id || !Number.isFinite(payAmt) || payAmt <= 0) {
    return res.status(400).json({ success: false, error: 'employee_id and positive amount are required' });
  }

  const payment = db.paySalary({
    employee_id,
    amount,
    payment_type: payment_type || 'salary_payment',
    payment_method: payment_method || 'cash',
    notes,
    user_id: req.user.id,
  });

  db.logAudit(req.user.id, 'PAYROLL_PAYMENT', 'HR', `Paid Rs. ${amount} to employee #${employee_id} (${payment_type})`);
  return res.status(201).json({ success: true, message: 'Salary transaction processed successfully', payment });
});

export default router;
