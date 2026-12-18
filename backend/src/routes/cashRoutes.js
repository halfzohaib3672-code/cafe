import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

// GET /api/cash/active
router.get('/active', requireAuth, (req, res) => {
  const session = db.getActiveCashSession();
  return res.json({ success: true, session });
});

// POST /api/cash/open
router.post('/open', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  if (db.getActiveCashSession()) {
    return res.status(400).json({ success: false, error: 'A cash drawer shift is already open' });
  }
  const { opening_cash = 0, notes = '' } = req.body || {};
  const amt = Number(opening_cash);
  if (Number.isNaN(amt) || amt < 0) {
    return res.status(400).json({ success: false, error: 'Opening cash must be 0 or greater' });
  }
  const session = db.openCashSession(amt, req.user, notes);
  db.logAudit(req.user.id, 'CASH_SESSION_OPEN', 'CashDrawer', `Opened shift with opening float Rs. ${amt}`);
  return res.status(201).json({ success: true, message: 'Cash drawer shift opened', session });
});

// POST /api/cash/close
router.post('/close', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  const { session_id, closing_cash, notes } = req.body || {};
  const closingAmt = Number(closing_cash);
  if (!session_id || closing_cash === undefined || Number.isNaN(closingAmt) || closingAmt < 0) {
    return res.status(400).json({ success: false, error: 'session_id and non-negative closing_cash are required' });
  }

  const closed = db.closeCashSession(session_id, closing_cash, notes);
  if (!closed) return res.status(404).json({ success: false, error: 'Session not found' });

  db.logAudit(req.user.id, 'CASH_SESSION_CLOSE', 'CashDrawer', `Closed shift with closing cash Rs. ${closing_cash}`);
  return res.json({ success: true, message: 'Cash drawer session closed successfully', session: closed });
});

export default router;
