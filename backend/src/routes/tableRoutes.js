import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

// GET /api/tables
router.get('/tables', requireAuth, (req, res) => {
  return res.json({ success: true, count: db.data.tables.length, tables: db.data.tables });
});

// PUT /api/tables/:id/status
router.put('/tables/:id/status', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  const { status } = req.body;
  const table = db.data.tables.find((t) => t.id === Number(req.params.id));
  if (!table) return res.status(404).json({ success: false, error: 'Table not found' });

  table.status = status;
  db.save();
  return res.json({ success: true, message: 'Table status updated', table });
});

export default router;
