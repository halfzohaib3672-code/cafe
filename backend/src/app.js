import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import db from './database/dbStore.js';
import { getJwtSecret } from './config/jwt.js';
import { requireAuth } from './middleware/auth.js';
import { getSyncStatus, registerClient } from './utils/syncBus.js';
import { BUNDLED_PUBLIC_ROOT, WRITABLE_PUBLIC_ROOT, ensureWritableDirectories } from './config/paths.js';

// Route Imports
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import posRoutes from './routes/posRoutes.js';
import kitchenRoutes from './routes/kitchenRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import purchaseRoutes from './routes/purchaseRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import cashRoutes from './routes/cashRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import tableRoutes from './routes/tableRoutes.js';
import settingRoutes from './routes/settingRoutes.js';
import menuGalleryRoutes from './routes/menuGalleryRoutes.js';
import printRoutes from './routes/printRoutes.js';

// Serve writable AppData uploads first (if running as Desktop App), then bundled frontend
const app = express();

// Cross-origin for local LAN desktop terminals
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

ensureWritableDirectories();
if (WRITABLE_PUBLIC_ROOT !== BUNDLED_PUBLIC_ROOT) {
  app.use(express.static(WRITABLE_PUBLIC_ROOT));
}
const frontendPublic = BUNDLED_PUBLIC_ROOT;
app.use(
  express.static(frontendPublic, {
    setHeaders: (res, filePath) => {
      if (/\.(html|js|css|webmanifest)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    },
  })
);

// Central Health & Real-Time Multi-Device Sync Endpoints
app.get('/api/health', (req, res) => {
  return res.json({
    status: 'ONLINE',
    software: 'PIZZA CAFE MANAGEMENT SYSTEM',
    version: '1.0.0-PRODUCTION',
    mode: 'CENTRAL_SERVER',
    sync_version: getSyncStatus().version,
    app_build: getSyncStatus().app_build,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/sync/status', requireAuth, (req, res) => {
  return res.json(getSyncStatus());
});

app.get('/api/sync/stream', (req, res) => {
  const rawToken =
    (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : req.headers.authorization) ||
    req.query?.token;
  if (!rawToken) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Access token missing' });
  }
  try {
    const decoded = jwt.verify(String(rawToken), getJwtSecret());
    const user = db.findUserById(decoded.id);
    if (!user || user.status !== 'active' || (decoded.tv ?? 0) !== (user.token_version ?? 0)) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
  } catch {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  registerClient(req, res);
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api', productRoutes);
app.use('/api/pos', posRoutes);
app.use('/api/kitchen', kitchenRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api', purchaseRoutes);
app.use('/api', customerRoutes);
app.use('/api', employeeRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/cash', cashRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api', tableRoutes);
app.use('/api', settingRoutes);
app.use('/api', menuGalleryRoutes);
app.use('/api/print', printRoutes);

// Fallback SPA route for client desktop terminals
app.get('*', (req, res) => {
  const indexPath = path.join(frontendPublic, 'index.html');
  if (path.extname(req.path) === '') {
    if (typeof res.sendFile === 'function') {
      res.sendFile(indexPath);
    } else if (fs.existsSync(indexPath)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(fs.readFileSync(indexPath, 'utf8'));
    } else {
      res.status(404).send('Not Found');
    }
  } else {
    res.status(404).send('Not Found');
  }
});

export default app;
