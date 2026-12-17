// ============================================================================
// SAFE IDEMPOTENT MIGRATION: ADVANCED RAW MATERIALS, INVENTORY & RECIPES V1
// Preserves all existing materials, recipes, stock, orders, and purchases.
// Backfills structured units, categories, codes, and initial recipe versions.
// ============================================================================
import {
  computeBaseUnitCost,
  getDefaultRecipeUnitAndFactor,
  normalizeUnitKey,
} from '../inventory/unitConversion.js';

export const MATERIAL_CATEGORIES = [
  'Pizza Ingredients',
  'Burger Ingredients',
  'Shawarma Ingredients',
  'Flour & Bread',
  'Cheese & Dairy',
  'Chicken & Meat',
  'Sauces & Spices',
  'Vegetables',
  'Beverages',
  'Bottles & Cans',
  'Packaging Materials',
  'Cleaning Supplies',
  'Other Items',
];

function inferMaterialCategory(ing) {
  const n = `${ing.name || ''} ${ing.unit || ''}`.toLowerCase();
  if (/box|boxes|wrap paper|foil|cup|straw|tissue|bag|packet/.test(n)) return 'Packaging Materials';
  if (/bottle|can|water|cola|pepsi|sprite|fanta|dew|7up|sting|drink|soda/.test(n) || normalizeUnitKey(ing.unit) === 'bottle') {
    return 'Bottles & Cans';
  }
  if (/flour|dough|bun|pita|bread|roti/.test(n)) return 'Flour & Bread';
  if (/cheese|mozzarella|cheddar|milk|cream|butter/.test(n)) return 'Cheese & Dairy';
  if (/chicken|patty|beef|meat|tikka|fajita|nugget|wing|sausage|pepperoni/.test(n)) return 'Chicken & Meat';
  if (/sauce|mayo|mayonnaise|ketchup|spice|masala|oregano|chili|garlic/.test(n)) return 'Sauces & Spices';
  if (/onion|tomato|capsicum|olive|mushroom|veggie|vegetable|jalapeno|lettuce|potato|fries/.test(n)) return 'Vegetables';
  if (/coffee|tea|mango|shake|ice cream|milkshake|syrup/.test(n)) return 'Beverages';
  if (/detergent|soap|clean|bleach|sanitizer|mop/.test(n)) return 'Cleaning Supplies';
  if (/pizza/.test(n)) return 'Pizza Ingredients';
  if (/burger|zinger/.test(n)) return 'Burger Ingredients';
  if (/shawarma/.test(n)) return 'Shawarma Ingredients';
  return 'Other Items';
}

export function formatMaterialCode(id) {
  return `MAT-${String(Math.max(1, Number(id) || 1)).padStart(4, '0')}`;
}

export function runInventoryUpgradeMigration(dbStore) {
  const data = dbStore.data;
  let changed = false;

  if (!Array.isArray(data.ingredients)) { data.ingredients = []; changed = true; }
  if (!Array.isArray(data.recipes)) { data.recipes = []; changed = true; }
  if (!Array.isArray(data.recipe_versions)) { data.recipe_versions = []; changed = true; }
  if (!Array.isArray(data.stock_movements)) { data.stock_movements = []; changed = true; }
  if (!Array.isArray(data.material_cost_history)) { data.material_cost_history = []; changed = true; }
  if (!Array.isArray(data.purchase_receipts)) { data.purchase_receipts = []; changed = true; }
  if (!Array.isArray(data.migrations_applied)) { data.migrations_applied = []; changed = true; }

  // 1. Safely backfill new metadata fields onto every existing raw material
  for (const ing of data.ingredients) {
    const unitNorm = normalizeUnitKey(ing.unit || ing.purchase_unit) || 'piece';
    const defConv = getDefaultRecipeUnitAndFactor(unitNorm);

    if (!ing.material_code) { ing.material_code = formatMaterialCode(ing.id); changed = true; }
    if (!ing.category) { ing.category = inferMaterialCategory(ing); changed = true; }
    if (ing.subcategory === undefined) { ing.subcategory = ''; changed = true; }
    if (ing.supplier_id === undefined) { ing.supplier_id = null; changed = true; }
    if (ing.supplier_name === undefined) { ing.supplier_name = ''; changed = true; }
    if (!ing.unit) { ing.unit = unitNorm; changed = true; }
    if (!ing.purchase_unit) { ing.purchase_unit = ing.unit; changed = true; }
    if (!ing.recipe_unit) { ing.recipe_unit = defConv.recipe_unit; changed = true; }
    if (ing.conversion_factor === undefined || !(Number(ing.conversion_factor) > 0)) {
      ing.conversion_factor = defConv.conversion_factor;
      changed = true;
    }
    if (ing.purchase_price === undefined) {
      ing.purchase_price = Number(ing.cost_per_unit) || 0;
      changed = true;
    }
    const expectedBaseCost = computeBaseUnitCost(
      ing.cost_per_unit,
      ing.purchase_unit,
      ing.recipe_unit,
      ing.conversion_factor
    );
    if (ing.cost_per_base_unit === undefined) {
      ing.cost_per_base_unit = expectedBaseCost;
      changed = true;
    }
    if (ing.reorder_quantity === undefined) {
      ing.reorder_quantity = Math.max(1, Number(ing.min_stock_level || 5) * 2);
      changed = true;
    }
    if (ing.storage_location === undefined) { ing.storage_location = ''; changed = true; }
    if (ing.expiry_date === undefined) { ing.expiry_date = null; changed = true; }
    if (ing.barcode === undefined) { ing.barcode = ''; changed = true; }
    if (ing.image_url === undefined) { ing.image_url = null; changed = true; }
    if (ing.notes === undefined) { ing.notes = ''; changed = true; }
    if (!ing.status) { ing.status = ing.is_active === false ? 'archived' : 'active'; changed = true; }
    if (ing.is_active === undefined) { ing.is_active = ing.status !== 'archived'; changed = true; }
    if (!ing.created_at) { ing.created_at = ing.updated_at || new Date().toISOString(); changed = true; }
  }

  // 2. Normalize existing recipes & ensure each recipe has at least an initial version snapshot
  const ingMap = new Map(data.ingredients.map((i) => [Number(i.id), i]));
  for (const rec of data.recipes) {
    if (!rec.version) { rec.version = 1; changed = true; }
    if (rec.is_packaging === undefined) { rec.is_packaging = false; }
    if (!rec.updated_at) { rec.updated_at = rec.created_at || new Date().toISOString(); changed = true; }

    if (Array.isArray(rec.items)) {
      for (const item of rec.items) {
        const ing = ingMap.get(Number(item.ingredient_id));
        if (!item.unit && ing) {
          item.unit = normalizeUnitKey(ing.unit);
          changed = true;
        }
        if (item.is_packaging === undefined && ing) {
          item.is_packaging = ing.category === 'Packaging Materials';
          changed = true;
        }
      }
    }

    const hasVersion = data.recipe_versions.some((v) => Number(v.recipe_id) === Number(rec.id));
    if (!hasVersion) {
      const nextVId = data.recipe_versions.length
        ? Math.max(...data.recipe_versions.map((v) => Number(v.id) || 0)) + 1
        : 1;
      data.recipe_versions.push({
        id: nextVId,
        recipe_id: rec.id,
        product_id: rec.product_id,
        size_name: rec.size_name || null,
        version: rec.version || 1,
        items: (rec.items || []).map((x) => ({ ...x })),
        notes: rec.notes || 'Initial Baseline Recipe',
        saved_by: null,
        saved_by_name: 'System Migration',
        created_at: rec.updated_at || new Date().toISOString(),
      });
      changed = true;
    }
  }

  // 3. Backfill movement codes cleanly onto legacy stock movements
  for (const mov of data.stock_movements) {
    if (!mov.movement_code) {
      mov.movement_code = `MOV-${String(mov.id).padStart(5, '0')}`;
      changed = true;
    }
    if (!mov.unit && mov.ingredient_id) {
      const ing = ingMap.get(Number(mov.ingredient_id));
      if (ing) { mov.unit = ing.unit; changed = true; }
    }
  }

  const migKey = '004_advanced_inventory_recipes_v1';
  if (!data.migrations_applied.includes(migKey)) {
    data.migrations_applied.push(migKey);
    changed = true;
  }

  if (changed && typeof dbStore.save === 'function') {
    dbStore.save({ silentSync: true });
  }
}
