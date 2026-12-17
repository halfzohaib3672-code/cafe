-- ============================================================================
-- MIGRATION 002: GARAGEM HAM BURGER MENU, MULTI-SIZE PRICING, DEALS, IMAGES & PRICE HISTORY
-- Target Database: PostgreSQL 14+
-- Safe & Idempotent: Preserves all existing orders, customers, staff, and inventory
-- ============================================================================

-- 1. Extend Categories with Menu Grouping & Unique Import Key
ALTER TABLE categories ADD COLUMN IF NOT EXISTS slug VARCHAR(100);
ALTER TABLE categories ADD COLUMN IF NOT EXISTS import_key VARCHAR(120) UNIQUE;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS menu_source VARCHAR(50) DEFAULT 'garagem_ham_burger';
ALTER TABLE categories ADD COLUMN IF NOT EXISTS garagem_sort_order INT DEFAULT 999;

-- 2. Extend Products for Multi-Size Master Catalog, Deals, Review Flags & Stock Tracking
ALTER TABLE products ADD COLUMN IF NOT EXISTS import_key VARCHAR(150) UNIQUE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS menu_source VARCHAR(50) DEFAULT 'garagem_ham_burger';
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_deal BOOLEAN DEFAULT FALSE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS price_status VARCHAR(20) DEFAULT 'confirmed'; -- confirmed, unset
ALTER TABLE products ADD COLUMN IF NOT EXISTS needs_review BOOLEAN DEFAULT FALSE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS review_notes TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS track_stock BOOLEAN DEFAULT FALSE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS linked_ingredient_id INT REFERENCES ingredients(id);
ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE products ALTER COLUMN selling_price DROP NOT NULL;

-- 3. Product Sizes Table (Small, Medium, Large, XL, 5 Pieces, 10 Pieces, etc.)
CREATE TABLE IF NOT EXISTS product_sizes (
    id SERIAL PRIMARY KEY,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size_name VARCHAR(50) NOT NULL,
    selling_price NUMERIC(10, 2),
    cost_price NUMERIC(10, 2) DEFAULT 0,
    price_status VARCHAR(20) DEFAULT 'confirmed',
    needs_review BOOLEAN DEFAULT FALSE,
    review_notes TEXT,
    barcode VARCHAR(50),
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(product_id, size_name)
);

CREATE INDEX IF NOT EXISTS idx_product_sizes_product ON product_sizes(product_id);

-- 4. Product Images Metadata Table
CREATE TABLE IF NOT EXISTS product_images (
    id SERIAL PRIMARY KEY,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    original_name VARCHAR(255),
    mime_type VARCHAR(50),
    width INT,
    height INT,
    size_bytes INT,
    is_primary BOOLEAN DEFAULT TRUE,
    uploaded_by INT REFERENCES users(id),
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Deal Components Table (Links a Deal product to included items & quantities)
CREATE TABLE IF NOT EXISTS deal_components (
    id SERIAL PRIMARY KEY,
    deal_product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    component_name VARCHAR(150) NOT NULL,
    linked_product_id INT REFERENCES products(id) ON DELETE SET NULL,
    size_name VARCHAR(50),
    quantity INT NOT NULL DEFAULT 1,
    notes TEXT,
    sort_order INT DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_deal_components_deal ON deal_components(deal_product_id);

-- 6. Extend Recipes to support size-specific recipes (e.g. Medium vs Large Pizza)
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS size_name VARCHAR(50);
ALTER TABLE recipes DROP CONSTRAINT IF EXISTS recipes_product_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_recipes_product_size ON recipes(product_id, COALESCE(size_name, ''));

-- 7. Price Change Audit History
CREATE TABLE IF NOT EXISTS price_history (
    id SERIAL PRIMARY KEY,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size_id INT REFERENCES product_sizes(id) ON DELETE SET NULL,
    size_name VARCHAR(50),
    old_price NUMERIC(10, 2),
    new_price NUMERIC(10, 2),
    reason TEXT,
    changed_by INT REFERENCES users(id),
    changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_price_history_product ON price_history(product_id);

-- 8. Order Items Size & Deal Component Snapshot Support (Preserves historical invoices)
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS size_id INT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS deal_components_json JSONB;
