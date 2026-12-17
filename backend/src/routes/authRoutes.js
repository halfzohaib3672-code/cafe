import express from 'express';
import jwt from 'jsonwebtoken';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'pizza_cafe_secret_key_2026';

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, error: 'Username and password are required' });
  }

  const user = db.findUserByUsername(username);
  if (!user || user.status !== 'active') {
    return res.status(401).json({ success: false, error: 'Invalid username or user is deactivated' });
  }

  const isValid = verifyPassword(password, user.password_hash);
  if (!isValid) {
    return res.status(401).json({ success: false, error: 'Invalid password credentials' });
  }

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  db.logAudit(user.id, 'USER_LOGIN', 'Auth', `User ${user.username} logged in successfully`);

  return res.json({
    success: true,
    message: 'Login successful',
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      username: user.username,
      email: user.email,
      role: user.role,
    },
  });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    success: true,
    user: {
      id: req.user.id,
      full_name: req.user.full_name,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

// PUT /api/auth/password (Change own password)
router.put('/password', requireAuth, (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password || String(new_password).length < 4) {
    return res.status(400).json({ success: false, error: 'Current password and new password (min 4 chars) are required' });
  }

  const user = db.findUserById(req.user.id);
  if (!user || !verifyPassword(current_password, user.password_hash)) {
    return res.status(401).json({ success: false, error: 'Current password is incorrect' });
  }

  user.password_hash = hashPassword(new_password);
  db.save();
  db.logAudit(req.user.id, 'PASSWORD_CHANGE', 'Auth', `User ${user.username} changed their login password`);
  return res.json({ success: true, message: 'Password updated successfully' });
});

// GET /api/auth/users (Admin lists active login accounts)
router.get('/users', requireAuth, requireRole(['admin']), (req, res) => {
  const users = (db.data.users || []).map((u) => ({
    id: u.id,
    full_name: u.full_name,
    username: u.username,
    email: u.email,
    role: u.role,
    status: u.status,
    created_at: u.created_at,
  }));
  return res.json({ success: true, users });
});

// POST /api/auth/users (Admin creates new staff login account)
router.post('/users', requireAuth, requireRole(['admin']), (req, res) => {
  const { full_name, username, password, role, email } = req.body;
  const cleanUser = String(username || '').trim();
  if (!cleanUser || !password || String(password).length < 4) {
    return res.status(400).json({ success: false, error: 'Username and password (min 4 chars) are required' });
  }
  if (db.findUserByUsername(cleanUser)) {
    return res.status(400).json({ success: false, error: `Username "${cleanUser}" already exists` });
  }

  const nextId = db.data.users.length ? Math.max(...db.data.users.map((u) => u.id)) + 1 : 1;
  const newUser = {
    id: nextId,
    full_name: String(full_name || cleanUser).trim(),
    username: cleanUser,
    email: String(email || `${cleanUser}@pizzacafe.com`).trim(),
    password_hash: hashPassword(password),
    role: ['admin', 'manager', 'cashier', 'kitchen', 'inventory', 'accountant'].includes(role) ? role : 'cashier',
    status: 'active',
    created_at: new Date().toISOString(),
  };
  db.data.users.push(newUser);
  db.save();
  db.logAudit(req.user.id, 'USER_CREATE', 'Auth', `Created login account "${newUser.username}" (${newUser.role})`);
  return res.status(201).json({
    success: true,
    user: { id: newUser.id, full_name: newUser.full_name, username: newUser.username, role: newUser.role, status: newUser.status },
  });
});

// GET /api/auth/session-state (Load saved workspace/POS draft for resume-after-power-cut)
router.get('/session-state', requireAuth, (req, res) => {
  const drafts = db.data.workspace_drafts || {};
  return res.json({ success: true, draft: drafts[String(req.user.id)] || null });
});

// PUT /api/auth/session-state (Persist active route, POS cart, customer inputs & drafts)
router.put('/session-state', requireAuth, (req, res) => {
  if (!db.data.workspace_drafts || typeof db.data.workspace_drafts !== 'object') {
    db.data.workspace_drafts = {};
  }
  const b = req.body || {};
  const allowedRoutes = [
    'pos', 'daily_activity', 'whatsapp', 'menu_gallery', 'products', 'kitchen',
    'dashboard', 'inventory', 'purchases', 'customers', 'staff', 'expenses',
    'cash', 'tables', 'reports', 'printer', 'settings',
  ];
  const draft = {
    route: allowedRoutes.includes(b.route) ? b.route : 'pos',
    cart: Array.isArray(b.cart) ? b.cart.slice(0, 200) : [],
    orderType: ['dine_in', 'takeaway', 'delivery'].includes(b.orderType) ? b.orderType : 'dine_in',
    selectedTable: String(b.selectedTable || '1'),
    guestCount: Math.max(1, parseInt(b.guestCount, 10) || 1),
    customerName: String(b.customerName || 'Walk-in Customer'),
    customerPhone: String(b.customerPhone || ''),
    deliveryAddress: String(b.deliveryAddress || ''),
    discount: Number(b.discount) || 0,
    paymentMethod: String(b.paymentMethod || 'cash'),
    amountPaid: b.amountPaid !== undefined && b.amountPaid !== null ? String(b.amountPaid) : '',
    activeCategory: b.activeCategory !== undefined ? String(b.activeCategory) : 'all',
    searchQuery: String(b.searchQuery || ''),
    includeLegacyInPOS: Boolean(b.includeLegacyInPOS),
    khataSearch: String(b.khataSearch || ''),
    adminMenuTab: String(b.adminMenuTab || 'table'),
    dailyActivityMode: String(b.dailyActivityMode || 'day'),
    dailyActivityDate: String(b.dailyActivityDate || ''),
    dailyActivityMonth: String(b.dailyActivityMonth || ''),
    reportsMode: String(b.reportsMode || 'month'),
    reportsTab: String(b.reportsTab || 'summary'),
    updated_at: b.updated_at || new Date().toISOString(),
  };
  db.data.workspace_drafts[String(req.user.id)] = draft;
  db.save({ silentSync: true });
  return res.json({ success: true, draft });
});

// DELETE /api/auth/session-state (Cleared on intentional Logout)
router.delete('/session-state', requireAuth, (req, res) => {
  if (db.data.workspace_drafts && db.data.workspace_drafts[String(req.user.id)]) {
    delete db.data.workspace_drafts[String(req.user.id)];
    db.save({ silentSync: true });
  }
  return res.json({ success: true });
});

export default router;
