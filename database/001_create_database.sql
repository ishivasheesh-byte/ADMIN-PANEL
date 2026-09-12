-- =============================================================
-- 001_create_database.sql
-- Torkk Admin Panel — PostgreSQL Database Initialization
-- =============================================================
--
-- SAFETY: This file ONLY creates the database if it does not
--         already exist. It does NOT drop, truncate, or alter
--         any existing database or table.
--
-- IMPORTANT: This script must be run connected to a postgres
--            superuser (e.g. "postgres") against the "postgres"
--            default database — NOT inside torkk_db — because
--            CREATE DATABASE cannot run inside a transaction.
--
-- Usage:
--   psql -U postgres -f 001_create_database.sql
--
-- Then run subsequent scripts connected to torkk_db:
--   psql -U postgres -d torkk_db -f 002_create_extensions.sql
-- =============================================================

-- Create database if not exists (PostgreSQL has no IF NOT EXISTS
-- for CREATE DATABASE, so we use a DO block)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_database WHERE datname = 'torkk_db'
  ) THEN
    -- Note: Cannot use EXECUTE inside a transaction for CREATE DATABASE.
    -- This guard just informs; run the manual command below if needed.
    RAISE NOTICE 'Database torkk_db does not exist. Create it manually:';
    RAISE NOTICE '  CREATE DATABASE torkk_db ENCODING ''UTF8'' LC_COLLATE ''en_US.UTF-8'' LC_CTYPE ''en_US.UTF-8'' TEMPLATE template0;';
  ELSE
    RAISE NOTICE 'Database torkk_db already exists — skipping creation.';
  END IF;
END;
$$;

-- =============================================================
-- Manual creation command (run as postgres superuser if needed):
-- =============================================================
--
-- CREATE DATABASE torkk_db
--   ENCODING 'UTF8'
--   LC_COLLATE 'en_US.UTF-8'
--   LC_CTYPE 'en_US.UTF-8'
--   TEMPLATE template0;
--
-- GRANT ALL PRIVILEGES ON DATABASE torkk_db TO postgres;
-- =============================================================
