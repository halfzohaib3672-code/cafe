import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read-only application root (works identically in dev, Node server, and Electron app.asar)
export const APP_ROOT = path.resolve(__dirname, '../../..');
export const BUNDLED_PUBLIC_ROOT = path.join(APP_ROOT, 'frontend', 'public');
export const BUNDLED_DATA_FILE = path.join(APP_ROOT, 'backend', 'data', 'pizza_cafe_db.json');
export const BUNDLED_STORAGE_GALLERY_DIR = path.join(APP_ROOT, 'backend', 'storage', 'menu_gallery');

const customUserData = process.env.PIZZA_USER_DATA_DIR
  ? path.resolve(process.env.PIZZA_USER_DATA_DIR)
  : null;

export const IS_DESKTOP_USER_DATA = Boolean(customUserData);
export const USER_DATA_ROOT = customUserData;

export const DATA_DIR = customUserData
  ? path.join(customUserData, 'data')
  : path.join(APP_ROOT, 'backend', 'data');

export const DATA_FILE = path.join(DATA_DIR, 'pizza_cafe_db.json');

export const BACKUP_DIR = customUserData
  ? path.join(customUserData, 'backups')
  : path.join(APP_ROOT, 'backups');

export const STORAGE_GALLERY_DIR = customUserData
  ? path.join(customUserData, 'storage', 'menu_gallery')
  : BUNDLED_STORAGE_GALLERY_DIR;

export const WRITABLE_PUBLIC_ROOT = customUserData
  ? path.join(customUserData, 'public')
  : BUNDLED_PUBLIC_ROOT;

export const UPLOAD_PROD_DIR = path.join(WRITABLE_PUBLIC_ROOT, 'uploads', 'products');
export const UPLOAD_BRAND_DIR = path.join(WRITABLE_PUBLIC_ROOT, 'uploads', 'branding');
export const UPLOAD_GALLERY_DIR = path.join(WRITABLE_PUBLIC_ROOT, 'uploads', 'menu-gallery');

export function ensureWritableDirectories() {
  for (const dir of [DATA_DIR, BACKUP_DIR, STORAGE_GALLERY_DIR, UPLOAD_PROD_DIR, UPLOAD_BRAND_DIR, UPLOAD_GALLERY_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * In packaged Electron mode, preserve existing customer/order records automatically
 * by copying an existing live Windows DB or bundled seed into AppData userData once.
 */
export function ensureSeedDatabaseCopied() {
  ensureWritableDirectories();
  if (!customUserData || fs.existsSync(DATA_FILE)) return;

  const candidates = [];
  if (process.env.LOCALAPPDATA) {
    candidates.push(
      path.join(process.env.LOCALAPPDATA, 'Programs', 'GaragemPizzaCafe', 'backend', 'data', 'pizza_cafe_db.json')
    );
  }
  candidates.push(BUNDLED_DATA_FILE);

  for (const src of candidates) {
    try {
      if (src && fs.existsSync(src)) {
        const raw = fs.readFileSync(src, 'utf8');
        if (raw.trim()) {
          JSON.parse(raw);
          fs.copyFileSync(src, DATA_FILE);
          break;
        }
      }
    } catch (err) {
      // Ignore corrupt/unreadable candidate and continue to next fallback
    }
  }
}

export function resolvePublicAssetPath(relPublicUrlOrPath) {
  const cleanRel = String(relPublicUrlOrPath || '').replace(/^[/\\]+/, '');
  if (!cleanRel) return null;
  const writableCandidate = path.join(WRITABLE_PUBLIC_ROOT, cleanRel);
  if (fs.existsSync(writableCandidate)) return writableCandidate;
  const bundledCandidate = path.join(BUNDLED_PUBLIC_ROOT, cleanRel);
  if (fs.existsSync(bundledCandidate)) return bundledCandidate;
  return null;
}

export function resolveStorageGalleryPath(filenameOrRel) {
  const baseName = path.basename(String(filenameOrRel || ''));
  if (!baseName) return null;
  const candidates = [
    path.join(STORAGE_GALLERY_DIR, baseName),
    path.join(UPLOAD_GALLERY_DIR, baseName),
    path.join(BUNDLED_STORAGE_GALLERY_DIR, baseName),
    path.join(BUNDLED_PUBLIC_ROOT, 'uploads', 'menu-gallery', baseName),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}
