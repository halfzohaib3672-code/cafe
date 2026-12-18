import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import db from '../database/dbStore.js';
import { runInventoryUpgradeMigration } from '../database/inventoryMigration.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  BACKUP_DIR,
  BUNDLED_PUBLIC_ROOT,
  STORAGE_GALLERY_DIR,
  UPLOAD_BRAND_DIR,
  WRITABLE_PUBLIC_ROOT,
  ensureWritableDirectories,
} from '../config/paths.js';

ensureWritableDirectories();
const PUBLIC_ROOT = WRITABLE_PUBLIC_ROOT;

const router = express.Router();

function collectMediaAssets() {
  const assets = [];
  const seen = new Set();
  const subFolders = ['uploads/menu-gallery', 'uploads/branding', 'uploads/products'];
  const searchRoots = WRITABLE_PUBLIC_ROOT === BUNDLED_PUBLIC_ROOT
    ? [WRITABLE_PUBLIC_ROOT]
    : [WRITABLE_PUBLIC_ROOT, BUNDLED_PUBLIC_ROOT];

  for (const rootDir of searchRoots) {
    for (const relSub of subFolders) {
      const absDir = path.join(rootDir, relSub);
      if (!fs.existsSync(absDir)) continue;
      for (const file of fs.readdirSync(absDir)) {
        const relPublicPath = `${relSub}/${file}`;
        if (seen.has(relPublicPath)) continue;
        const fullPath = path.join(absDir, file);
        if (fs.statSync(fullPath).isFile()) {
          seen.add(relPublicPath);
          assets.push({
            rel_public_path: relPublicPath,
            is_menu_gallery: relSub === 'uploads/menu-gallery',
            filename: file,
            data_base64: fs.readFileSync(fullPath).toString('base64'),
          });
        }
      }
    }
  }
  return assets;
}

function restoreMediaAssets(assets = []) {
  const allowedPrefixes = ['uploads/menu-gallery/', 'uploads/branding/', 'uploads/products/'];
  const resolvedRoot = path.resolve(PUBLIC_ROOT);
  for (const asset of assets) {
    if (!asset?.rel_public_path || !asset?.data_base64) continue;
    const normRel = String(asset.rel_public_path).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!allowedPrefixes.some((p) => normRel.startsWith(p))) continue;
    const targetPublic = path.resolve(resolvedRoot, normRel);
    if (!targetPublic.startsWith(resolvedRoot + path.sep)) continue;
    fs.mkdirSync(path.dirname(targetPublic), { recursive: true });
    const buf = Buffer.from(asset.data_base64, 'base64');
    fs.writeFileSync(targetPublic, buf);
    if (asset.is_menu_gallery && asset.filename) {
      fs.writeFileSync(path.join(STORAGE_GALLERY_DIR, path.basename(asset.filename)), buf);
    }
  }
}

const ALLOWED_SETTINGS_KEYS = new Set([
  'cafe_name', 'cafe_name_ur', 'tagline', 'address', 'phone', 'email', 'website',
  'currency', 'tax_percent', 'delivery_charges', 'menu_brand_name', 'menu_brand_tagline',
  'whatsapp_number', 'whatsapp_auto_send', 'whatsapp_include_prices',
  'printer_name', 'printer_paper_width', 'printer_page_mode', 'printer_custom_width_mm',
  'printable_width_mm', 'printer_margin_mm', 'printer_margin_top_mm', 'printer_margin_right_mm',
  'printer_margin_bottom_mm', 'printer_margin_left_mm', 'printer_bottom_padding_mm',
  'printer_scale_pct', 'printer_color_mode', 'printer_density', 'print_method',
  'receipt_language_mode', 'printer_font_weight', 'printer_font_size', 'printer_heading_size',
  'printer_line_height', 'printer_font_family', 'printer_copies', 'printer_logo_size',
  'printer_header_note', 'printer_footer_text', 'receipt_title_top', 'receipt_title_bottom',
  'receipt_subtitle', 'receipt_custom_fields', 'printer_show_logo', 'printer_show_address',
  'printer_show_datetime', 'printer_show_order_type', 'printer_show_cashier',
  'printer_show_customer', 'printer_show_walkin', 'printer_show_customer_phone',
  'printer_show_deal_items', 'printer_show_payment', 'printer_auto_fit_height',
  'printer_compact_mode', 'auto_cut', 'auto_print_after_order', 'escpos_cut_verified',
  'escpos_density_verified', 'auto_print_receipt', 'auto_print_kitchen',
]);

// GET /api/settings
router.get('/settings', requireAuth, (req, res) => {
  return res.json({ success: true, settings: db.data.app_settings });
});

// PUT /api/settings
router.put('/settings', requireAuth, requireRole(['admin']), (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  for (const [k, v] of Object.entries(body)) {
    if (ALLOWED_SETTINGS_KEYS.has(k)) {
      db.data.app_settings[k] = v;
    }
  }
  db.save();
  db.logAudit(req.user.id, 'SETTINGS_UPDATE', 'Settings', 'Updated restaurant branding, tax, or printer configuration');
  return res.json({ success: true, message: 'Settings saved successfully', settings: db.data.app_settings });
});

// PUT /api/settings/whatsapp (Configure saved WhatsApp order number & auto-send preference)
router.put('/settings/whatsapp', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { whatsapp_number, whatsapp_auto_send, whatsapp_include_prices } = req.body;
  if (whatsapp_number !== undefined) {
    db.data.app_settings.whatsapp_number = String(whatsapp_number || '').trim();
  }
  if (whatsapp_auto_send !== undefined) {
    db.data.app_settings.whatsapp_auto_send = Boolean(whatsapp_auto_send);
  }
  if (whatsapp_include_prices !== undefined) {
    db.data.app_settings.whatsapp_include_prices = Boolean(whatsapp_include_prices);
  }
  db.save();
  db.logAudit(
    req.user.id,
    'WHATSAPP_SETTINGS_UPDATE',
    'Settings',
    `Updated WhatsApp order number (${db.data.app_settings.whatsapp_number || 'cleared'})`
  );
  return res.json({ success: true, message: 'WhatsApp settings saved', settings: db.data.app_settings });
});

// PUT /api/settings/printer (Full Thermal & Standard Receipt Printer Settings)
router.put('/settings/printer', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const b = req.body || {};
  const validWidths = ['58mm', '72mm', '80mm', 'A4', 'custom'];
  const validPageModes = ['sheet', 'thermal_roll'];
  const validColors = ['dark_black', 'black_white', 'color'];
  const validWeights = ['normal', 'medium', 'bold', 'extra_bold'];
  const validFonts = ['mono', 'sans', 'consolas'];
  const clamp = (val, min, max, def) => {
    const n = Number(val);
    return Number.isNaN(n) ? def : Math.min(max, Math.max(min, n));
  };

  const s = db.data.app_settings;
  if (validWidths.includes(b.printer_paper_width)) s.printer_paper_width = b.printer_paper_width;
  if (validPageModes.includes(b.printer_page_mode)) s.printer_page_mode = b.printer_page_mode;
  if (b.printer_custom_width_mm !== undefined) s.printer_custom_width_mm = clamp(b.printer_custom_width_mm, 48, 220, 58);
  if (b.printable_width_mm !== undefined) s.printable_width_mm = clamp(b.printable_width_mm, 36, 80, 48);
  if (b.printer_margin_mm !== undefined) s.printer_margin_mm = clamp(b.printer_margin_mm, 0, 20, 1.5);
  if (b.printer_margin_top_mm !== undefined) s.printer_margin_top_mm = clamp(b.printer_margin_top_mm, 0, 25, 1.5);
  if (b.printer_margin_right_mm !== undefined) s.printer_margin_right_mm = clamp(b.printer_margin_right_mm, 0, 20, 1.5);
  if (b.printer_margin_left_mm !== undefined) s.printer_margin_left_mm = clamp(b.printer_margin_left_mm, 0, 20, 1.5);
  if (b.printer_margin_bottom_mm !== undefined) {
    s.printer_margin_bottom_mm = clamp(b.printer_margin_bottom_mm, 0, 25, 2);
    s.printer_bottom_padding_mm = s.printer_margin_bottom_mm;
  } else if (b.printer_bottom_padding_mm !== undefined) {
    s.printer_bottom_padding_mm = clamp(b.printer_bottom_padding_mm, 0, 25, 2);
    s.printer_margin_bottom_mm = s.printer_bottom_padding_mm;
  }
  if (b.printer_scale_pct !== undefined) s.printer_scale_pct = Math.round(clamp(b.printer_scale_pct, 70, 125, 100));
  if (validColors.includes(b.printer_color_mode)) s.printer_color_mode = b.printer_color_mode;
  if (['light', 'standard', 'dark', 'extra_dark'].includes(b.printer_density)) s.printer_density = b.printer_density;
  if (['windows_driver', 'escpos_raw', 'escpos_raster'].includes(b.print_method)) s.print_method = b.print_method;
  if (['en', 'ur_en'].includes(b.receipt_language_mode)) s.receipt_language_mode = b.receipt_language_mode;
  if (validWeights.includes(b.printer_font_weight)) s.printer_font_weight = b.printer_font_weight;
  if (b.printer_font_size !== undefined) s.printer_font_size = clamp(b.printer_font_size, 8, 24, 11.5);
  if (b.printer_heading_size !== undefined) s.printer_heading_size = clamp(b.printer_heading_size, 10, 30, 21);
  if (b.printer_line_height !== undefined) s.printer_line_height = clamp(b.printer_line_height, 1.0, 2.2, 1.3);
  if (validFonts.includes(b.printer_font_family)) s.printer_font_family = b.printer_font_family;
  if (b.printer_copies !== undefined) s.printer_copies = Math.round(clamp(b.printer_copies, 1, 3, 1));
  if (b.printer_logo_size !== undefined) s.printer_logo_size = Math.round(clamp(b.printer_logo_size, 24, 100, 48));
  if (b.printer_name !== undefined) s.printer_name = String(b.printer_name || '').trim() || 'Default Thermal Receipt Printer';
  if (b.printer_header_note !== undefined) s.printer_header_note = String(b.printer_header_note || '').trim();
  if (b.printer_footer_text !== undefined) s.printer_footer_text = String(b.printer_footer_text || '').trim();
  if (b.receipt_title_top !== undefined) s.receipt_title_top = String(b.receipt_title_top || '').trim() || 'GARAGEM';
  if (b.receipt_title_bottom !== undefined) s.receipt_title_bottom = String(b.receipt_title_bottom).trim();
  if (b.receipt_subtitle !== undefined) s.receipt_subtitle = String(b.receipt_subtitle).trim();
  if (b.address !== undefined) s.address = String(b.address).trim();
  if (b.phone !== undefined) s.phone = String(b.phone).trim();
  if (Array.isArray(b.receipt_custom_fields)) {
    const validPos = new Set(['header', 'meta', 'footer']);
    s.receipt_custom_fields = b.receipt_custom_fields
      .slice(0, 12)
      .map((cf, idx) => ({
        id: String(cf?.id || `cf_${idx + 1}`),
        position: validPos.has(cf?.position) ? cf.position : 'meta',
        label: String(cf?.label || '').trim(),
        value: String(cf?.value || '').trim(),
      }))
      .filter((cf) => cf.label || cf.value);
  }

  for (const boolKey of [
    'printer_show_logo',
    'printer_show_address',
    'printer_show_datetime',
    'printer_show_order_type',
    'printer_show_cashier',
    'printer_show_customer',
    'printer_show_walkin',
    'printer_show_customer_phone',
    'printer_show_deal_items',
    'printer_show_payment',
    'printer_auto_fit_height',
    'printer_compact_mode',
    'auto_cut',
    'auto_print_after_order',
    'escpos_cut_verified',
    'escpos_density_verified',
    'auto_print_receipt',
    'auto_print_kitchen',
  ]) {
    if (b[boolKey] !== undefined) s[boolKey] = Boolean(b[boolKey]);
  }
  if (b.auto_print_after_order !== undefined && b.auto_print_kitchen === undefined) {
    s.auto_print_kitchen = Boolean(b.auto_print_after_order);
  } else if (b.auto_print_kitchen !== undefined && b.auto_print_after_order === undefined) {
    s.auto_print_after_order = Boolean(b.auto_print_kitchen);
  }

  db.save();
  db.logAudit(
    req.user.id,
    'PRINTER_SETTINGS_UPDATE',
    'Settings',
    `Printer config: ${s.printer_paper_width} | ${s.printer_color_mode} | weight=${s.printer_font_weight} | size=${s.printer_font_size}px`
  );
  return res.json({ success: true, message: 'Printer settings saved cleanly', settings: s });
});

// POST /api/settings/logo (Upload editable restaurant logo)
router.post('/settings/logo', requireAuth, requireRole(['admin']), (req, res) => {
  const { data_base64 } = req.body;
  if (!data_base64) return res.status(400).json({ success: false, error: 'Logo image data_base64 is required' });

  let mime = 'image/png';
  let rawBase64 = String(data_base64);
  const match = rawBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (match) {
    mime = match[1];
    rawBase64 = match[2];
  }
  const extMap = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg' };
  const ext = extMap[mime.toLowerCase()];
  if (!ext) return res.status(400).json({ success: false, error: 'Unsupported logo image format' });

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length > 3 * 1024 * 1024) return res.status(400).json({ success: false, error: 'Logo size exceeds 3 MB' });

  if (db.data.app_settings.menu_logo_url && db.data.app_settings.menu_logo_url.startsWith('/uploads/branding/restaurant_logo_')) {
    const oldPath = path.join(UPLOAD_BRAND_DIR, path.basename(db.data.app_settings.menu_logo_url));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  const filename = `restaurant_logo_${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_BRAND_DIR, filename), buffer);

  db.data.app_settings.menu_logo_url = `/uploads/branding/${filename}`;
  db.data.app_settings.logo_removed_by_admin = false;
  db.save();
  db.logAudit(req.user.id, 'LOGO_UPDATE', 'Settings', `Uploaded new restaurant menu logo (${filename})`);
  return res.json({ success: true, menu_logo_url: db.data.app_settings.menu_logo_url, settings: db.data.app_settings });
});

// DELETE /api/settings/logo
router.delete('/settings/logo', requireAuth, requireRole(['admin']), (req, res) => {
  if (db.data.app_settings.menu_logo_url && db.data.app_settings.menu_logo_url.startsWith('/uploads/branding/restaurant_logo_')) {
    const oldPath = path.join(UPLOAD_BRAND_DIR, path.basename(db.data.app_settings.menu_logo_url));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }
  db.data.app_settings.menu_logo_url = null;
  db.data.app_settings.logo_removed_by_admin = true;
  db.save();
  db.logAudit(req.user.id, 'LOGO_REMOVE', 'Settings', 'Removed custom restaurant logo');
  return res.json({ success: true, settings: db.data.app_settings });
});

// GET /api/audit-logs
router.get('/audit-logs', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  return res.json({
    success: true,
    logs: (db.data.audit_logs || []).slice(0, 150),
  });
});

function createBackupArchive(userId, prefix = 'pizza_cafe_backup') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFileName = `${prefix}_${stamp}.json`;
  const backupFilePath = path.join(BACKUP_DIR, backupFileName);
  const mediaBundleName = `${prefix}_${stamp}.media.json`;
  const mediaBundlePath = path.join(BACKUP_DIR, mediaBundleName);

  const mediaAssets = collectMediaAssets();
  fs.writeFileSync(backupFilePath, JSON.stringify(db.data, null, 2), 'utf8');
  fs.writeFileSync(mediaBundlePath, JSON.stringify({ created_at: new Date().toISOString(), assets: mediaAssets }), 'utf8');

  db.logAudit(userId, 'DATABASE_BACKUP', 'Backup', `Created backup archive ${backupFileName} (+ ${mediaAssets.length} menu/product image assets)`);
  return {
    filename: backupFileName,
    media_bundle: mediaBundleName,
    media_count: mediaAssets.length,
    path: backupFilePath,
    created_at: new Date().toISOString(),
  };
}

// POST /api/backup (Create database + Menu Gallery + Media backup)
router.post('/backup', requireAuth, requireRole(['admin']), (req, res) => {
  const bak = createBackupArchive(req.user.id);
  return res.json({
    success: true,
    message: 'Database & Menu Gallery media backup created successfully',
    ...bak,
  });
});

// POST /api/settings/reset-records (Clear monthly or all transactional & sample values while preserving menu & settings)
router.post('/settings/reset-records', requireAuth, requireRole(['admin']), (req, res) => {
  const { scope = 'all', month = '', clear_parties = false, reset_stock = true } = req.body || {};
  if (scope === 'month' && !/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ success: false, error: 'Valid YYYY-MM month is required for monthly clear' });
  }

  const safetyBackup = createBackupArchive(req.user.id, 'pre_reset_backup');
  const result = db.resetTransactionalRecords({ scope, month, clear_parties: Boolean(clear_parties), reset_stock: reset_stock !== false });
  db.logAudit(
    req.user.id,
    'RECORDS_RESET',
    'Settings',
    scope === 'month' ? `Cleared monthly records for ${month}` : `Reset all transactional records & balances (clear_parties=${Boolean(clear_parties)})`
  );

  return res.json({
    success: true,
    message: scope === 'month' ? `Cleared records for ${month}` : 'All sample/monthly financial records reset to Rs. 0',
    backup_filename: safetyBackup.filename,
    result,
  });
});

// POST /api/restore (Restore database + Menu Gallery + Media assets)
router.post('/restore', requireAuth, requireRole(['admin']), (req, res) => {
  const { filename } = req.body;
  if (!filename) return res.status(400).json({ success: false, error: 'Backup filename is required' });

  const safeName = path.basename(filename);
  const backupFilePath = path.join(BACKUP_DIR, safeName);
  if (!fs.existsSync(backupFilePath)) {
    return res.status(404).json({ success: false, error: 'Backup file not found in backups directory' });
  }

  const restoredData = JSON.parse(fs.readFileSync(backupFilePath, 'utf8'));
  const mediaPath = path.join(BACKUP_DIR, safeName.replace(/\.json$/i, '.media.json'));
  let restoredMediaCount = 0;
  if (fs.existsSync(mediaPath)) {
    const mediaBundle = JSON.parse(fs.readFileSync(mediaPath, 'utf8'));
    if (Array.isArray(mediaBundle.assets)) {
      restoreMediaAssets(mediaBundle.assets);
      restoredMediaCount = mediaBundle.assets.length;
    }
  }

  db.data = restoredData;
  if (typeof db.ensureAppSettingsDefaults === 'function') db.ensureAppSettingsDefaults();
  runInventoryUpgradeMigration(db);
  db.save();

  db.logAudit(req.user.id, 'DATABASE_RESTORE', 'Backup', `Restored database & ${restoredMediaCount} media files from ${safeName}`);
  return res.json({
    success: true,
    message: `Database restored cleanly (+ ${restoredMediaCount} media files)`,
    restored_media_count: restoredMediaCount,
  });
});

// GET /api/backups (List backups)
router.get('/backups', requireAuth, requireRole(['admin']), (req, res) => {
  const files = fs.readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.media.json'))
    .map((f) => {
      const stats = fs.statSync(path.join(BACKUP_DIR, f));
      const hasMedia = fs.existsSync(path.join(BACKUP_DIR, f.replace(/\.json$/i, '.media.json')));
      return {
        filename: f,
        size_bytes: stats.size,
        includes_media: hasMedia,
        created_at: stats.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return res.json({ success: true, count: files.length, backups: files });
});

// GET /api/network-info (Live Local / Wi-Fi Shareable Links)
router.get('/network-info', requireAuth, (req, res) => {
  const port = Number(process.env.PORT || 5000);
  const ifs = os.networkInterfaces();
  const lanUrls = [];
  for (const [ifaceName, addrs] of Object.entries(ifs)) {
    for (const addr of addrs || []) {
      if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
        lanUrls.push({
          interface: ifaceName,
          ip: addr.address,
          url: `http://${addr.address}:${port}`,
        });
      }
    }
  }
  const preferred =
    lanUrls.find((x) => /wi-fi|wifi|wlan|ethernet/i.test(x.interface)) || lanUrls[0] || null;
  return res.json({
    success: true,
    port,
    local_url: `http://localhost:${port}`,
    primary_lan_url: preferred ? preferred.url : `http://localhost:${port}`,
    lan_urls: lanUrls,
  });
});

export default router;
