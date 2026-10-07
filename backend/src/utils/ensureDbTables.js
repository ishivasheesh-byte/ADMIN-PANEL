const fs = require('fs');
const path = require('path');
const { pool } = require('../config/pg');
const { ensureAiTables } = require('./ensureAiTables');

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
    `);

    // 3. Admin operational tables (admins, permissions, roles, etc.)
    const adminTableCheck = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admins' LIMIT 1`
    );
    if (!adminTableCheck.rows || adminTableCheck.rows.length === 0) {
      console.log('[ensureDbTables] Admin schema tables missing. Applying admin_tables.sql...');
      await executeSqlFile(path.join(dbDir, 'admin_tables.sql'), client, false);
      console.log('  Admin schema tables created.');
    }

    // 4. Parcel delivery tables (parcels, parcel_categories, etc.)
    const parcelTableCheck = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'parcels' LIMIT 1`
    );
    if (!parcelTableCheck.rows || parcelTableCheck.rows.length === 0) {
      console.log('[ensureDbTables] Parcel tables missing. Applying parcel_tables.sql...');
      await executeSqlFile(path.join(dbDir, 'parcel_tables.sql'), client, false);
      console.log('  Parcel tables created and default categories seeded.');
    }

    // 5. Coins & Loyalty tables (coin_accounts, coin_levels, coin_rules, etc.)
    const coinTableCheck = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'coin_accounts' LIMIT 1`
    );
    if (!coinTableCheck.rows || coinTableCheck.rows.length === 0) {
      console.log('[ensureDbTables] Coins & rewards tables missing. Applying coins_tables.sql...');
      await executeSqlFile(path.join(dbDir, 'coins_tables.sql'), client, false);
      await executeSqlFile(path.join(dbDir, 'coins_pdf_spec.sql'), client, false);
      await executeSqlFile(path.join(dbDir, 'coins_transactions_fk.sql'), client, false);
      console.log('  Coins tables created and default rules/levels seeded.');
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
