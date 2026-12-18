import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import db from '../database/dbStore.js';
import { MATERIAL_CATEGORIES } from '../database/inventoryMigration.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { saveUploadedBase64 } from './productRoutes.js';
import { UPLOAD_PROD_DIR } from '../config/paths.js';
import { SUPPORTED_UNITS } from '../inventory/unitConversion.js';
import {
  ADJUSTMENT_TYPES,
  applyStockAdjustment,
  buildInventoryDashboardAndAlerts,
  calculateRecipeCostAnalytics,
  createRawMaterial,
  enrichMaterial,
  generateInventoryReport,
  saveValidatedRecipe,
  updateRawMaterial,
} from '../inventory/inventoryService.js';

const router = express.Router();

function toCsvCell(val) {
  const s = String(val === undefined || val === null ? '' : val);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// GET /api/inventory/meta (Units, categories, adjustment types)
router.get('/meta', requireAuth, (req, res) => {
  return res.json({
    success: true,
    categories: MATERIAL_CATEGORIES,
    units: SUPPORTED_UNITS,
    adjustment_types: Object.entries(ADJUSTMENT_TYPES).map(([key, cfg]) => ({ key, ...cfg })),
  });
});

// GET /api/inventory/dashboard (All 8 real KPIs + Smart Alerts)
router.get('/dashboard', requireAuth, (req, res) => {
  const summary = buildInventoryDashboardAndAlerts(db);
  return res.json({ success: true, ...summary });
});

// GET /api/inventory/ingredients (Supports search, category, filter, sort, pagination while staying compatible)
router.get('/ingredients', requireAuth, (req, res) => {
  const { search = '', category = 'all', filter = 'all', sort = 'id', dir = 'asc', page = '', limit = '' } = req.query || {};
  let list = db.getIngredients().map((ing) => enrichMaterial(db, ing));

  const lowStock = list.filter((i) => !i.is_archived && (i.is_low_stock || i.is_out_of_stock));
  if (filter === 'available') list = list.filter((i) => !i.is_archived && !i.is_out_of_stock && !i.is_low_stock);
  else if (filter === 'low_stock') list = list.filter((i) => i.is_low_stock);
  else if (filter === 'out_of_stock') list = list.filter((i) => i.is_out_of_stock);
  else if (filter === 'expiring_soon') list = list.filter((i) => i.is_expiring_soon || i.is_expired);
  else if (filter === 'archived') list = list.filter((i) => i.is_archived);
  else if (filter === 'active') list = list.filter((i) => !i.is_archived);

  if (category && category !== 'all') {
    list = list.filter((i) => String(i.category || '') === String(category));
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    list = list.filter(
      (i) =>
        String(i.name || '').toLowerCase().includes(q) ||
        String(i.name_ur || '').toLowerCase().includes(q) ||
        String(i.material_code || '').toLowerCase().includes(q) ||
        String(i.barcode || '').toLowerCase().includes(q) ||
        String(i.supplier_name || '').toLowerCase().includes(q)
    );
  }

  const mul = dir === 'desc' ? -1 : 1;
  list.sort((a, b) => {
    if (sort === 'name') return mul * String(a.name || '').localeCompare(String(b.name || ''));
    if (sort === 'stock') return mul * (Number(a.current_stock || 0) - Number(b.current_stock || 0));
    if (sort === 'value') return mul * (Number(a.stock_value || 0) - Number(b.stock_value || 0));
    if (sort === 'cost') return mul * (Number(a.cost_per_unit || 0) - Number(b.cost_per_unit || 0));
    return mul * (Number(a.id || 0) - Number(b.id || 0));
  });

  const totalCount = list.length;
  if (page && limit) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.max(1, Math.min(200, parseInt(limit, 10) || 25));
    list = list.slice((p - 1) * l, p * l);
  }

  return res.json({
    success: true,
    count: totalCount,
    lowStockCount: lowStock.length,
    ingredients: list,
    lowStock,
  });
});

// POST /api/inventory/ingredients (Add new raw material with full conversion & duplicate protection)
router.post('/ingredients', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  try {
    const ing = createRawMaterial(db, req.body || {}, req.user.id);
    db.logAudit(req.user.id, 'INGREDIENT_CREATE', 'Inventory', `Added ${ing.material_code} ${ing.name} (${ing.purchase_unit} -> ${ing.recipe_unit})`);
    return res.status(201).json({ success: true, ingredient: ing });
  } catch (err) {
    const status = /duplicate/i.test(err.message) ? 409 : 400;
    return res.status(status).json({ success: false, error: err.message });
  }
});

// PUT /api/inventory/ingredients/:id (Edit raw material metadata, units, costs, supplier, expiry)
router.put('/ingredients/:id', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  try {
    const updated = updateRawMaterial(db, req.params.id, req.body || {}, req.user.id);
    db.logAudit(req.user.id, 'INGREDIENT_UPDATE', 'Inventory', `Updated material ${updated.material_code} ${updated.name}`);
    return res.json({ success: true, message: 'Material updated successfully', ingredient: updated });
  } catch (err) {
    const status = /not found/i.test(err.message) ? 404 : /already uses/i.test(err.message) ? 409 : 400;
    return res.status(status).json({ success: false, error: err.message });
  }
});

// GET /api/inventory/ingredients/:id/history (Details, stock ledger & cost change history)
router.get('/ingredients/:id/history', requireAuth, (req, res) => {
  const ing = db.getIngredientById(req.params.id);
  if (!ing) return res.status(404).json({ success: false, error: 'Material not found' });
  const iid = Number(ing.id);
  const movements = (db.data.stock_movements || []).filter((m) => Number(m.ingredient_id) === iid);
  const costHistory = (db.data.material_cost_history || []).filter((c) => Number(c.ingredient_id) === iid);
  const usedInRecipes = (db.data.recipes || [])
    .filter((r) => (r.items || []).some((it) => Number(it.ingredient_id) === iid))
    .map((r) => {
      const prod = db.getProductById(r.product_id);
      const item = (r.items || []).find((it) => Number(it.ingredient_id) === iid);
      return {
        recipe_id: r.id,
        product_id: r.product_id,
        product_name: prod?.name || `Product #${r.product_id}`,
        size_name: r.size_name || prod?.size || 'Regular',
        quantity: item?.quantity,
        unit: item?.unit || ing.unit,
      };
    });
  return res.json({
    success: true,
    material: enrichMaterial(db, ing),
    movements,
    cost_history: costHistory,
    used_in_recipes: usedInRecipes,
  });
});

// POST /api/inventory/ingredients/:id/archive & restore
router.post('/ingredients/:id/archive', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  try {
    const updated = updateRawMaterial(db, req.params.id, { status: 'archived' }, req.user.id);
    db.logAudit(req.user.id, 'INGREDIENT_ARCHIVE', 'Inventory', `Archived material ${updated.material_code} ${updated.name}`);
    return res.json({ success: true, message: 'Material archived safely', ingredient: updated });
  } catch (err) {
    return res.status(404).json({ success: false, error: err.message });
  }
});

router.post('/ingredients/:id/restore', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  try {
    const updated = updateRawMaterial(db, req.params.id, { status: 'active' }, req.user.id);
    db.logAudit(req.user.id, 'INGREDIENT_RESTORE', 'Inventory', `Restored material ${updated.material_code} ${updated.name}`);
    return res.json({ success: true, message: 'Material restored cleanly', ingredient: updated });
  } catch (err) {
    return res.status(404).json({ success: false, error: err.message });
  }
});

// DELETE /api/inventory/ingredients/:id (Refuses hard delete if historical records exist; use Archive instead)
router.delete('/ingredients/:id', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const ing = db.getIngredientById(req.params.id);
  if (!ing) return res.status(404).json({ success: false, error: 'Material not found' });
  const enriched = enrichMaterial(db, ing);
  if (enriched.has_history) {
    return res.status(400).json({
      success: false,
      error: `"${ing.name}" is used in recipes, purchases, or stock history and cannot be permanently deleted. Use Archive instead.`,
    });
  }
  db.data.ingredients = (db.data.ingredients || []).filter((i) => Number(i.id) !== Number(ing.id));
  db.save();
  db.logAudit(req.user.id, 'INGREDIENT_DELETE', 'Inventory', `Deleted unused material ${ing.name}`);
  return res.json({ success: true, message: 'Unused material deleted', ingredient: ing });
});

// POST /api/inventory/ingredients/:id/image (Optional Material Image upload)
router.post('/ingredients/:id/image', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  const ing = db.getIngredientById(req.params.id);
  if (!ing) return res.status(404).json({ success: false, error: 'Material not found' });
  const { data_base64 } = req.body || {};
  if (!data_base64) return res.status(400).json({ success: false, error: 'Image data_base64 is required' });
  try {
    if (ing.image_url && ing.image_url.startsWith('/uploads/products/mat_')) {
      const oldFile = path.join(UPLOAD_PROD_DIR, path.basename(ing.image_url));
      if (fs.existsSync(oldFile)) {
        try { fs.unlinkSync(oldFile); } catch {}
      }
    }
    const saved = saveUploadedBase64(data_base64, `mat_${ing.id}`, UPLOAD_PROD_DIR, '/uploads/products');
    ing.image_url = saved.public_url;
    ing.updated_at = new Date().toISOString();
    db.save();
    db.logAudit(req.user.id, 'INGREDIENT_IMAGE', 'Inventory', `Updated image for ${ing.name}`);
    return res.json({ success: true, image_url: ing.image_url, ingredient: enrichMaterial(db, ing) });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/inventory/movements (Filterable immutable movement ledger)
router.get('/movements', requireAuth, (req, res) => {
  const { material_id = '', movement_type = 'all', from = '', to = '', search = '', limit = '200' } = req.query || {};
  let list = [...(db.data.stock_movements || [])];
  if (material_id) list = list.filter((m) => Number(m.ingredient_id) === Number(material_id));
  if (movement_type && movement_type !== 'all') list = list.filter((m) => m.movement_type === movement_type);
  if (from) list = list.filter((m) => String(m.created_at || '').slice(0, 10) >= from);
  if (to) list = list.filter((m) => String(m.created_at || '').slice(0, 10) <= to);
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    list = list.filter(
      (m) =>
        String(m.ingredient_name || '').toLowerCase().includes(q) ||
        String(m.reason || '').toLowerCase().includes(q) ||
        String(m.movement_code || '').toLowerCase().includes(q)
    );
  }
  const lim = Math.max(10, Math.min(1000, parseInt(limit, 10) || 200));
  return res.json({ success: true, total: list.length, movements: list.slice(0, lim) });
});

// POST /api/inventory/adjust (Supports all 10 adjustment types, unit conversion & idempotency)
router.post('/adjust', requireAuth, requireRole(['admin', 'manager', 'inventory']), (req, res) => {
  const { ingredient_id, quantity, reason, movement_type, input_unit, unit, target_stock, idempotency_key, reference_id } = req.body || {};
  if (!ingredient_id || (quantity === undefined && target_stock === undefined)) {
    return res.status(400).json({ success: false, error: 'ingredient_id and quantity (or target_stock) are required' });
  }
  if (!['admin', 'manager'].includes(req.user.role) && movement_type === 'physical_correction') {
    return res.status(403).json({ success: false, error: 'Only Admin or Manager can post Physical Stock Corrections.' });
  }

  try {
    const result = applyStockAdjustment(db, {
      ingredient_id,
      quantity: quantity !== undefined ? Number(quantity) : 0,
      target_stock,
      input_unit: input_unit || unit,
      movement_type: movement_type || 'adjustment',
      reason: reason || 'Manual stock adjustment',
      reference_type: 'manual_adjustment',
      reference_id: reference_id || null,
      idempotency_key: idempotency_key || null,
      user_id: req.user.id,
    });

    if (!result.idempotent_replay) {
      db.logAudit(
        req.user.id,
        'STOCK_ADJUST',
        'Inventory',
        `${result.movement.movement_code}: ${result.ingredient.name} ${result.movement.quantity > 0 ? '+' : ''}${result.movement.quantity} ${result.ingredient.unit} (${result.movement.reason})`
      );
    }
    return res.json({ success: true, message: 'Stock updated successfully', ...result });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/inventory/recipes (All configured recipes)
router.get('/recipes', requireAuth, (req, res) => {
  return res.json({ success: true, recipes: db.data.recipes || [] });
});

// GET /api/inventory/recipes/catalog (Full POS Product & Size Recipe Matrix with Real Cost & Margin Analytics)
router.get('/recipes/catalog', requireAuth, (req, res) => {
  const prods = db.getEnrichedProducts({ includeInactive: false });
  const catalog = [];
  for (const p of prods) {
    if (Array.isArray(p.sizes) && p.sizes.length > 0) {
      for (const sz of p.sizes) {
        catalog.push({
          ...calculateRecipeCostAnalytics(db, p, sz.size_name),
          category_name: p.category_name,
          is_deal: Boolean(p.is_deal),
          track_stock: Boolean(p.track_stock),
        });
      }
    } else {
      catalog.push({
        ...calculateRecipeCostAnalytics(db, p, null),
        category_name: p.category_name,
        is_deal: Boolean(p.is_deal),
        track_stock: Boolean(p.track_stock),
      });
    }
  }
  return res.json({ success: true, count: catalog.length, catalog });
});

// GET /api/inventory/recipes/:productId/versions
router.get('/recipes/:productId/versions', requireAuth, (req, res) => {
  const pid = Number(req.params.productId);
  const sizeFilter = req.query.size ? String(req.query.size).toLowerCase() : null;
  let versions = (db.data.recipe_versions || []).filter((v) => Number(v.product_id) === pid);
  if (sizeFilter) {
    versions = versions.filter((v) => String(v.size_name || '').toLowerCase() === sizeFilter);
  }
  return res.json({ success: true, versions });
});

// POST /api/inventory/recipes/:productId/duplicate
router.post('/recipes/:productId/duplicate', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { from_size = null, to_product_id, to_size = null } = req.body || {};
  const sourceRec = db.getRecipeForProduct(req.params.productId, from_size || null);
  if (!sourceRec || !Array.isArray(sourceRec.items) || sourceRec.items.length === 0) {
    return res.status(404).json({ success: false, error: 'Source recipe not found or empty' });
  }
  try {
    const targetPid = Number(to_product_id || req.params.productId);
    const { recipe, analytics } = saveValidatedRecipe(db, targetPid, sourceRec.items, to_size || null, {
      notes: `Duplicated from product #${req.params.productId}${from_size ? ' [' + from_size + ']' : ''}`,
      userId: req.user.id,
    });
    db.logAudit(req.user.id, 'RECIPE_DUPLICATE', 'Inventory', `Duplicated recipe to product #${targetPid} [${to_size || 'Standard'}]`);
    return res.json({ success: true, message: 'Recipe duplicated successfully', recipe, analytics });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/inventory/recipes/:productId
router.get('/recipes/:productId', requireAuth, (req, res) => {
  const sizeName = req.query.size || null;
  const prod = db.getProductById(req.params.productId);
  const recipe = db.getRecipeForProduct(req.params.productId, sizeName);
  const analytics = prod ? calculateRecipeCostAnalytics(db, prod, sizeName) : null;
  return res.json({
    success: true,
    recipe: recipe || { product_id: Number(req.params.productId), size_name: sizeName, items: [], version: 0 },
    analytics,
  });
});

// POST /api/inventory/recipes/:productId
router.post('/recipes/:productId', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const { items, size_name, notes } = req.body || {};
  if (!items || !Array.isArray(items)) {
    return res.status(400).json({ success: false, error: 'Items array is required for recipe' });
  }
  try {
    const { recipe, analytics } = saveValidatedRecipe(db, req.params.productId, items, size_name || null, {
      notes,
      userId: req.user.id,
    });
    db.logAudit(req.user.id, 'RECIPE_SAVE', 'Inventory', `Saved v${recipe.version} recipe for product #${req.params.productId}${size_name ? ' [' + size_name + ']' : ''}`);
    return res.json({ success: true, message: 'Recipe saved successfully', recipe, analytics });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/inventory/reports (All 11 Inventory & Recipe Reports + CSV download)
router.get('/reports', requireAuth, requireRole(['admin', 'manager', 'inventory', 'accountant']), (req, res) => {
  const { type = 'daily_consumption', from = '', to = '', format = 'json' } = req.query || {};
  const report = generateInventoryReport(db, { type, dateFrom: from, dateTo: to });

  if (format === 'csv') {
    const rows = report.rows || [];
    if (rows.length === 0) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="inventory_${type}.csv"`);
      return res.send('No records found for this filter\n');
    }
    const headers = Object.keys(rows[0]).filter((k) => typeof rows[0][k] !== 'object');
    const csvLines = [headers.join(',')];
    for (const r of rows) {
      csvLines.push(headers.map((h) => toCsvCell(r[h])).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="inventory_${type}_${report.from}_to_${report.to}.csv"`);
    return res.send(csvLines.join('\n'));
  }

  return res.json({ success: true, report });
});

export default router;
