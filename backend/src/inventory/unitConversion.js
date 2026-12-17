// ============================================================================
// MEASUREMENT UNITS & SAFE CONVERSION ENGINE (PHASE 2 & PHASE 3)
// Supports kg/g, L/ml, piece/dozen, bottle/packet/box & custom unit conversions.
// Never guesses unrelated unit dimensions without an explicit configured factor.
// ============================================================================

export const SUPPORTED_UNITS = [
  { key: 'kg', label: 'Kilogram (kg)', label_ur: 'کلوگرام', dimension: 'weight' },
  { key: 'g', label: 'Gram (g)', label_ur: 'گرام', dimension: 'weight' },
  { key: 'liter', label: 'Liter (L)', label_ur: 'لیٹر', dimension: 'volume' },
  { key: 'ml', label: 'Milliliter (ml)', label_ur: 'ملی لیٹر', dimension: 'volume' },
  { key: 'piece', label: 'Piece', label_ur: 'عدد / پیس', dimension: 'count' },
  { key: 'dozen', label: 'Dozen', label_ur: 'درجن', dimension: 'count' },
  { key: 'packet', label: 'Packet', label_ur: 'پیکٹ', dimension: 'container' },
  { key: 'bottle', label: 'Bottle', label_ur: 'بوتل', dimension: 'container' },
  { key: 'box', label: 'Box', label_ur: 'ڈبہ / بکس', dimension: 'container' },
  { key: 'custom', label: 'Custom Unit', label_ur: 'کسٹم یونٹ', dimension: 'custom' },
];

const UNIT_ALIASES = {
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  l: 'liter',
  ltr: 'liter',
  liter: 'liter',
  liters: 'liter',
  litre: 'liter',
  litres: 'liter',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  pc: 'piece',
  pcs: 'piece',
  piece: 'piece',
  pieces: 'piece',
  dz: 'dozen',
  doz: 'dozen',
  dozen: 'dozen',
  dozens: 'dozen',
  pkt: 'packet',
  pkts: 'packet',
  pack: 'packet',
  packet: 'packet',
  packets: 'packet',
  btl: 'bottle',
  bottle: 'bottle',
  bottles: 'bottle',
  box: 'box',
  boxes: 'box',
  custom: 'custom',
};

// Direct same-dimension base conversion factors relative to each dimension's smallest canonical base
const DIMENSION_BASE = {
  kg: { dim: 'weight', base: 'g', factor: 1000 },
  g: { dim: 'weight', base: 'g', factor: 1 },
  liter: { dim: 'volume', base: 'ml', factor: 1000 },
  ml: { dim: 'volume', base: 'ml', factor: 1 },
  dozen: { dim: 'count', base: 'piece', factor: 12 },
  piece: { dim: 'count', base: 'piece', factor: 1 },
};

export function normalizeUnitKey(unit) {
  const raw = String(unit || '').trim().toLowerCase();
  if (!raw) return '';
  return UNIT_ALIASES[raw] || raw;
}

export function roundStockQty(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(6));
}

export function roundCost(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(4));
}

export function getDefaultRecipeUnitAndFactor(purchaseUnit) {
  const norm = normalizeUnitKey(purchaseUnit) || 'piece';
  if (norm === 'kg') return { recipe_unit: 'g', conversion_factor: 1000, base_unit: 'g' };
  if (norm === 'liter') return { recipe_unit: 'ml', conversion_factor: 1000, base_unit: 'ml' };
  if (norm === 'dozen') return { recipe_unit: 'piece', conversion_factor: 12, base_unit: 'piece' };
  return { recipe_unit: norm, conversion_factor: 1, base_unit: norm };
}

function tryStandardDimensionConvert(qty, fromNorm, toNorm) {
  if (fromNorm === toNorm) return qty;
  const fInfo = DIMENSION_BASE[fromNorm];
  const tInfo = DIMENSION_BASE[toNorm];
  if (fInfo && tInfo && fInfo.dim === tInfo.dim) {
    return (qty * fInfo.factor) / tInfo.factor;
  }
  return null;
}

/**
 * Converts `qty` from `fromUnit` into `toUnit`, honoring material's explicit
 * `purchase_unit`, `recipe_unit`, and `conversion_factor` (e.g. 1 packet = 500 g).
 * Throws an explicit Error when conversion is missing or units are incompatible.
 */
export function convertQuantity(qty, fromUnit, toUnit, material = null) {
  const numQty = Number(qty);
  if (!Number.isFinite(numQty)) {
    throw new Error(`Invalid numeric quantity: ${qty}`);
  }

  const fromNorm = normalizeUnitKey(fromUnit || material?.unit);
  const toNorm = normalizeUnitKey(toUnit || material?.unit);

  if (!fromNorm || !toNorm) {
    throw new Error(`Missing unit for conversion (from="${fromUnit}", to="${toUnit}")`);
  }

  const directStd = tryStandardDimensionConvert(numQty, fromNorm, toNorm);
  if (directStd !== null) {
    return roundStockQty(directStd);
  }

  // Try material's custom/explicit conversion: 1 purchase_unit = conversion_factor recipe_unit
  if (material) {
    const purNorm = normalizeUnitKey(material.purchase_unit || material.unit);
    const recNorm = normalizeUnitKey(material.recipe_unit || purNorm);
    const conv = Number(material.conversion_factor);

    if (purNorm !== recNorm) {
      if (!Number.isFinite(conv) || conv <= 0) {
        throw new Error(
          `Invalid or missing unit conversion factor for "${material.name || 'Material'}" (${purNorm} -> ${recNorm}).`
        );
      }

      // from -> purchase_unit -> recipe_unit -> to
      // Case 1: from is compatible with purNorm AND to is compatible with recNorm
      const fromToPur = tryStandardDimensionConvert(numQty, fromNorm, purNorm);
      const recToTo = tryStandardDimensionConvert(1, recNorm, toNorm);
      if (fromToPur !== null && recToTo !== null) {
        return roundStockQty(fromToPur * conv * recToTo);
      }

      // Case 2: from is compatible with recNorm AND to is compatible with purNorm
      const fromToRec = tryStandardDimensionConvert(numQty, fromNorm, recNorm);
      const purToTo = tryStandardDimensionConvert(1, purNorm, toNorm);
      if (fromToRec !== null && purToTo !== null) {
        return roundStockQty((fromToRec / conv) * purToTo);
      }
    }
  }

  throw new Error(
    `Incompatible unit conversion for "${material?.name || 'Material'}": cannot convert "${fromNorm}" to "${toNorm}" without an explicit conversion factor.`
  );
}

/**
 * Returns the compatible unit choices available when editing a recipe row or adjusting stock.
 */
export function getCompatibleUnitsForMaterial(material = {}) {
  const set = new Set();
  const stockNorm = normalizeUnitKey(material.unit || material.purchase_unit || 'piece');
  const recNorm = normalizeUnitKey(material.recipe_unit || stockNorm);
  const purNorm = normalizeUnitKey(material.purchase_unit || stockNorm);

  for (const u of [stockNorm, purNorm, recNorm]) {
    if (!u) continue;
    set.add(u);
    const info = DIMENSION_BASE[u];
    if (info) {
      for (const [k, d] of Object.entries(DIMENSION_BASE)) {
        if (d.dim === info.dim) set.add(k);
      }
    }
  }
  return Array.from(set);
}

export function computeBaseUnitCost(costPerPurchaseUnit, purchaseUnit, recipeUnit, conversionFactor) {
  const purCost = Math.max(0, Number(costPerPurchaseUnit) || 0);
  const purNorm = normalizeUnitKey(purchaseUnit) || 'piece';
  const recNorm = normalizeUnitKey(recipeUnit) || purNorm;
  if (purNorm === recNorm) return roundCost(purCost);
  const factor = convertQuantity(1, purNorm, recNorm, {
    purchase_unit: purNorm,
    recipe_unit: recNorm,
    conversion_factor: conversionFactor,
  });
  return factor > 0 ? roundCost(purCost / factor) : roundCost(purCost);
}

export function formatStockDualDisplay(material = {}) {
  const stock = Number(material.current_stock || 0);
  const purUnit = normalizeUnitKey(material.unit || material.purchase_unit) || 'piece';
  const recUnit = normalizeUnitKey(material.recipe_unit) || purUnit;
  const factor = Number(material.conversion_factor) || 1;
  const primary = `${Number(stock.toFixed(3))} ${purUnit}`;
  if (purUnit !== recUnit && factor > 0) {
    try {
      const baseStock = convertQuantity(stock, purUnit, recUnit, {
        purchase_unit: purUnit,
        recipe_unit: recUnit,
        conversion_factor: factor,
      });
      return {
        primary,
        base_qty: roundStockQty(baseStock),
        base_unit: recUnit,
        dual: `${Number(baseStock.toFixed(2))} ${recUnit} (${Number(stock.toFixed(3))} ${purUnit})`,
      };
    } catch {
      return { primary, base_qty: stock, base_unit: purUnit, dual: primary };
    }
  }
  return { primary, base_qty: stock, base_unit: purUnit, dual: primary };
}
