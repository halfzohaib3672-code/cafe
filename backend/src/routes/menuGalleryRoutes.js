import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  STORAGE_GALLERY_DIR,
  UPLOAD_GALLERY_DIR,
  ensureWritableDirectories,
  resolvePublicAssetPath,
  resolveStorageGalleryPath,
} from '../config/paths.js';

ensureWritableDirectories();
const PUBLIC_GALLERY_DIR = UPLOAD_GALLERY_DIR;

const router = express.Router();

// GET /api/menu-gallery
router.get('/menu-gallery', requireAuth, (req, res) => {
  const posters = [...(db.data.menu_gallery || [])].sort((a, b) => a.slot - b.slot);
  return res.json({ success: true, count: posters.length, posters });
});

// GET /api/menu-gallery/:slot/download (Export / Save Poster)
router.get('/menu-gallery/:slot/download', requireAuth, (req, res) => {
  const slotNum = Number(req.params.slot);
  const poster = (db.data.menu_gallery || []).find((g) => g.slot === slotNum);
  if (!poster) return res.status(404).json({ success: false, error: 'Menu image slot not found' });

  const targetFile = resolveStorageGalleryPath(poster.original_name || poster.filename || poster.file_path)
    || resolvePublicAssetPath(poster.file_path);

  if (!fs.existsSync(targetFile)) {
    return res.status(404).json({ success: false, error: 'Menu image file missing on storage' });
  }

  const downloadName = poster.original_name || `garagem_menu_${slotNum}.jpg`;
  res.setHeader('Content-Type', poster.mime_type || 'image/jpeg');
  res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
  return res.end(fs.readFileSync(targetFile));
});

// PUT /api/menu-gallery/:slot (Admin replaces Menu Image 1 or Menu Image 2 cleanly)
router.put('/menu-gallery/:slot', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const slotNum = Number(req.params.slot);
  if (![1, 2].includes(slotNum)) {
    return res.status(400).json({ success: false, error: 'Invalid menu gallery slot (must be 1 or 2)' });
  }

  const { data_base64, title, original_name, width, height } = req.body;
  if (!data_base64) {
    return res.status(400).json({ success: false, error: 'Image data_base64 is required' });
  }

  let mime = 'image/jpeg';
  let rawBase64 = String(data_base64);
  const match = rawBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (match) {
    mime = match[1];
    rawBase64 = match[2];
  }

  const extMap = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const ext = extMap[mime.toLowerCase()];
  if (!ext) {
    return res.status(400).json({ success: false, error: 'Unsupported poster image format (use JPEG, PNG, WEBP)' });
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length > 15 * 1024 * 1024) {
    return res.status(400).json({ success: false, error: 'Menu image exceeds 15 MB limit' });
  }

  const filename = `garagem_menu_${slotNum}_custom_${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(PUBLIC_GALLERY_DIR, filename), buffer);
  fs.writeFileSync(path.join(STORAGE_GALLERY_DIR, filename), buffer);

  if (!Array.isArray(db.data.menu_gallery)) db.data.menu_gallery = [];
  let poster = db.data.menu_gallery.find((g) => g.slot === slotNum);

  // Clean previous custom poster file while preserving original starter files safely
  if (poster && poster.original_name && poster.original_name.includes('_custom_')) {
    const oldPub = path.join(PUBLIC_GALLERY_DIR, poster.original_name);
    const oldStore = path.join(STORAGE_GALLERY_DIR, poster.original_name);
    if (fs.existsSync(oldPub)) fs.unlinkSync(oldPub);
    if (fs.existsSync(oldStore)) fs.unlinkSync(oldStore);
  }

  const publicUrl = `/uploads/menu-gallery/${filename}`;
  const storeRel = `backend/storage/menu_gallery/${filename}`;

  if (poster) {
    poster.title = title || poster.title;
    poster.file_path = publicUrl;
    poster.storage_path = storeRel;
    poster.original_name = original_name || filename;
    poster.mime_type = mime;
    poster.width = Number(width) || poster.width;
    poster.height = Number(height) || poster.height;
    poster.size_bytes = buffer.length;
    poster.uploaded_by = req.user.id;
    poster.updated_at = new Date().toISOString();
  } else {
    poster = {
      id: slotNum,
      slot: slotNum,
      title: title || `Menu Image ${slotNum}`,
      file_path: publicUrl,
      storage_path: storeRel,
      original_name: original_name || filename,
      mime_type: mime,
      width: Number(width) || null,
      height: Number(height) || null,
      size_bytes: buffer.length,
      uploaded_by: req.user.id,
      uploaded_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.data.menu_gallery.push(poster);
  }

  db.save();
  db.logAudit(req.user.id, 'MENU_GALLERY_UPDATE', 'MenuGallery', `Updated Menu Image ${slotNum} (${filename}, ${buffer.length} bytes)`);
  return res.json({ success: true, message: `Menu Image ${slotNum} updated permanently`, poster });
});

export default router;
