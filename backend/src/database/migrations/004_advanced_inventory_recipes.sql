-- ============================================================================
-- MIGRATION 004: ADVANCED RAW MATERIALS, UNIT CONVERSION, RECIPES & LEDGER
-- Reference PostgreSQL DDL schema aligned with dbStore JSON-relational store.
-- Safe additive ALTER TABLE & CREATE TABLE statements only (zero data loss).
-- ============================================================================

ALTER TABLE ingredients
  ADD COLUMN IF NOT EXISTS material_code VARCHAR(30),
  ADD COLUMN IF NOT EXISTS category VARCHAR(80) DEFAULT 'Other Items',
  ADD COLUMN IF NOT EXISTS subcategory VARCHAR(80),
  ADD COLUMN IF NOT EXISTS supplier_id INT REFERENCES suppliers(id),
  ADD COLUMN IF NOT EXISTS purchase_unit VARCHAR(30),
  ADD COLUMN IF NOT EXISTS recipe_unit VARCHAR(30),
  ADD COLUMN IF NOT EXISTS conversion_factor NUMERIC(14, 6) DEFAULT 1,
  ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(12, 4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_per_base_unit NUMERIC(12, 4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reorder_quantity NUMERIC(12, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS storage_location VARCHAR(120),
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS barcode VARCHAR(80),
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'active';

ALTER TABLE recipes
  ADD COLUMN IF NOT EXISTS size_name VARCHAR(50),
  ADD COLUMN IF NOT EXISTS version INT DEFAULT 1,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE recipe_items
  ADD COLUMN IF NOT EXISTS unit VARCHAR(30),
  ADD COLUMN IF NOT EXISTS is_packaging BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS recipe_versions (
  id SERIAL PRIMARY KEY,
  recipe_id INT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size_name VARCHAR(50),
  version INT NOT NULL DEFAULT 1,
  items_json JSONB NOT NULL,
  notes TEXT,
  saved_by INT REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE stock_movements
  ADD COLUMN IF NOT EXISTS movement_code VARCHAR(40),
  ADD COLUMN IF NOT EXISTS unit VARCHAR(30),
  ADD COLUMN IF NOT EXISTS input_quantity NUMERIC(14, 6),
  ADD COLUMN IF NOT EXISTS input_unit VARCHAR(30),
  ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(12, 4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_cost NUMERIC(12, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reference_type VARCHAR(40),
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120),
  ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'approved';

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_movements_idempotency
  ON stock_movements(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS material_cost_history (
  id SERIAL PRIMARY KEY,
  ingredient_id INT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  old_cost NUMERIC(12, 4) NOT NULL,
  new_cost NUMERIC(12, 4) NOT NULL,
  reason TEXT,
  changed_by INT REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchase_receipts (
  id SERIAL PRIMARY KEY,
  purchase_id INT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  grn_number VARCHAR(50) UNIQUE NOT NULL,
  idempotency_key VARCHAR(120) UNIQUE,
  items_json JSONB NOT NULL,
  received_by INT REFERENCES users(id),
  received_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
