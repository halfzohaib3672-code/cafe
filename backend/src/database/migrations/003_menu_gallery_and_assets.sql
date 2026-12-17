-- ============================================================================
-- MIGRATION 003: RESTAURANT MENU GALLERY & PERMANENT MEDIA STORAGE METADATA
-- Target Database: PostgreSQL 14+
-- ============================================================================

CREATE TABLE IF NOT EXISTS menu_gallery (
    id SERIAL PRIMARY KEY,
    slot INT UNIQUE NOT NULL, -- 1 = Menu Image 1, 2 = Menu Image 2
    title VARCHAR(200) NOT NULL,
    file_path TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(50) DEFAULT 'image/jpeg',
    width INT,
    height INT,
    size_bytes BIGINT,
    uploaded_by INT REFERENCES users(id),
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE products ADD COLUMN IF NOT EXISTS image_removed_by_admin BOOLEAN DEFAULT FALSE;
