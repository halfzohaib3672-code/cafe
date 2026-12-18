import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { toLocalDateStr } from '../utils/syncBus.js';

const router = express.Router();

// GET /api/kitchen/tickets
router.get('/tickets', requireAuth, (req, res) => {
  const filterDate =
    req.query?.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : req.query?.scope === 'today'
        ? toLocalDateStr()
        : null;
  const tickets = db.getKitchenOrders(filterDate);
  return res.json({ success: true, count: tickets.length, filter_date: filterDate, tickets });
});

// PUT /api/kitchen/tickets/:id/status
router.put('/tickets/:id/status', requireAuth, requireRole(['admin', 'manager', 'kitchen', 'cashier']), (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ success: false, error: 'Status is required' });

  const updated = db.updateKitchenOrderStatus(req.params.id, status);
  if (!updated) return res.status(404).json({ success: false, error: 'Kitchen ticket not found' });

  db.logAudit(req.user.id, 'KITCHEN_STATUS_UPDATE', 'Kitchen', `Order #${updated.order_number} marked as ${status}`);
  return res.json({ success: true, message: `Ticket status updated to ${status}`, ticket: updated });
});

export default router;
