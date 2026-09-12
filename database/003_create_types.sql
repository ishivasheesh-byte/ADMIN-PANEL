-- =============================================================
-- 003_create_types.sql
-- Torkk Admin Panel — Custom Types
-- =============================================================
-- All status/category fields use VARCHAR in both raw SQL and
-- Prisma String types. No custom ENUMs are needed because:
--   1. Prisma's String fields cannot reference PG ENUMs without
--      a manual mapping layer.
--   2. VARCHAR allows backward-compatible status additions
--      without ALTER TYPE migrations.
-- =============================================================

-- This file is intentionally minimal. No custom ENUM or DOMAIN
-- types are required for the current codebase.

-- Utility: helper function to generate cuid-like TEXT IDs
-- used in SQL seeds where Prisma's @default(cuid()) is absent.
CREATE OR REPLACE FUNCTION gen_cuid()
RETURNS TEXT AS $$
DECLARE
  ts    TEXT;
  rand  TEXT;
BEGIN
  -- Simple collision-resistant ID: 'c' + unix_ms_base36 + random_hex
  ts   := lpad(to_hex(extract(epoch FROM clock_timestamp())::bigint), 10, '0');
  rand := lpad(to_hex(abs(('x' || md5(random()::text))::bit(64)::bigint)), 16, '0');
  RETURN 'c' || ts || rand;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
  RAISE NOTICE '003_create_types.sql: utility functions installed.';
END $$;
