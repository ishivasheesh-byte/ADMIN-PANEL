const fs = require('fs');
const path = require('path');
const { pool } = require('../config/pg');
const { ensureAiTables } = require('./ensureAiTables');
const { REQUIRED_DRIVER_DOCUMENTS, requiredDocumentCountSql } = require('./driverKyc');

/**
 * Execute raw SQL script using pg client simple query protocol
 */
async function executeSqlFile(filePath, client, stripCreateDb = false) {
  if (!fs.existsSync(filePath)) {
    console.warn(`[ensureDbTables] File not found: ${filePath}`);
    return;
  }
  let sql = fs.readFileSync(filePath, 'utf8')
    .replace(/^\uFEFF/, ''); // remove BOM if present

  if (stripCreateDb) {
    sql = sql.replace(/CREATE\s+DATABASE\s+[^;]+;/gi, '');
  }

  // Execute entire script
  try {
    await client.query(sql);
  } catch (err) {
    // If the whole script fails (e.g. on duplicate constraint), fallback to executing line by line / statement
    console.warn(`[ensureDbTables] Notice during ${path.basename(filePath)}: ${err.message}. Retrying statements individually...`);
    const cleanSql = sql.replace(/--[^\r\n]*/g, '');
    const statements = cleanSql.split(';').map(s => s.trim()).filter(s => s.length > 0);
    for (const stmt of statements) {
      try {
        await client.query(stmt);
      } catch (stmtErr) {
        if (!stmtErr.message.includes('already exists') &&
            !stmtErr.message.includes('duplicate key') &&
            !stmtErr.message.includes('multiple primary keys')) {
          console.warn(`  [ensureDbTables] Statement notice: ${stmtErr.message}`);
        }
      }
    }
  }
}

async function ensureDbTables() {
  const client = await pool.connect();
  try {
    console.log('[ensureDbTables] Checking database schema health...');

    // 1. Ensure required extensions & foundational utility functions exist
    await client.query(`
      CREATE EXTENSION IF NOT EXISTS "pgcrypto";

      CREATE OR REPLACE FUNCTION set_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      CREATE OR REPLACE FUNCTION notify_torkk_admin_event()
      RETURNS TRIGGER AS $$
      DECLARE
        payload JSON;
      BEGIN
        payload := json_build_object(
          'table', TG_TABLE_NAME,
          'action', TG_OP,
          'id', CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END
        );
        PERFORM pg_notify('torkk_admin_events', payload::text);
        RETURN COALESCE(NEW, OLD);
      EXCEPTION WHEN OTHERS THEN
        RETURN COALESCE(NEW, OLD);
      END;
      $$ LANGUAGE plpgsql;

      CREATE OR REPLACE FUNCTION gen_cuid()
      RETURNS TEXT AS $$
      DECLARE
        ts    TEXT;
        rand  TEXT;
      BEGIN
        ts   := lpad(to_hex(extract(epoch FROM clock_timestamp())::bigint), 10, '0');
        rand := lpad(to_hex(abs(('x' || md5(random()::text))::bit(64)::bigint)), 16, '0');
        RETURN 'c' || ts || rand;
      END;
      $$ LANGUAGE plpgsql;
    `);

    const dbDir = path.join(__dirname, '..', '..', 'db');

    // 2. Core operational tables (users, drivers, rides, etc.)
    const userTableCheck = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users' LIMIT 1`
    );
    if (!userTableCheck.rows || userTableCheck.rows.length === 0) {
      console.log('[ensureDbTables] Core app tables missing. Applying torkk_db_ddl.sql...');
      await executeSqlFile(path.join(dbDir, 'torkk_db_ddl.sql'), client, true);
      console.log('  Core app tables created.');
    }

    // Ensure 'city' column exists on users and drivers tables
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS city VARCHAR(100);
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS city VARCHAR(100);
      CREATE TABLE IF NOT EXISTS service_areas (
        id BIGSERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        city VARCHAR(100) NOT NULL,
        latitude NUMERIC(10, 7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
        longitude NUMERIC(11, 7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
        radius_km NUMERIC(8, 2) NOT NULL CHECK (radius_km > 0 AND radius_km <= 500),
        is_active BOOLEAN NOT NULL DEFAULT FALSE,
        created_by_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS location_area_notification_outbox (
        id BIGSERIAL PRIMARY KEY,
        area_id BIGINT NOT NULL REFERENCES service_areas(id) ON DELETE CASCADE,
        status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        locked_until TIMESTAMPTZ,
        last_error TEXT,
        sent_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS location_area_notify_pending_idx
        ON location_area_notification_outbox (next_attempt_at, created_at)
        WHERE status = 'pending';
      CREATE TABLE IF NOT EXISTS weather_alert_zones (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        latitude DECIMAL(10, 7) NOT NULL,
        longitude DECIMAL(11, 7) NOT NULL,
        radius_km INTEGER NOT NULL DEFAULT 5 CHECK (radius_km BETWEEN 1 AND 50),
        notify_customers BOOLEAN NOT NULL DEFAULT TRUE,
        notify_drivers BOOLEAN NOT NULL DEFAULT TRUE,
        notify_on_arrival BOOLEAN NOT NULL DEFAULT FALSE,
        arrival_message TEXT,
        cooldown_minutes INTEGER NOT NULL DEFAULT 60 CHECK (cooldown_minutes BETWEEN 15 AND 360),
        is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        last_observed_level VARCHAR(16) NOT NULL DEFAULT 'none',
        last_alerted_level VARCHAR(16) NOT NULL DEFAULT 'none',
        last_alert_attempt_at TIMESTAMPTZ,
        last_checked_at TIMESTAMPTZ,
        created_by_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE weather_alert_zones ADD COLUMN IF NOT EXISTS notify_on_arrival BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE weather_alert_zones ADD COLUMN IF NOT EXISTS arrival_message TEXT;
      CREATE INDEX IF NOT EXISTS idx_weather_alert_zones_enabled ON weather_alert_zones(is_enabled);
      CREATE TABLE IF NOT EXISTS location_alert_zone_members (
        zone_id INTEGER NOT NULL REFERENCES weather_alert_zones(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        is_inside BOOLEAN NOT NULL DEFAULT FALSE,
        last_attempt_at TIMESTAMPTZ,
        last_notified_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (zone_id, user_id)
      );
    `);

    // Driver-submitted payout details are stored separately with encrypted account numbers.
    await executeSqlFile(path.join(dbDir, 'driver_bank_accounts.sql'), client, false);

    // 3. Admin operational tables (admins, permissions, roles, etc.)
    const adminTableCheck = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admins' LIMIT 1`
    );
    if (!adminTableCheck.rows || adminTableCheck.rows.length === 0) {
      console.log('[ensureDbTables] Admin schema tables missing. Applying admin_tables.sql...');
      await executeSqlFile(path.join(dbDir, 'admin_tables.sql'), client, false);
      console.log('  Admin schema tables created.');
    }

    await client.query('ALTER TABLE "admins" ADD COLUMN IF NOT EXISTS "auth_version" INTEGER NOT NULL DEFAULT 0');

    // 4. Parcel delivery tables (parcels, parcel_categories, etc.)
    const parcelTableCheck = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'parcels' LIMIT 1`
    );
    if (!parcelTableCheck.rows || parcelTableCheck.rows.length === 0) {
      console.log('[ensureDbTables] Parcel tables missing. Applying parcel_tables.sql...');
      await executeSqlFile(path.join(dbDir, 'parcel_tables.sql'), client, false);
      console.log('  Parcel tables created and default categories seeded.');
    }

    // Go owns the canonical customer/driver coin account and transaction schema.
    // Do not initialize the legacy Node UUID-based coin schema in this shared database.
    // Scratch campaigns are separate and write claims through the Go coin ledger.
    await executeSqlFile(path.join(dbDir, 'coins_scratch_cards.sql'), client, false);
    console.log('[ensureDbTables] Scratch card campaign tables are ready.');

    // Reconcile legacy verification flags with the required six-document policy.
    const approvedRequiredCount = requiredDocumentCountSql('kyc_docs');
    const verificationSync = await client.query(`
      UPDATE drivers d
      SET is_verified = (${approvedRequiredCount} = $1),
          kyc_status = CASE
            WHEN (${approvedRequiredCount} = $1) THEN 'approved'
            WHEN LOWER(COALESCE(d.kyc_status, '')) = 'approved' THEN 'pending'
            ELSE d.kyc_status
          END
      WHERE COALESCE(d.is_verified, FALSE) IS DISTINCT FROM (${approvedRequiredCount} = $1)
        OR ((${approvedRequiredCount} = $1) AND LOWER(COALESCE(d.kyc_status, '')) <> 'approved')
        OR (NOT (${approvedRequiredCount} = $1) AND LOWER(COALESCE(d.kyc_status, '')) = 'approved')
    `, [REQUIRED_DRIVER_DOCUMENTS.length]);
    if (verificationSync.rowCount > 0) {
      console.log(`[ensureDbTables] Reconciled ${verificationSync.rowCount} driver verification flags against required documents.`);
    }

    // 6. Ensure AI safety columns & tables
    await ensureAiTables();

    console.log('[ensureDbTables] All operational and admin database schemas verified.');
  } catch (err) {
    console.error('[ensureDbTables] Warning during schema check:', err.message);
  } finally {
    client.release();
  }
}

module.exports = { ensureDbTables };
