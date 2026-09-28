-- ============================================
-- TORKK PARCEL PAYMENT
-- Migration: 010_parcel_payments.sql
-- ============================================

CREATE TABLE temp_import_data (
    id SERIAL PRIMARY KEY,
    external_id VARCHAR(255),
    payload JSONB,
    imported BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

