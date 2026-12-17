// ============================================================================
// GARAGEM ADVANCED INVENTORY, RECIPES, COSTING, PURCHASING & ANALYTICS ENGINE
// Keeps db.data ledger as single source of truth with idempotency protection.
// ============================================================================
import { MATERIAL_CATEGORIES, formatMaterialCode } from '../database/inventoryMigration.js';
import { toLocalDateStr } from '../utils/syncBus.js';
import {
  computeBaseUnitCost,
  convertQuantity,
  formatStockDualDisplay,
  getCompatibleUnitsForMaterial,
  getDefaultRecipeUnitAndFactor,
  normalizeUnitKey,
  roundCost,
  roundStockQty,
} from './unitConversion.js';

export const ADJUSTMENT_TYPES = {
  purchase_received: { label: 'Purchase Received (+)', sign: 1, category: 'purchase' },
  manual_increase: { label: 'Manual Stock Increase (+)', sign: 1, category: 'adjustment' },
  manual_decrease: { label: 'Manual Stock Decrease (-)', sign: -1, category: 'adjustment' },
  wastage: { label: 'Wastage (-)', sign: -1, category: 'wastage' },
  damaged: { label: 'Damaged Material (-)', sign: -1, category: 'wastage' },
  expired: { label: 'Expired Material (-)', sign: -1, category: 'wastage' },
  staff_consumption: { label: 'Staff Consumption (-)', sign: -1, category: 'wastage' },
  physical_correction: { label: 'Physical Stock Correction', sign: 0, category: 'adjustment' },
  supplier_return: { label: 'Supplier Return (-)', sign: -1, category: 'return' },
  transfer: { label: 'Location Transfer (-)', sign: -1, category: 'transfer' },
  // Backward-compatible legacy types
  purchase: { label: 'Purchase Received (+)', sign: 1, category: 'purchase' },
  adjustment: { label: 'Stock Adjustment', sign: 0, category: 'adjustment' },
  return: { label: 'Order Cancelled Return (+)', sign: 1, category: 'return' },
  order_deduction: { label: 'POS Order Consumption (-)', sign: -1, category: 'deduction' },
  opening_stock: { label: 'Opening Stock (+)', sign: 1, category: 'adjustment' },
};

const WASTAGE_MOVEMENT_TYPES = new Set(['wastage', 'damaged', 'expired', 'staff_consumption']);
const inFlightIdempotencyKeys = new Set();

function round2(val) {
  return Number((Number(val) || 0).toFixed(2));
}

function getActorName(db, userId) {
  if (!userId) return 'System';
  const u = (db.data.users || []).find((x) => Number(x.id) === Number(userId));
  return u ? u.full_name || u.username : `User #${userId}`;
}

export function getDaysToExpiry(expiryDateStr) {
  if (!expiryDateStr) return null;
  const parsed = new Date(`${String(expiryDateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const todayStr = toLocalDateStr();
  const today = new Date(`${todayStr}T00:00:00`);
  return Math.round((parsed.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export function materialHasHistory(db, ingredientId) {
  const iid = Number(ingredientId);
  if ((db.data.stock_movements || []).some((m) => Number(m.ingredient_id) === iid)) return true;
  if ((db.data.recipes || []).some((r) => (r.items || []).some((it) => Number(it.ingredient_id) === iid))) return true;
  if ((db.data.purchases || []).some((p) => (p.items || []).some((it) => Number(it.ingredient_id) === iid))) return true;
  if ((db.data.products || []).some((p) => Number(p.linked_ingredient_id) === iid)) return true;
  return false;
}

export function enrichMaterial(db, ing) {
  const stock = Number(ing.current_stock || 0);
  const minLvl = Number(ing.min_stock_level || 0);
  const costPerUnit = Number(ing.cost_per_unit || 0);
  const display = formatStockDualDisplay(ing);
  const isArchived = ing.status === 'archived' || ing.is_active === false;
  const daysToExp = getDaysToExpiry(ing.expiry_date);
  const isExpired = !isArchived && daysToExp !== null && daysToExp < 0;
  const isExpiringSoon = !isArchived && daysToExp !== null && daysToExp >= 0 && daysToExp <= 7;
  const isOut = !isArchived && stock <= 0;
  const isLow = !isArchived && stock > 0 && stock <= minLvl;

  let alertStatus = 'available';
  if (isArchived) alertStatus = 'archived';
  else if (isExpired) alertStatus = 'expired';
  else if (isOut) alertStatus = 'out_of_stock';
  else if (isLow) alertStatus = 'low_stock';
  else if (isExpiringSoon) alertStatus = 'expiring_soon';

  const reorderSuggestedQty =
    isOut || isLow
      ? roundStockQty(Math.max(Number(ing.reorder_quantity) || 0, Math.max(1, minLvl * 2 - stock)))
      : 0;

  return {
    ...ing,
    material_code: ing.material_code || formatMaterialCode(ing.id),
    stock_display: display,
    stock_in_base_unit: display.base_qty,
    base_unit: display.base_unit,
    cost_per_base_unit:
      ing.cost_per_base_unit !== undefined
        ? Number(ing.cost_per_base_unit)
        : computeBaseUnitCost(costPerUnit, ing.purchase_unit || ing.unit, ing.recipe_unit || ing.unit, ing.conversion_factor || 1),
    stock_value: round2(Math.max(0, stock) * costPerUnit),
    is_archived: isArchived,
    is_out_of_stock: isOut,
    is_low_stock: isLow,
    days_to_expiry: daysToExp,
    is_expired: isExpired,
    is_expiring_soon: isExpiringSoon,
    alert_status: alertStatus,
    reorder_suggested_qty: reorderSuggestedQty,
    compatible_units: getCompatibleUnitsForMaterial(ing),
    has_history: materialHasHistory(db, ing.id),
  };
}

export function createRawMaterial(db, payload = {}, userId = null) {
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('Material name is required.');

  const barcode = String(payload.barcode || '').trim();
  const duplicate = (db.data.ingredients || []).find(
    (i) =>
      String(i.name || '').trim().toLowerCase() === name.toLowerCase() ||
      (barcode && String(i.barcode || '').trim().toLowerCase() === barcode.toLowerCase())
  );
  if (duplicate) {
    throw new Error(
      `Duplicate material: "${duplicate.name}" (${duplicate.material_code || formatMaterialCode(duplicate.id)}) already exists (${duplicate.status || 'active'}). Reuse or restore it instead of duplicating.`
    );
  }

  const purUnit = normalizeUnitKey(payload.purchase_unit || payload.unit) || 'kg';
  const def = getDefaultRecipeUnitAndFactor(purUnit);
  const recUnit = normalizeUnitKey(payload.recipe_unit || def.recipe_unit) || purUnit;
  const convFactor =
    purUnit === recUnit
      ? 1
      : Number(payload.conversion_factor) > 0
        ? Number(payload.conversion_factor)
        : def.conversion_factor;

  if (purUnit !== recUnit && (!Number.isFinite(convFactor) || convFactor <= 0)) {
    throw new Error('Conversion factor must be greater than 0 when Purchase Unit differs from Recipe Unit.');
  }

  const purchasePrice = Math.max(
    0,
    Number(payload.purchase_price !== undefined ? payload.purchase_price : payload.cost_per_unit) || 0
  );
  const costPerUnit =
    payload.cost_per_unit !== undefined && payload.cost_per_unit !== ''
      ? Math.max(0, Number(payload.cost_per_unit) || 0)
      : purchasePrice;
  const costPerBaseUnit = computeBaseUnitCost(costPerUnit, purUnit, recUnit, convFactor);

  const supplier = payload.supplier_id
    ? (db.data.suppliers || []).find((s) => Number(s.id) === Number(payload.supplier_id))
    : null;

  const openingStock = Math.max(0, Number(payload.current_stock) || 0);
  const minStock = Math.max(0, Number(payload.min_stock_level !== undefined ? payload.min_stock_level : 5) || 0);
  const nextId = db.data.ingredients.length
    ? Math.max(...db.data.ingredients.map((i) => Number(i.id) || 0)) + 1
    : 1;
  const now = new Date().toISOString();

  const ing = {
    id: nextId,
    material_code: formatMaterialCode(nextId),
    name,
    name_ur: String(payload.name_ur || name).trim(),
    category: MATERIAL_CATEGORIES.includes(payload.category) ? payload.category : (payload.category || 'Other Items'),
    subcategory: String(payload.subcategory || '').trim(),
    supplier_id: supplier ? supplier.id : null,
    supplier_name: supplier ? supplier.name : String(payload.supplier_name || '').trim(),
    unit: purUnit,
    purchase_unit: purUnit,
    recipe_unit: recUnit,
    conversion_factor: roundStockQty(convFactor),
    purchase_price: roundCost(purchasePrice),
    cost_per_unit: roundCost(costPerUnit),
    cost_per_base_unit: costPerBaseUnit,
    current_stock: roundStockQty(openingStock),
    min_stock_level: roundStockQty(minStock),
    reorder_quantity: Math.max(0, Number(payload.reorder_quantity) || Math.max(1, minStock * 2)),
    storage_location: String(payload.storage_location || '').trim(),
    expiry_date: payload.expiry_date ? String(payload.expiry_date).slice(0, 10) : null,
    barcode,
    image_url: payload.image_url || null,
    notes: String(payload.notes || '').trim(),
    status: payload.status === 'archived' ? 'archived' : 'active',
    is_active: payload.status !== 'archived',
    created_at: now,
    updated_at: now,
  };

  db.data.ingredients.push(ing);

  if (openingStock > 0) {
    recordMovementInternal(db, ing, {
      quantityChange: openingStock,
      inputQuantity: openingStock,
      inputUnit: purUnit,
      movementType: 'opening_stock',
      reason: 'Initial opening stock balance',
      referenceType: 'material_create',
      referenceId: ing.id,
      noStockChange: true,
      overridePreviousStock: 0,
      overrideNewStock: roundStockQty(openingStock),
      userId,
    });
  }

  db.save();
  return enrichMaterial(db, ing);
}

export function updateRawMaterial(db, ingredientId, payload = {}, userId = null) {
  const ing = db.getIngredientById(ingredientId);
  if (!ing) throw new Error(`Material #${ingredientId} not found.`);

  const nextName = payload.name !== undefined ? String(payload.name || '').trim() : ing.name;
  if (!nextName) throw new Error('Material name cannot be empty.');
  const nextBarcode = payload.barcode !== undefined ? String(payload.barcode || '').trim() : (ing.barcode || '');

  const conflict = (db.data.ingredients || []).find(
    (other) =>
      Number(other.id) !== Number(ing.id) &&
      (String(other.name || '').trim().toLowerCase() === nextName.toLowerCase() ||
        (nextBarcode && String(other.barcode || '').trim().toLowerCase() === nextBarcode.toLowerCase()))
  );
  if (conflict) {
    throw new Error(`Another material "${conflict.name}" already uses that name or barcode.`);
  }

  const purUnit = normalizeUnitKey(payload.purchase_unit || payload.unit || ing.purchase_unit || ing.unit) || ing.unit;
  const def = getDefaultRecipeUnitAndFactor(purUnit);
  const recUnit = normalizeUnitKey(payload.recipe_unit || ing.recipe_unit || def.recipe_unit) || purUnit;
  const convFactor =
    purUnit === recUnit
      ? 1
      : Number(payload.conversion_factor !== undefined ? payload.conversion_factor : ing.conversion_factor || def.conversion_factor);
  if (purUnit !== recUnit && (!Number.isFinite(convFactor) || convFactor <= 0)) {
    throw new Error('Conversion factor must be greater than 0 when Purchase Unit differs from Recipe Unit.');
  }

  const oldCost = Number(ing.cost_per_unit || 0);
  const nextPurPrice =
    payload.purchase_price !== undefined
      ? Math.max(0, Number(payload.purchase_price) || 0)
      : payload.cost_per_unit !== undefined
        ? Math.max(0, Number(payload.cost_per_unit) || 0)
        : Number(ing.purchase_price ?? oldCost);
  const nextCostPerUnit =
    payload.cost_per_unit !== undefined
      ? Math.max(0, Number(payload.cost_per_unit) || 0)
      : payload.purchase_price !== undefined
        ? nextPurPrice
        : oldCost;

  if (Math.abs(nextCostPerUnit - oldCost) > 0.0001) {
    recordMaterialCostChange(db, ing, oldCost, nextCostPerUnit, payload.cost_change_reason || 'Manual cost update', userId);
  }

  if (payload.supplier_id !== undefined) {
    const sup = payload.supplier_id
      ? (db.data.suppliers || []).find((s) => Number(s.id) === Number(payload.supplier_id))
      : null;
    ing.supplier_id = sup ? sup.id : null;
    ing.supplier_name = sup ? sup.name : String(payload.supplier_name || '').trim();
  }

  ing.name = nextName;
  if (payload.name_ur !== undefined) ing.name_ur = String(payload.name_ur || nextName).trim();
  if (payload.category !== undefined) ing.category = String(payload.category || 'Other Items').trim();
  if (payload.subcategory !== undefined) ing.subcategory = String(payload.subcategory || '').trim();
  ing.unit = purUnit;
  ing.purchase_unit = purUnit;
  ing.recipe_unit = recUnit;
  ing.conversion_factor = roundStockQty(convFactor);
  ing.purchase_price = roundCost(nextPurPrice);
  ing.cost_per_unit = roundCost(nextCostPerUnit);
  ing.cost_per_base_unit = computeBaseUnitCost(nextCostPerUnit, purUnit, recUnit, convFactor);
  if (payload.min_stock_level !== undefined) ing.min_stock_level = Math.max(0, Number(payload.min_stock_level) || 0);
  if (payload.reorder_quantity !== undefined) ing.reorder_quantity = Math.max(0, Number(payload.reorder_quantity) || 0);
  if (payload.storage_location !== undefined) ing.storage_location = String(payload.storage_location || '').trim();
  if (payload.expiry_date !== undefined) ing.expiry_date = payload.expiry_date ? String(payload.expiry_date).slice(0, 10) : null;
  ing.barcode = nextBarcode;
  if (payload.notes !== undefined) ing.notes = String(payload.notes || '').trim();
  if (payload.status !== undefined) {
    ing.status = payload.status === 'archived' ? 'archived' : 'active';
    ing.is_active = ing.status !== 'archived';
  }
  ing.updated_at = new Date().toISOString();

  db.save();
  return enrichMaterial(db, ing);
}

export function recordMaterialCostChange(db, ing, oldCost, newCost, reason = 'Cost update', userId = null) {
  if (!Array.isArray(db.data.material_cost_history)) db.data.material_cost_history = [];
  const nextId = db.data.material_cost_history.length
    ? Math.max(...db.data.material_cost_history.map((c) => Number(c.id) || 0)) + 1
    : 1;
  const entry = {
    id: nextId,
    ingredient_id: ing.id,
    material_code: ing.material_code || formatMaterialCode(ing.id),
    ingredient_name: ing.name,
    unit: ing.unit,
    old_cost: roundCost(oldCost),
    new_cost: roundCost(newCost),
    reason: String(reason || 'Cost update').trim(),
    changed_by: userId || null,
    changed_by_name: getActorName(db, userId),
    created_at: new Date().toISOString(),
  };
  db.data.material_cost_history.unshift(entry);
  return entry;
}

function recordMovementInternal(db, ing, opts = {}) {
  if (!Array.isArray(db.data.stock_movements)) db.data.stock_movements = [];
  const previousStock = opts.overridePreviousStock !== undefined ? Number(opts.overridePreviousStock) : Number(ing.current_stock || 0);
  const qtyChange = roundStockQty(opts.quantityChange || 0);
  const rawNext = Number((previousStock + qtyChange).toFixed(6));
  const negativeShortfall = rawNext < 0 ? roundStockQty(Math.abs(rawNext)) : 0;
  const newStock = opts.overrideNewStock !== undefined ? roundStockQty(opts.overrideNewStock) : Math.max(0, roundStockQty(rawNext));

  if (!opts.noStockChange) {
    ing.current_stock = newStock;
    ing.negative_stock_warning = rawNext < 0;
    ing.updated_at = new Date().toISOString();
  }

  const nextId = db.data.stock_movements.length
    ? Math.max(...db.data.stock_movements.map((m) => Number(m.id) || 0)) + 1
    : 1;
  const unitCost = roundCost(opts.unitCost !== undefined ? opts.unitCost : (ing.cost_per_unit || 0));
  const totalCost = round2(Math.abs(qtyChange) * unitCost);

  const movement = {
    id: nextId,
    movement_code: `MOV-${String(nextId).padStart(5, '0')}`,
    ingredient_id: ing.id,
    material_code: ing.material_code || formatMaterialCode(ing.id),
    ingredient_name: ing.name,
    movement_type: opts.movementType || 'adjustment',
    quantity: qtyChange,
    unit: ing.unit,
    input_quantity: opts.inputQuantity !== undefined ? roundStockQty(opts.inputQuantity) : qtyChange,
    input_unit: opts.inputUnit || ing.unit,
    previous_stock: previousStock,
    new_stock: opts.overrideNewStock !== undefined ? newStock : (opts.noStockChange ? previousStock : newStock),
    negative_shortfall: negativeShortfall,
    negative_stock_warning: rawNext < 0,
    unit_cost: unitCost,
    total_cost: totalCost,
    reason: String(opts.reason || opts.movementType || 'Stock adjustment').trim(),
    reference_type: opts.referenceType || null,
    reference_id: opts.referenceId !== undefined ? opts.referenceId : null,
    idempotency_key: opts.idempotencyKey || null,
    approval_status: opts.approvalStatus || 'approved',
    created_by: opts.userId || null,
    created_by_name: getActorName(db, opts.userId),
    created_at: new Date().toISOString(),
  };

  db.data.stock_movements.unshift(movement);
  return movement;
}

/**
 * Unified stock update & ledger writer. Preserves exact backward compatibility with
 * legacy callers `db.updateStock(id, delta, type, reason, refId, userId)` while
 * supporting unit conversion, physical stock corrections, and idempotency keys.
 */
export function applyStockAdjustment(db, opts = {}) {
  const ing = db.getIngredientById(opts.ingredient_id || opts.ingredientId);
  if (!ing) throw new Error(`Ingredient #${opts.ingredient_id || opts.ingredientId} not found.`);

  const idemKey = opts.idempotency_key || opts.idempotencyKey || null;
  if (idemKey) {
    if (inFlightIdempotencyKeys.has(idemKey)) {
      throw new Error(`Duplicate concurrent stock operation blocked (${idemKey}).`);
    }
    const existingMov = (db.data.stock_movements || []).find((m) => m.idempotency_key === idemKey);
    if (existingMov) {
      return { ingredient: enrichMaterial(db, ing), movement: existingMov, idempotent_replay: true };
    }
    inFlightIdempotencyKeys.add(idemKey);
  }

  try {
    const movType = String(opts.movement_type || opts.movementType || 'adjustment').trim();
    const meta = ADJUSTMENT_TYPES[movType] || { sign: 0 };
    const inputUnit = opts.input_unit || opts.unit || ing.unit;
    const rawQty = Number(opts.quantity);
    if (!Number.isFinite(rawQty)) throw new Error('Valid numeric quantity is required.');

    let convertedAbsOrSigned = rawQty;
    if (normalizeUnitKey(inputUnit) !== normalizeUnitKey(ing.unit)) {
      convertedAbsOrSigned = convertQuantity(rawQty, inputUnit, ing.unit, ing);
    }

    let finalDelta = convertedAbsOrSigned;
    if (movType === 'physical_correction' && opts.target_stock !== undefined && opts.target_stock !== null && opts.target_stock !== '') {
      const targetInInputUnit = Number(opts.target_stock);
      if (!Number.isFinite(targetInInputUnit) || targetInInputUnit < 0) {
        throw new Error('Target physical count must be >= 0.');
      }
      const targetInStockUnit = convertQuantity(targetInInputUnit, inputUnit, ing.unit, ing);
      finalDelta = roundStockQty(targetInStockUnit - Number(ing.current_stock || 0));
    } else if (meta.sign === 1) {
      finalDelta = Math.abs(convertedAbsOrSigned);
    } else if (meta.sign === -1) {
      finalDelta = -Math.abs(convertedAbsOrSigned);
    }

    const movement = recordMovementInternal(db, ing, {
      quantityChange: finalDelta,
      inputQuantity: opts.target_stock !== undefined ? finalDelta : rawQty,
      inputUnit: opts.target_stock !== undefined ? ing.unit : normalizeUnitKey(inputUnit),
      movementType: movType,
      reason: opts.reason || ADJUSTMENT_TYPES[movType]?.label || movType,
      referenceType: opts.reference_type || opts.referenceType || null,
      referenceId: opts.reference_id !== undefined ? opts.reference_id : opts.referenceId,
      idempotencyKey: idemKey,
      unitCost: opts.unit_cost !== undefined ? opts.unit_cost : ing.cost_per_unit,
      approvalStatus: opts.approval_status || 'approved',
      noStockChange: Boolean(opts.no_stock_change),
      userId: opts.user_id !== undefined ? opts.user_id : opts.userId,
    });

    if (!opts.skipSave) db.save();
    return { ingredient: enrichMaterial(db, ing), movement, idempotent_replay: false };
  } finally {
    if (idemKey) inFlightIdempotencyKeys.delete(idemKey);
  }
}

export function saveValidatedRecipe(db, productId, items = [], sizeName = null, options = {}) {
  const prod = db.getProductById(productId);
  if (!prod) throw new Error(`Product #${productId} not found.`);

  const normalizedSize = sizeName ? String(sizeName).trim() : null;
  const cleanItems = [];

  for (const row of items) {
    const ing = db.getIngredientById(row.ingredient_id);
    if (!ing) throw new Error(`Ingredient #${row.ingredient_id} not found.`);
    const qty = Number(row.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Invalid recipe quantity for "${ing.name}". Must be > 0.`);
    }
    const chosenUnit = normalizeUnitKey(row.unit || ing.unit);
    // Validate unit conversion strictly right when saving!
    convertQuantity(qty, chosenUnit, ing.unit, ing);
    cleanItems.push({
      ingredient_id: ing.id,
      quantity: roundStockQty(qty),
      unit: chosenUnit,
      is_packaging: Boolean(row.is_packaging || ing.category === 'Packaging Materials'),
      notes: String(row.notes || '').trim(),
    });
  }

  let rec = (db.data.recipes || []).find(
    (r) =>
      Number(r.product_id) === Number(productId) &&
      ((r.size_name || '').toLowerCase() === (normalizedSize || '').toLowerCase())
  );

  const now = new Date().toISOString();
  if (rec) {
    rec.items = cleanItems;
    rec.version = (Number(rec.version) || 1) + 1;
    rec.notes = options.notes !== undefined ? String(options.notes).trim() : (rec.notes || '');
    rec.updated_at = now;
    rec.updated_by = options.userId || null;
  } else {
    const nextId = db.data.recipes.length ? Math.max(...db.data.recipes.map((r) => Number(r.id) || 0)) + 1 : 1;
    rec = {
      id: nextId,
      product_id: Number(productId),
      size_name: normalizedSize,
      version: 1,
      items: cleanItems,
      notes: String(options.notes || '').trim(),
      created_at: now,
      updated_at: now,
      updated_by: options.userId || null,
    };
    db.data.recipes.push(rec);
  }

  // Record immutable version history entry
  if (!Array.isArray(db.data.recipe_versions)) db.data.recipe_versions = [];
  const nextVerId = db.data.recipe_versions.length
    ? Math.max(...db.data.recipe_versions.map((v) => Number(v.id) || 0)) + 1
    : 1;
  const costSnap = calculateRecipeCostAnalytics(db, prod, normalizedSize);
  db.data.recipe_versions.unshift({
    id: nextVerId,
    recipe_id: rec.id,
    product_id: rec.product_id,
    size_name: rec.size_name,
    version: rec.version,
    items: cleanItems.map((x) => ({ ...x })),
    notes: rec.notes || '',
    total_cost_snapshot: costSnap.total_recipe_cost,
    saved_by: options.userId || null,
    saved_by_name: getActorName(db, options.userId),
    created_at: now,
  });

  db.save();
  return { recipe: rec, analytics: costSnap };
}

export function calculateRecipeItemsCost(db, recipeItems = [], multiplier = 1) {
  let ingredientCost = 0;
  let packagingCost = 0;
  const missingCosts = [];
  const breakdown = [];

  for (const row of recipeItems) {
    const ing = db.getIngredientById(row.ingredient_id);
    if (!ing) continue;
    let qtyInStockUnit = Number(row.quantity || 0) * multiplier;
    try {
      qtyInStockUnit = convertQuantity(Number(row.quantity || 0) * multiplier, row.unit || ing.unit, ing.unit, ing);
    } catch {
      qtyInStockUnit = Number(row.quantity || 0) * multiplier;
    }
    const unitCost = Number(ing.cost_per_unit || 0);
    const lineCost = round2(qtyInStockUnit * unitCost);
    const isPkg = Boolean(row.is_packaging || ing.category === 'Packaging Materials');

    if (unitCost <= 0) {
      missingCosts.push({ ingredient_id: ing.id, name: ing.name });
    }
    if (isPkg) packagingCost = round2(packagingCost + lineCost);
    else ingredientCost = round2(ingredientCost + lineCost);

    breakdown.push({
      ingredient_id: ing.id,
      material_code: ing.material_code || formatMaterialCode(ing.id),
      ingredient_name: ing.name,
      quantity: roundStockQty(Number(row.quantity || 0) * multiplier),
      unit: normalizeUnitKey(row.unit || ing.unit),
      stock_unit_qty: roundStockQty(qtyInStockUnit),
      stock_unit: ing.unit,
      unit_cost: unitCost,
      line_cost: lineCost,
      is_packaging: isPkg,
    });
  }

  return { ingredientCost, packagingCost, missingCosts, breakdown };
}

export function calculateRecipeCostAnalytics(db, product, sizeName = null) {
  if (!product) {
    return {
      product_id: null,
      size_name: sizeName,
      selling_price: 0,
      ingredient_cost: 0,
      packaging_cost: 0,
      total_recipe_cost: 0,
      estimated_gross_profit: 0,
      estimated_gross_margin_pct: 0,
      food_cost_pct: 0,
      is_configured: false,
      is_estimate: true,
      missing_costs: [],
      breakdown: [],
    };
  }

  const sizeObj = sizeName && Array.isArray(product.sizes)
    ? product.sizes.find((s) => String(s.size_name).toLowerCase() === String(sizeName).toLowerCase())
    : Array.isArray(db.data.product_sizes) && sizeName
      ? db.data.product_sizes.find((s) => Number(s.product_id) === Number(product.id) && String(s.size_name).toLowerCase() === String(sizeName).toLowerCase())
      : null;

  const sellingPrice = sizeObj && sizeObj.selling_price !== undefined
    ? Number(sizeObj.selling_price || 0)
    : Number(product.selling_price || 0);

  let ingredientCost = 0;
  let packagingCost = 0;
  const missingCosts = [];
  const breakdown = [];
  let isConfigured = false;
  let activeRecipe = null;

  if (product.is_deal) {
    const components = (db.data.deal_components || []).filter((dc) => Number(dc.deal_product_id) === Number(product.id));
    for (const comp of components) {
      if (!comp.linked_product_id) continue;
      const compRec = db.getRecipeForProduct(comp.linked_product_id, comp.size_name || null);
      if (compRec && Array.isArray(compRec.items) && compRec.items.length > 0) {
        isConfigured = true;
        const cCost = calculateRecipeItemsCost(db, compRec.items, Number(comp.quantity || 1));
        ingredientCost = round2(ingredientCost + cCost.ingredientCost);
        packagingCost = round2(packagingCost + cCost.packagingCost);
        missingCosts.push(...cCost.missingCosts);
        breakdown.push(...cCost.breakdown);
      } else {
        const compProd = db.getProductById(comp.linked_product_id);
        if (compProd && compProd.track_stock && compProd.linked_ingredient_id) {
          isConfigured = true;
          const bCost = calculateRecipeItemsCost(db, [{ ingredient_id: compProd.linked_ingredient_id, quantity: Number(comp.quantity || 1), unit: 'bottle', is_packaging: false }], 1);
          ingredientCost = round2(ingredientCost + bCost.ingredientCost);
          missingCosts.push(...bCost.missingCosts);
          breakdown.push(...bCost.breakdown);
        }
      }
    }
    const directDealRec = db.getRecipeForProduct(product.id, sizeName);
    if (directDealRec && Array.isArray(directDealRec.items) && directDealRec.items.length > 0) {
      activeRecipe = directDealRec;
      isConfigured = true;
      const dCost = calculateRecipeItemsCost(db, directDealRec.items, 1);
      ingredientCost = round2(ingredientCost + dCost.ingredientCost);
      packagingCost = round2(packagingCost + dCost.packagingCost);
      missingCosts.push(...dCost.missingCosts);
      breakdown.push(...dCost.breakdown);
    }
  } else if (product.track_stock && product.linked_ingredient_id) {
    isConfigured = true;
    const dCost = calculateRecipeItemsCost(db, [{ ingredient_id: product.linked_ingredient_id, quantity: 1, unit: 'bottle', is_packaging: false }], 1);
    ingredientCost = round2(dCost.ingredientCost);
    missingCosts.push(...dCost.missingCosts);
    breakdown.push(...dCost.breakdown);
  } else {
    activeRecipe = db.getRecipeForProduct(product.id, sizeName);
    if (activeRecipe && Array.isArray(activeRecipe.items) && activeRecipe.items.length > 0) {
      isConfigured = true;
      const rCost = calculateRecipeItemsCost(db, activeRecipe.items, 1);
      ingredientCost = round2(rCost.ingredientCost);
      packagingCost = round2(rCost.packagingCost);
      missingCosts.push(...rCost.missingCosts);
      breakdown.push(...rCost.breakdown);
    }
  }

  const totalCost = round2(ingredientCost + packagingCost);
  const grossProfit = sellingPrice > 0 ? round2(sellingPrice - totalCost) : null;
  const grossMarginPct = sellingPrice > 0 ? Number(((grossProfit / sellingPrice) * 100).toFixed(1)) : null;
  const foodCostPct = sellingPrice > 0 ? Number(((totalCost / sellingPrice) * 100).toFixed(1)) : null;

  return {
    product_id: product.id,
    product_name: product.name,
    size_name: sizeName || (sizeObj ? sizeObj.size_name : product.size || 'Regular'),
    version: activeRecipe ? activeRecipe.version || 1 : null,
    selling_price: round2(sellingPrice),
    ingredient_cost: ingredientCost,
    packaging_cost: packagingCost,
    total_recipe_cost: totalCost,
    estimated_gross_profit: grossProfit,
    estimated_gross_margin_pct: grossMarginPct,
    food_cost_pct: foodCostPct,
    is_configured: isConfigured,
    is_estimate: true,
    missing_costs: Array.from(new Map(missingCosts.map((m) => [m.ingredient_id, m])).values()),
    breakdown,
  };
}

/**
 * Automatic atomic order stock deduction with unit conversion, modifiers
 * (added toppings & removed ingredients), deal components, bottled SKUs, and
 * strict idempotency protection against duplicate / offline replay events.
 */
export function deductOrderInventory(db, order, userId = null, options = {}) {
  const orderId = Number(order.id);
  const eventKey = options.idempotencyKey || order.idempotency_key || `order_deduct:${orderId}`;
  const alreadyForOrder = (db.data.stock_movements || []).some(
    (m) =>
      m.movement_type === 'order_deduction' &&
      (m.idempotency_key === eventKey || (m.idempotency_key && String(m.idempotency_key).startsWith(`${eventKey}:`)) || Number(m.reference_id) === orderId)
  );
  if (alreadyForOrder) {
    return { already_deducted: true, deductions: [] };
  }

  const deductions = [];
  let seq = 0;

  const deductRecipeItems = (recipeItems, qtyMultiplier, label) => {
    for (const ri of recipeItems) {
      const ing = db.getIngredientById(ri.ingredient_id);
      if (!ing) continue;
      let stockQtyNeeded = Number(ri.quantity || 0) * qtyMultiplier;
      try {
        stockQtyNeeded = convertQuantity(Number(ri.quantity || 0) * qtyMultiplier, ri.unit || ing.unit, ing.unit, ing);
      } catch (err) {
        console.error(`Unit conversion notice for "${ing.name}":`, err.message);
        continue;
      }
      if (stockQtyNeeded <= 0) continue;
      seq += 1;
      const res = applyStockAdjustment(db, {
        ingredient_id: ing.id,
        quantity: stockQtyNeeded,
        input_unit: ing.unit,
        movement_type: 'order_deduction',
        reason: `Order #${order.invoice_number || orderId} - ${qtyMultiplier}x ${label}`,
        reference_type: 'order',
        reference_id: orderId,
        idempotency_key: `${eventKey}:${seq}`,
        user_id: userId,
        skipSave: true,
      });
      res.movement.input_quantity = roundStockQty(-Number(ri.quantity || 0) * qtyMultiplier);
      res.movement.input_unit = normalizeUnitKey(ri.unit || ing.unit);
      deductions.push(res);
    }
  };

  const deductSingle = (productId, sizeName, multiplier, label, itemModifiers = null) => {
    const prod = db.getProductById(productId);
    const recipe = db.getRecipeForProduct(productId, sizeName);
    const removedIds = new Set(
      Array.isArray(itemModifiers?.removed_ingredients)
        ? itemModifiers.removed_ingredients.map((x) => Number(typeof x === 'object' ? x.ingredient_id : x))
        : []
    );

    if (recipe && Array.isArray(recipe.items)) {
      const effectiveItems = recipe.items.filter((ri) => !removedIds.has(Number(ri.ingredient_id)));
      deductRecipeItems(effectiveItems, multiplier, `${label}${sizeName ? ' (' + sizeName + ')' : ''}`);
    }

    if (Array.isArray(itemModifiers?.added_toppings)) {
      const extras = itemModifiers.added_toppings
        .filter((t) => t && t.ingredient_id && Number(t.quantity) > 0)
        .map((t) => ({ ingredient_id: Number(t.ingredient_id), quantity: Number(t.quantity), unit: t.unit }));
      deductRecipeItems(extras, multiplier, `${label} [Extra Topping]`);
    }

    if (prod && prod.track_stock && prod.linked_ingredient_id) {
      seq += 1;
      try {
        const res = applyStockAdjustment(db, {
          ingredient_id: prod.linked_ingredient_id,
          quantity: Number(multiplier),
          input_unit: db.getIngredientById(prod.linked_ingredient_id)?.unit || 'bottle',
          movement_type: 'order_deduction',
          reason: `Order #${order.invoice_number || orderId} - ${multiplier}x ${prod.name}`,
          reference_type: 'order',
          reference_id: orderId,
          idempotency_key: `${eventKey}:${seq}`,
          user_id: userId,
          skipSave: true,
        });
        deductions.push(res);
      } catch (e) {
        console.error(`Bottle stock deduction notice for product #${prod.id}:`, e.message);
      }
    }
  };

  for (const item of order.items || []) {
    const prod = db.getProductById(item.product_id);
    if (prod && prod.is_deal) {
      const components = (db.data.deal_components || []).filter((dc) => Number(dc.deal_product_id) === Number(prod.id));
      for (const comp of components) {
        if (comp.linked_product_id) {
          const linkedProd = db.getProductById(comp.linked_product_id);
          deductSingle(
            comp.linked_product_id,
            comp.size_name || null,
            Number(comp.quantity || 1) * Number(item.quantity),
            `${item.product_name} -> ${linkedProd ? linkedProd.name : comp.component_name}`,
            item.modifiers || null
          );
        }
      }
      const dealRec = db.getRecipeForProduct(item.product_id, item.size);
      if (dealRec && Array.isArray(dealRec.items)) {
        deductSingle(item.product_id, item.size, item.quantity, item.product_name, item.modifiers || null);
      }
    } else {
      deductSingle(item.product_id, item.size || null, item.quantity, item.product_name, item.modifiers || null);
    }
  }

  return { already_deducted: false, deductions };
}

/**
 * Handles stock restoration OR wastage accounting when an order is cancelled.
 * Checks kitchen preparation progress so consumed/cooked food becomes wastage rather than
 * falsely restoring physical stock, and never reverses the same deduction twice.
 */
export function reverseOrWasteCancelledOrderStock(db, order, userId = null, options = {}) {
  const orderId = Number(order.id);
  const deductions = (db.data.stock_movements || []).filter(
    (m) => m.movement_type === 'order_deduction' && Number(m.reference_id) === orderId && Number(m.quantity) < 0
  );
  if (deductions.length === 0) {
    return { action: 'none', count: 0, records: [] };
  }

  // Idempotency guard: never reverse or waste the same cancelled order twice
  const alreadyProcessed = (db.data.stock_movements || []).some(
    (m) =>
      (m.movement_type === 'return' || m.movement_type === 'wastage') &&
      Number(m.reference_id) === orderId &&
      String(m.idempotency_key || '').startsWith(`order_cancel:${orderId}:`)
  );
  if (alreadyProcessed) {
    return { action: 'already_reversed', count: 0, records: [] };
  }

  if (options.restoreStock === false && options.wasteConsumed !== true) {
    return { action: 'skipped', count: 0, records: [] };
  }

  const kt = (db.data.kitchen_orders || []).find((k) => Number(k.order_id) === orderId);
  const ktStatus = String((kt && (kt.previous_status || kt.status)) || '').toLowerCase();
  const prepStarted =
    options.prepStarted !== undefined
      ? Boolean(options.prepStarted)
      : Boolean(kt && ['preparing', 'ready', 'completed'].includes(ktStatus));
  const useWastage = Boolean(options.wasteConsumed === true || (prepStarted && options.restoreStock !== true));

  const records = [];
  for (const mov of deductions) {
    const qtyAbs = Math.abs(Number(mov.quantity || 0));
    if (qtyAbs <= 0) continue;
    const ing = db.getIngredientById(mov.ingredient_id);
    if (!ing) continue;

    if (useWastage) {
      // Food already prepared/consumed -> record wastage audit without falsely adding back to physical pantry
      const wasteEntry = recordMovementInternal(db, ing, {
        quantityChange: -qtyAbs,
        inputQuantity: -qtyAbs,
        inputUnit: ing.unit,
        movementType: 'wastage',
        reason: `Prepared Order Cancelled (${order.invoice_number}) - Already consumed`,
        referenceType: 'order_cancel_wastage',
        referenceId: orderId,
        idempotencyKey: `order_cancel:${orderId}:${mov.id}`,
        noStockChange: true,
        unitCost: mov.unit_cost || ing.cost_per_unit,
        userId,
      });
      records.push(wasteEntry);
    } else {
      const restRes = applyStockAdjustment(db, {
        ingredient_id: ing.id,
        quantity: qtyAbs,
        input_unit: ing.unit,
        movement_type: 'return',
        reason: `Order Cancelled (${order.invoice_number}) - Stock restored`,
        reference_type: 'order_cancel_return',
        reference_id: orderId,
        idempotency_key: `order_cancel:${orderId}:${mov.id}`,
        user_id: userId,
        skipSave: true,
      });
      records.push(restRes.movement);
    }
  }

  return { action: useWastage ? 'wastage' : 'restored', count: records.length, records };
}

/**
 * Weighted-average purchase cost update + idempotent Goods Receipt (GRN).
 */
export function receivePurchaseItemsIntoStock(db, purchase, itemsToReceive = [], opts = {}) {
  const userId = opts.userId || purchase.created_by || null;
  const grnKey = opts.idempotencyKey || `grn:${purchase.id}:${(db.data.purchase_receipts || []).length + 1}`;
  if (!Array.isArray(db.data.purchase_receipts)) db.data.purchase_receipts = [];
  const dupGrn = db.data.purchase_receipts.find((g) => g.idempotency_key === grnKey);
  if (dupGrn) {
    return { idempotent_replay: true, receipt: dupGrn };
  }

  const extraOverhead = Math.max(0, Number(purchase.transport_cost || 0) + Number(purchase.tax_amount || 0) - Number(purchase.discount || 0));
  const rawTotalQtyCost = itemsToReceive.reduce(
    (s, it) => s + Math.max(0, Number(it.quantity || 0)) * Math.max(0, Number(it.unit_cost || 0)),
    0
  );

  const receivedLines = [];
  for (let idx = 0; idx < itemsToReceive.length; idx++) {
    const it = itemsToReceive[idx];
    const ing = db.getIngredientById(it.ingredient_id);
    const recQtyRaw = Number(it.quantity || 0);
    if (!ing || recQtyRaw <= 0) continue;

    const inputUnit = normalizeUnitKey(it.unit || ing.unit);
    const recStockQty = convertQuantity(recQtyRaw, inputUnit, ing.unit, ing);
    const lineRawUnitCost = Number(it.unit_cost !== undefined ? it.unit_cost : ing.cost_per_unit || 0);
    const lineShare = rawTotalQtyCost > 0 ? (recQtyRaw * lineRawUnitCost) / rawTotalQtyCost : 0;
    const allocatedOverhead = opts.allocateOverhead ? extraOverhead * lineShare : 0;
    const effectiveTotalLineCost = recQtyRaw * lineRawUnitCost + allocatedOverhead;
    const landedCostPerStockUnit = recStockQty > 0 ? roundCost(effectiveTotalLineCost / recStockQty) : roundCost(ing.cost_per_unit || 0);

    // Weighted-average inventory cost formula
    const oldStock = Math.max(0, Number(ing.current_stock || 0));
    const oldCost = Number(ing.cost_per_unit || 0);
    let newWeightedCost = oldCost;
    if (landedCostPerStockUnit > 0) {
      newWeightedCost =
        oldStock > 0 && oldCost > 0
          ? roundCost(((oldStock * oldCost) + (recStockQty * landedCostPerStockUnit)) / (oldStock + recStockQty))
          : landedCostPerStockUnit;
      if (Math.abs(newWeightedCost - oldCost) > 0.0001) {
        recordMaterialCostChange(db, ing, oldCost, newWeightedCost, `Purchase Receipt #${purchase.invoice_number}`, userId);
        ing.cost_per_unit = newWeightedCost;
        ing.purchase_price = landedCostPerStockUnit;
        ing.cost_per_base_unit = computeBaseUnitCost(newWeightedCost, ing.purchase_unit || ing.unit, ing.recipe_unit || ing.unit, ing.conversion_factor || 1);
      }
    }

    const movRes = applyStockAdjustment(db, {
      ingredient_id: ing.id,
      quantity: recQtyRaw,
      input_unit: inputUnit,
      movement_type: 'purchase',
      reason: `Purchase Invoice #${purchase.invoice_number}`,
      reference_type: 'purchase',
      reference_id: purchase.id,
      idempotency_key: `${grnKey}:line_${idx}_${ing.id}`,
      unit_cost: landedCostPerStockUnit,
      user_id: userId,
      skipSave: true,
    });

    receivedLines.push({
      ingredient_id: ing.id,
      ingredient_name: ing.name,
      quantity_received: recQtyRaw,
      unit: inputUnit,
      stock_qty_added: recStockQty,
      stock_unit: ing.unit,
      unit_cost: landedCostPerStockUnit,
      movement_id: movRes.movement.id,
    });
  }

  const nextGrnId = db.data.purchase_receipts.length
    ? Math.max(...db.data.purchase_receipts.map((g) => Number(g.id) || 0)) + 1
    : 1;
  const receipt = {
    id: nextGrnId,
    purchase_id: purchase.id,
    invoice_number: purchase.invoice_number,
    grn_number: `GRN-${new Date().getFullYear()}-${String(nextGrnId).padStart(4, '0')}`,
    idempotency_key: grnKey,
    items: receivedLines,
    received_by: userId,
    received_by_name: getActorName(db, userId),
    received_at: new Date().toISOString(),
  };
  db.data.purchase_receipts.unshift(receipt);
  return { idempotent_replay: false, receipt };
}

export function buildInventoryDashboardAndAlerts(db) {
  const today = toLocalDateStr();
  const enrichedMaterials = (db.data.ingredients || []).map((i) => enrichMaterial(db, i));
  const activeMaterials = enrichedMaterials.filter((m) => !m.is_archived);
  const availableStockValue = round2(activeMaterials.reduce((s, m) => s + m.stock_value, 0));
  const lowStockList = activeMaterials.filter((m) => m.is_low_stock);
  const outOfStockList = activeMaterials.filter((m) => m.is_out_of_stock);
  const expiringList = activeMaterials.filter((m) => m.is_expiring_soon || m.is_expired);
  const negativeRiskList = activeMaterials.filter((m) => m.negative_stock_warning);

  // Recipe coverage across active products + sizes
  const activeProducts = db.getEnrichedProducts({ includeInactive: false }).filter((p) => !p.is_deal && !p.track_stock);
  const productTargets = [];
  for (const p of activeProducts) {
    if (Array.isArray(p.sizes) && p.sizes.length > 0) {
      for (const sz of p.sizes) {
        const analytics = calculateRecipeCostAnalytics(db, p, sz.size_name);
        productTargets.push({ ...analytics, category_name: p.category_name, menu_source: p.menu_source });
      }
    } else {
      const analytics = calculateRecipeCostAnalytics(db, p, null);
      productTargets.push({ ...analytics, category_name: p.category_name, menu_source: p.menu_source });
    }
  }
  const configuredTargets = productTargets.filter((t) => t.is_configured);
  const unconfiguredTargets = productTargets.filter((t) => !t.is_configured);

  const movements = db.data.stock_movements || [];
  const todayMovs = movements.filter((m) => toLocalDateStr(m.created_at) === today);
  const todayConsumptionMovs = todayMovs.filter((m) => m.movement_type === 'order_deduction');
  const todayConsumptionCost = round2(todayConsumptionMovs.reduce((s, m) => s + Number(m.total_cost || 0), 0));
  const todayWastageMovs = todayMovs.filter((m) => WASTAGE_MOVEMENT_TYPES.has(m.movement_type));
  const todayWastageCost = round2(todayWastageMovs.reduce((s, m) => s + Number(m.total_cost || 0), 0));

  // Abnormal consumption alert: today's consumption for an ingredient > 2.5x recent 7-day daily avg & >= 3 events
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const abnormalWarnings = [];
  for (const m of activeMaterials) {
    const todayQty = todayConsumptionMovs
      .filter((mv) => Number(mv.ingredient_id) === Number(m.id))
      .reduce((s, mv) => s + Math.abs(Number(mv.quantity || 0)), 0);
    if (todayQty <= 0) continue;
    const pastMovs = movements.filter(
      (mv) =>
        Number(mv.ingredient_id) === Number(m.id) &&
        mv.movement_type === 'order_deduction' &&
        toLocalDateStr(mv.created_at) < today &&
        toLocalDateStr(mv.created_at) >= sevenDaysAgo
    );
    const pastQty = pastMovs.reduce((s, mv) => s + Math.abs(Number(mv.quantity || 0)), 0);
    const dailyAvg = pastQty / 7;
    if (dailyAvg > 0 && todayQty > dailyAvg * 2.5) {
      abnormalWarnings.push({
        ingredient_id: m.id,
        name: m.name,
        unit: m.unit,
        today_qty: roundStockQty(todayQty),
        avg_daily_qty: roundStockQty(dailyAvg),
      });
    }
  }

  return {
    kpis: {
      total_raw_materials: activeMaterials.length,
      archived_materials: enrichedMaterials.length - activeMaterials.length,
      available_stock_value: availableStockValue,
      low_stock_count: lowStockList.length,
      out_of_stock_count: outOfStockList.length,
      total_configured_recipes: configuredTargets.length,
      unconfigured_recipes_count: unconfiguredTargets.length,
      today_consumption_cost: todayConsumptionCost,
      today_consumption_count: todayConsumptionMovs.length,
      today_wastage_cost: todayWastageCost,
      today_wastage_count: todayWastageMovs.length,
    },
    alerts: {
      low_stock: lowStockList,
      out_of_stock: outOfStockList,
      expiring_soon: expiringList,
      unconfigured_recipes: unconfiguredTargets,
      negative_stock_risk: negativeRiskList,
      abnormal_consumption: abnormalWarnings,
      reorder_suggestions: [...outOfStockList, ...lowStockList].filter((m) => m.reorder_suggested_qty > 0),
    },
  };
}

export function generateInventoryReport(db, { type = 'daily_consumption', dateFrom = '', dateTo = '' } = {}) {
  const today = toLocalDateStr();
  const from = dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom) ? dateFrom : today;
  const to = dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo) ? dateTo : today;
  const inRange = (ts) => {
    const d = toLocalDateStr(ts);
    return (!from || d >= from) && (!to || d <= to);
  };

  const movements = (db.data.stock_movements || []).filter((m) => inRange(m.created_at));
  const ingMap = new Map((db.data.ingredients || []).map((i) => [Number(i.id), i]));

  if (['daily_consumption', 'weekly_consumption', 'monthly_consumption'].includes(type)) {
    const agg = new Map();
    for (const m of movements.filter((x) => x.movement_type === 'order_deduction')) {
      const key = `${toLocalDateStr(m.created_at)}::${m.ingredient_id}`;
      const row = agg.get(key) || {
        date: toLocalDateStr(m.created_at),
        ingredient_id: m.ingredient_id,
        ingredient_name: m.ingredient_name,
        unit: m.unit || ingMap.get(Number(m.ingredient_id))?.unit || '',
        total_consumed_qty: 0,
        total_cost: 0,
        orders_count: 0,
      };
      row.total_consumed_qty = roundStockQty(row.total_consumed_qty + Math.abs(Number(m.quantity || 0)));
      row.total_cost = round2(row.total_cost + Number(m.total_cost || 0));
      row.orders_count += 1;
      agg.set(key, row);
    }
    return { type, from, to, rows: Array.from(agg.values()) };
  }

  if (type === 'ingredient_usage_by_product') {
    const agg = new Map();
    const orders = (db.data.orders || []).filter((o) => o.order_status !== 'cancelled' && inRange(o.created_at));
    for (const o of orders) {
      for (const it of o.items || []) {
        const key = `${it.product_id}::${it.size || 'Regular'}`;
        const prod = db.getProductById(it.product_id);
        const analytics = prod ? calculateRecipeCostAnalytics(db, prod, it.size || null) : null;
        const row = agg.get(key) || {
          product_name: it.product_name,
          size_name: it.size || 'Regular',
          units_sold: 0,
          est_ingredient_cost: 0,
          est_total_recipe_cost: 0,
          sales_revenue: 0,
        };
        row.units_sold += Number(it.quantity || 0);
        row.sales_revenue = round2(row.sales_revenue + Number(it.subtotal || 0));
        if (analytics && analytics.is_configured) {
          row.est_ingredient_cost = round2(row.est_ingredient_cost + analytics.ingredient_cost * Number(it.quantity || 0));
          row.est_total_recipe_cost = round2(row.est_total_recipe_cost + analytics.total_recipe_cost * Number(it.quantity || 0));
        }
        agg.set(key, row);
      }
    }
    return { type, from, to, rows: Array.from(agg.values()) };
  }

  if (type === 'product_recipe_cost') {
    const prods = db.getEnrichedProducts({ includeInactive: false });
    const rows = [];
    for (const p of prods) {
      if (Array.isArray(p.sizes) && p.sizes.length > 0) {
        for (const sz of p.sizes) rows.push(calculateRecipeCostAnalytics(db, p, sz.size_name));
      } else {
        rows.push(calculateRecipeCostAnalytics(db, p, null));
      }
    }
    return { type, from, to, rows };
  }

  if (type === 'low_stock') {
    const rows = (db.data.ingredients || [])
      .map((i) => enrichMaterial(db, i))
      .filter((m) => !m.is_archived && (m.is_low_stock || m.is_out_of_stock || m.is_expiring_soon || m.is_expired));
    return { type, from, to, rows };
  }

  if (type === 'purchases') {
    const rows = (db.data.purchases || []).filter((p) => inRange(p.purchase_date || p.created_at));
    return { type, from, to, rows };
  }

  if (type === 'wastage') {
    const rows = movements.filter((m) => WASTAGE_MOVEMENT_TYPES.has(m.movement_type));
    return { type, from, to, rows };
  }

  if (type === 'material_cost_changes') {
    const rows = (db.data.material_cost_history || []).filter((c) => inRange(c.created_at));
    return { type, from, to, rows };
  }

  if (type === 'adjustment_history') {
    const rows = movements;
    return { type, from, to, rows };
  }

  // stock_reconciliation
  const allMovs = db.data.stock_movements || [];
  const rows = (db.data.ingredients || []).map((ing) => {
    const mList = allMovs.filter((m) => Number(m.ingredient_id) === Number(ing.id) && inRange(m.created_at));
    const added = roundStockQty(mList.filter((m) => Number(m.quantity) > 0).reduce((s, m) => s + Number(m.quantity), 0));
    const deducted = roundStockQty(mList.filter((m) => Number(m.quantity) < 0 && m.reference_type !== 'order_cancel_wastage').reduce((s, m) => s + Math.abs(Number(m.quantity)), 0));
    return {
      ingredient_id: ing.id,
      material_code: ing.material_code || formatMaterialCode(ing.id),
      ingredient_name: ing.name,
      unit: ing.unit,
      period_added: added,
      period_deducted: deducted,
      current_stock: ing.current_stock,
      stock_value: round2(Number(ing.current_stock || 0) * Number(ing.cost_per_unit || 0)),
    };
  });
  return { type: 'stock_reconciliation', from, to, rows };
}
