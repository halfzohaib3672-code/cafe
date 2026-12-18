import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { UPLOAD_PROD_DIR, ensureWritableDirectories } from '../config/paths.js';

ensureWritableDirectories();

const router = express.Router();

// Helper to save base64 image file cleanly on local disk
export function saveUploadedBase64(dataUrlOrBase64, prefixName, targetDir, publicUrlPrefix) {
  let mime = 'image/jpeg';
  let rawBase64 = String(dataUrlOrBase64 || '');
  const dataUrlMatch = rawBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    mime = dataUrlMatch[1];
    rawBase64 = dataUrlMatch[2];
  }

  const extMap = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif' };
  const ext = extMap[mime.toLowerCase()];
  if (!ext) {
    throw new Error('Unsupported image format. Allowed: JPEG, PNG, WEBP, GIF.');
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Image exceeds 5 MB limit.');
  }

  const safeFilename = `${prefixName}_${Date.now()}.${ext}`;
  const fullPath = path.join(targetDir, safeFilename);
  fs.writeFileSync(fullPath, buffer);

  return {
    filename: safeFilename,
    mime_type: mime,
    size_bytes: buffer.length,
    public_url: `${publicUrlPrefix}/${safeFilename}`,
  };
}

// GET /api/products/menu-summary
router.get('/products/menu-summary', requireAuth, (req, res) => {
  const summary = db.getMenuSummary();
  return res.json({ success: true, summary });
});

// GET /api/products/export (CSV Export)
router.get('/products/export', requireAuth, (req, res) => {
  const products = db.getEnrichedProducts({ includeInactive: true });
  const rows = [['Product ID', 'Menu Source', 'Category', 'Product Name', 'Size / Variant', 'Price (PKR)', 'Price Status', 'Is Deal', 'Deal Components', 'Active', 'Needs Review', 'Notes']];

  for (const p of products) {
    const compText = (p.deal_components || []).map((c) => c.component_name).join(' | ');
    if (p.sizes && p.sizes.length > 0) {
      for (const s of p.sizes) {
        rows.push([
          p.id,
          p.menu_source || 'garagem_ham_burger',
          p.category_name,
          p.name,
          s.size_name,
          s.selling_price === null ? 'UNSET' : s.selling_price,
          s.price_status || p.price_status,
          p.is_deal ? 'YES' : 'NO',
          compText,
          p.is_active !== false ? 'ACTIVE' : 'ARCHIVED',
          s.needs_review || p.needs_review ? 'REVIEW' : 'OK',
          p.review_notes || '',
        ]);
      }
    } else {
      rows.push([
        p.id,
        p.menu_source || 'garagem_ham_burger',
        p.category_name,
        p.name,
        p.size || 'Regular',
        p.selling_price === null ? 'UNSET' : p.selling_price,
        p.price_status,
        p.is_deal ? 'YES' : 'NO',
        compText,
        p.is_active !== false ? 'ACTIVE' : 'ARCHIVED',
        p.needs_review ? 'REVIEW' : 'OK',
        p.review_notes || '',
      ]);
    }
  }

  const csv = rows
    .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="garagem_ham_burger_menu.csv"');
  return res.send(csv);
});

// GET /api/products
router.get('/products', requireAuth, (req, res) => {
  const { category_id, menu_source, include_inactive, search } = req.query;
  let products = db.getEnrichedProducts({
    category_id: category_id || null,
    menu_source: menu_source || null,
    includeInactive: include_inactive === 'true' || include_inactive === '1',
  });

  if (search) {
    const q = String(search).toLowerCase();
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
    );
  }

  return res.json({ success: true, count: products.length, products });
});

// GET /api/price-history
router.get('/price-history', requireAuth, (req, res) => {
  const history = (db.data.price_history || []).map((h) => {
    const prod = db.getProductById(h.product_id);
    const user = h.changed_by ? db.findUserById(h.changed_by) : null;
    return {
      ...h,
      product_name: prod ? prod.name : `Product #${h.product_id}`,
      changed_by_name: user ? user.full_name : 'System',
    };
  });
  return res.json({ success: true, count: history.length, history });
});

// GET /api/categories
router.get('/categories', requireAuth, (req, res) => {
  const { include_inactive, menu_source } = req.query;
  const categories = db.getCategories({
    includeInactive: include_inactive === 'true',
    menuSource: menu_source || null,
  });
  return res.json({ success: true, count: categories.length, categories });
});

// POST /api/categories
router.post('/categories', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { name, name_ur, icon, menu_source } = req.body;
  if (!name) return res.status(400).json({ success: false, error: 'Category name is required' });
  const cat = db.createCategory({ name, name_ur, icon, menu_source: menu_source || 'garagem_ham_burger' });
  db.logAudit(req.user.id, 'CATEGORY_CREATE', 'Menu', `Created category ${cat.name} (ID: ${cat.id})`);
  return res.status(201).json({ success: true, message: 'Category created successfully', category: cat });
});

// PUT /api/categories/:id
router.put('/categories/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const updated = db.updateCategory(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'Category not found' });
  db.logAudit(req.user.id, 'CATEGORY_UPDATE', 'Menu', `Updated category ${updated.name} (ID: ${updated.id})`);
  return res.json({ success: true, message: 'Category updated successfully', category: updated });
});

// DELETE /api/categories/:id
router.delete('/categories/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const permanent = req.query.permanent === 'true' || req.query.permanent === '1';
  if (permanent) {
    const activeItems = db.getProducts(req.params.id, { includeInactive: false });
    if (activeItems.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Folder mein abhi ${activeItems.length} active item(s) hain. Pehle unhein delete ya archive karein.`,
      });
    }
    const deleted = db.deleteCategory(req.params.id, false);
    if (!deleted) return res.status(404).json({ success: false, error: 'Category not found' });
    db.logAudit(req.user.id, 'CATEGORY_DELETE', 'Menu', `Permanently deleted category ${deleted.name} (ID: ${deleted.id})`);
    return res.json({ success: true, permanently_deleted: true, message: 'Category permanently deleted', category: deleted });
  }
  const archived = db.deleteCategory(req.params.id, true);
  if (!archived) return res.status(404).json({ success: false, error: 'Category not found' });
  db.logAudit(req.user.id, 'CATEGORY_ARCHIVE', 'Menu', `Archived category ${archived.name} (ID: ${archived.id})`);
  return res.json({ success: true, message: 'Category archived successfully', category: archived });
});

// POST /api/products
router.post('/products', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { name, category_id, size, selling_price, cost_price, image_url, name_ur, sizes, is_deal, deal_components, description, track_stock, linked_ingredient_id } = req.body;
  if (!name || !category_id) {
    return res.status(400).json({ success: false, error: 'Product name and category are required' });
  }
  const hasSell = selling_price !== undefined && selling_price !== '' && selling_price !== null;
  if (hasSell && (!Number.isFinite(Number(selling_price)) || Number(selling_price) < 0)) {
    return res.status(400).json({ success: false, error: 'selling_price must be a non-negative number' });
  }
  if (cost_price !== undefined && cost_price !== '' && cost_price !== null && (!Number.isFinite(Number(cost_price)) || Number(cost_price) < 0)) {
    return res.status(400).json({ success: false, error: 'cost_price must be a non-negative number' });
  }

  const newProd = db.createProduct(
    {
      name,
      name_ur: name_ur || name,
      description: description || '',
      category_id: Number(category_id),
      size: size || (is_deal ? 'Deal' : 'Regular'),
      selling_price: selling_price === undefined || selling_price === '' || selling_price === null ? null : Number(selling_price),
      cost_price: Number(cost_price) || 0,
      image_url: image_url || null,
      sizes: Array.isArray(sizes) ? sizes : null,
      is_deal: Boolean(is_deal),
      deal_components: Array.isArray(deal_components) ? deal_components : null,
      track_stock: Boolean(track_stock),
      linked_ingredient_id: linked_ingredient_id ? Number(linked_ingredient_id) : null,
      menu_source: 'garagem_ham_burger',
    },
    req.user.id
  );

  db.logAudit(req.user.id, 'PRODUCT_CREATE', 'Menu', `Created product ${newProd.name} (ID: ${newProd.id})`);
  const enriched = db.getEnrichedProducts({ includeInactive: true }).find((p) => p.id === newProd.id);
  return res.status(201).json({ success: true, message: 'Product created successfully', product: enriched || newProd });
});

// PUT /api/products/:id
router.put('/products/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const before = db.getProductById(req.params.id);
  if (!before) {
    return res.status(404).json({ success: false, error: 'Product not found' });
  }
  const updated = db.updateProduct(req.params.id, req.body, req.user.id);
  db.logAudit(req.user.id, 'PRODUCT_UPDATE', 'Menu', `Updated product ${updated.name} (ID: ${updated.id})`);

  const enriched = db.getEnrichedProducts({ includeInactive: true }).find((p) => p.id === updated.id);
  return res.json({ success: true, message: 'Product updated successfully', product: enriched || updated });
});

// DELETE /api/products/:id (Archives by default, or permanently deletes when ?permanent=true)
router.delete('/products/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const permanent = req.query.permanent === 'true' || req.query.permanent === '1';
  const target = db.getProductById(req.params.id);
  if (!target) return res.status(404).json({ success: false, error: 'Product not found' });

  if (permanent) {
    if (target.image_url && target.image_url.startsWith('/uploads/products/prod_')) {
      const oldFile = path.join(UPLOAD_PROD_DIR, path.basename(target.image_url));
      if (fs.existsSync(oldFile)) {
        try { fs.unlinkSync(oldFile); } catch {}
      }
    }
    const deleted = db.deleteProduct(req.params.id, true);
    db.logAudit(req.user.id, 'PRODUCT_DELETE', 'Menu', `Permanently deleted product ${deleted.name} (ID: ${deleted.id})`);
    return res.json({ success: true, permanently_deleted: true, message: 'Product deleted permanently', product: deleted });
  }

  const archived = db.deleteProduct(req.params.id, false);
  db.logAudit(req.user.id, 'PRODUCT_ARCHIVE', 'Menu', `Archived product ${archived.name} (ID: ${archived.id})`);
  return res.json({ success: true, message: 'Product archived successfully', product: archived });
});

// POST /api/products/:id/sizes
router.post('/products/:id/sizes', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { size_name, selling_price, cost_price } = req.body;
  if (!size_name) return res.status(400).json({ success: false, error: 'size_name is required' });
  if (selling_price !== undefined && selling_price !== '' && selling_price !== null && (!Number.isFinite(Number(selling_price)) || Number(selling_price) < 0)) {
    return res.status(400).json({ success: false, error: 'selling_price must be a non-negative number' });
  }
  if (cost_price !== undefined && cost_price !== '' && cost_price !== null && (!Number.isFinite(Number(cost_price)) || Number(cost_price) < 0)) {
    return res.status(400).json({ success: false, error: 'cost_price must be a non-negative number' });
  }
  const size = db.upsertSize(req.params.id, { size_name, selling_price, cost_price }, req.user.id);
  if (!size) return res.status(404).json({ success: false, error: 'Product not found' });
  db.logAudit(req.user.id, 'SIZE_PRICE_UPSERT', 'Menu', `Updated size ${size.size_name} = Rs. ${size.selling_price ?? 'UNSET'} on product #${req.params.id}`);
  return res.status(201).json({ success: true, message: 'Product size saved', size });
});

// PUT /api/products/:id/sizes/:sizeId
router.put('/products/:id/sizes/:sizeId', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { selling_price, cost_price } = req.body || {};
  if (selling_price !== undefined && selling_price !== '' && selling_price !== null && (!Number.isFinite(Number(selling_price)) || Number(selling_price) < 0)) {
    return res.status(400).json({ success: false, error: 'selling_price must be a non-negative number' });
  }
  if (cost_price !== undefined && cost_price !== '' && cost_price !== null && (!Number.isFinite(Number(cost_price)) || Number(cost_price) < 0)) {
    return res.status(400).json({ success: false, error: 'cost_price must be a non-negative number' });
  }
  const updated = db.updateSizePrice(req.params.id, req.params.sizeId, req.body, req.user.id, req.body.reason || 'Admin size edit');
  if (!updated) return res.status(404).json({ success: false, error: 'Product size not found' });
  db.logAudit(req.user.id, 'SIZE_PRICE_UPDATE', 'Menu', `Updated size #${updated.id} (${updated.size_name}) on product #${req.params.id} to Rs. ${updated.selling_price ?? 'UNSET'}`);
  return res.json({ success: true, message: 'Size updated successfully', size: updated });
});

// DELETE /api/products/:id/sizes/:sizeId
router.delete('/products/:id/sizes/:sizeId', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const ok = db.deleteSize(req.params.id, req.params.sizeId);
  if (!ok) return res.status(404).json({ success: false, error: 'Product size not found' });
  db.logAudit(req.user.id, 'SIZE_DELETE', 'Menu', `Removed size #${req.params.sizeId} from product #${req.params.id}`);
  return res.json({ success: true, message: 'Size removed' });
});

// POST /api/products/:id/image (Upload / replace optimized product image)
router.post('/products/:id/image', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const prod = db.getProductById(req.params.id);
  if (!prod) return res.status(404).json({ success: false, error: 'Product not found' });

  const { data_base64, original_name, width, height } = req.body;
  if (!data_base64) {
    return res.status(400).json({ success: false, error: 'Image data_base64 is required' });
  }

  try {
    // Delete old custom uploaded file if present (keep extracted starter file intact on disk unless overwritten)
    if (prod.image_url && prod.image_url.startsWith('/uploads/products/prod_')) {
      const oldFile = path.join(UPLOAD_PROD_DIR, path.basename(prod.image_url));
      if (fs.existsSync(oldFile)) {
        fs.unlinkSync(oldFile);
      }
    }

    const saved = saveUploadedBase64(data_base64, `prod_${prod.id}`, UPLOAD_PROD_DIR, '/uploads/products');
    prod.image_url = saved.public_url;
    prod.image_removed_by_admin = false;
    prod.updated_at = new Date().toISOString();

    if (!Array.isArray(db.data.product_images)) db.data.product_images = [];
    const nextImgId = db.data.product_images.length ? Math.max(...db.data.product_images.map((i) => i.id)) + 1 : 1;
    db.data.product_images.unshift({
      id: nextImgId,
      product_id: prod.id,
      file_path: saved.public_url,
      original_name: original_name || saved.filename,
      mime_type: saved.mime_type,
      width: Number(width) || null,
      height: Number(height) || null,
      size_bytes: saved.size_bytes,
      uploaded_by: req.user.id,
      uploaded_at: new Date().toISOString(),
    });
    db.save();

    db.logAudit(req.user.id, 'PRODUCT_IMAGE_UPLOAD', 'Menu', `Uploaded image for ${prod.name} (${saved.size_bytes} bytes)`);
    return res.json({ success: true, message: 'Product image uploaded', image_url: prod.image_url });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// DELETE /api/products/:id/image
router.delete('/products/:id/image', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const prod = db.getProductById(req.params.id);
  if (!prod) return res.status(404).json({ success: false, error: 'Product not found' });

  if (prod.image_url && prod.image_url.startsWith('/uploads/products/prod_')) {
    const oldFile = path.join(UPLOAD_PROD_DIR, path.basename(prod.image_url));
    if (fs.existsSync(oldFile)) {
      fs.unlinkSync(oldFile);
    }
  }
  prod.image_url = null;
  prod.image_removed_by_admin = true;
  prod.updated_at = new Date().toISOString();
  db.save();
  db.logAudit(req.user.id, 'PRODUCT_IMAGE_REMOVE', 'Menu', `Removed image for ${prod.name}`);
  return res.json({ success: true, message: 'Product image removed' });
});

export default router;
