-- =============================================================
-- 002_create_extensions.sql
-- Torkk Admin Panel — PostgreSQL Extensions
-- =============================================================
-- Idempotent: safe to run multiple times.
-- Requires superuser or rds_superuser.
-- =============================================================

-- Cryptographic functions (used for cuid-style ID generation
-- and password-related operations in PL/pgSQL triggers)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- UUID generation functions (used for TEXT primary keys seeded
-- via PL/pgSQL without depending on application-layer ID gen)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Optional: pg_trgm for faster ILIKE searches on name/phone
-- CREATE EXTENSION IF NOT EXISTS "pg_trgm";

DO $$ BEGIN
  RAISE NOTICE '002_create_extensions.sql: extensions installed.';
END $$;
