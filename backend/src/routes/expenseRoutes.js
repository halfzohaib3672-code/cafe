import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

// GET /api/expenses
router.get('/expenses', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  return res.json({ success: true, count: db.data.expenses.length, expenses: db.data.expenses });
});

// POST /api/expenses
router.post('/expenses', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const { category_id, amount, paid_to, payment_method, description, expense_date } = req.body || {};
  const amt = Number(amount);
  if (!category_id || !Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({ success: false, error: 'category_id and positive amount are required' });
  }

  const exp = db.createExpense(
    {
      category_id,
      amount,
      paid_to,
      payment_method,
      description,
      expense_date,
    },
    req.user.id
  );

  db.logAudit(req.user.id, 'EXPENSE_CREATE', 'Accounts', `Recorded expense of Rs. ${amount} (${exp.category_name})`);
  return res.status(201).json({ success: true, message: 'Expense recorded successfully', expense: exp });
});

// DELETE /api/expenses/:id
router.delete('/expenses/:id', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const idx = db.data.expenses.findIndex((e) => e.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, error: 'Expense not found' });
  const removed = db.data.expenses.splice(idx, 1)[0];
  db.save();
  db.logAudit(req.user.id, 'EXPENSE_DELETE', 'Accounts', `Deleted expense #${removed.id} (Rs. ${removed.amount})`);
  return res.json({ success: true, message: 'Expense deleted' });
});

// GET /api/expenses/categories
router.get('/categories', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  return res.json({ success: true, categories: db.data.expense_categories });
});

// GET /api/budgets
router.get('/budgets', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const d = new Date();
  const currentMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const budgetsWithSpending = db.data.budgets.map((b) => {
    const cat = db.data.expense_categories.find((c) => c.id === b.category_id);
    const spending = db.data.expenses
      .filter((e) => e.category_id === b.category_id && String(e.expense_date || e.created_at || '').startsWith(b.month || currentMonth))
      .reduce((sum, e) => sum + Number(e.amount), 0);

    return {
      ...b,
      category_name: cat ? cat.name : 'Category',
      current_spending: spending,
      remaining: Math.max(0, b.budget_amount - spending),
      utilization_percent: b.budget_amount > 0 ? Math.min(100, Math.round((spending / b.budget_amount) * 100)) : 0,
      is_overspent: spending > b.budget_amount,
    };
  });

  return res.json({ success: true, month: currentMonth, budgets: budgetsWithSpending });
});

// POST /api/expenses/budgets
router.post('/budgets', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const { category_id, month, budget_amount } = req.body || {};
  const d = new Date();
  const targetMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const amt = Number(budget_amount);
  if (!category_id || Number.isNaN(amt) || amt <= 0) {
    return res.status(400).json({ success: false, error: 'category_id and positive budget_amount are required' });
  }
  let existing = db.data.budgets.find((b) => b.category_id === Number(category_id) && b.month === targetMonth);
  if (existing) {
    existing.budget_amount = amt;
  } else {
    const nextId = db.data.budgets.length ? Math.max(...db.data.budgets.map((b) => b.id)) + 1 : 1;
    existing = { id: nextId, category_id: Number(category_id), month: targetMonth, budget_amount: amt };
    db.data.budgets.push(existing);
  }
  db.save();
  db.logAudit(req.user.id, 'BUDGET_SET', 'Accounts', `Set budget Rs. ${amt} for category #${category_id} (${targetMonth})`);
  return res.status(201).json({ success: true, budget: existing });
});

// DELETE /api/expenses/budgets/:id
router.delete('/budgets/:id', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const before = db.data.budgets.length;
  db.data.budgets = db.data.budgets.filter((b) => b.id !== Number(req.params.id));
  if (db.data.budgets.length === before) {
    return res.status(404).json({ success: false, error: 'Budget not found' });
  }
  db.save();
  db.logAudit(req.user.id, 'BUDGET_DELETE', 'Accounts', `Deleted monthly budget #${req.params.id}`);
  return res.json({ success: true, message: 'Budget removed' });
});

export default router;
