const fs = require('fs');
const path = require('path');
const { pool } = require('../config/pg');

function splitStatements(sql) {
  const out = [];
  let cur = '';
  let inString = false;
  let quote = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (inString) {
      cur += ch;
      if (ch === quote) {
        if (sql[i + 1] === quote) { cur += sql[i + 1]; i++; }
        else inString = false;
      }
    } else if (ch === "'" || ch === '"') {
      inString = true;
      quote = ch;
      cur += ch;
    } else if (ch === ';') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(s => s && !s.startsWith('--'));
}

async function ensureDbTables() {
  try {
    // Check if the primary admin tables already exist
    const checkRes = await pool.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('admins', 'permissions')`
    );

    if (checkRes.rows && checkRes.rows.length >= 2) {
      console.log('Database tables verified: admin schema is present.');
      return;
    }

    console.log('Initializing database schema for first-time deployment...');

    // 1. Check if core app tables (users, rides) exist; if not, apply torkk_db_ddl.sql
    const appTableCheck = await pool.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users' LIMIT 1`
    );

    const ddlPath = path.join(__dirname, '..', '..', 'db', 'torkk_db_ddl.sql');
    if ((!appTableCheck.rows || appTableCheck.rows.length === 0) && fs.existsSync(ddlPath)) {
      console.log('  Applying core app tables...');
      const ddlSql = fs.readFileSync(ddlPath, 'utf8')
        .replace(/^CREATE DATABASE torkk_db;.*$/m, '');
      await pool.query(ddlSql);
      console.log('  Core app tables created.');
    }

    // 2. Apply admin tables from admin_tables.sql
    const adminTablesPath = path.join(__dirname, '..', '..', 'db', 'admin_tables.sql');
    if (fs.existsSync(adminTablesPath)) {
      console.log('  Applying admin tables...');
      const adminSql = fs.readFileSync(adminTablesPath, 'utf8')
        .replace(/^\uFEFF/, '')
        .replace(/^\s*--[^\r\n]*(?:\r?\n|$)/gm, '');
      const statements = splitStatements(adminSql);
      for (const stmt of statements) {
        let s = stmt.trim();
        try {
          if (s.startsWith('CREATE TABLE')) {
            s = s.replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS');
            await pool.query(s);
          } else if (s.startsWith('CREATE UNIQUE INDEX')) {
            s = s.replace('CREATE UNIQUE INDEX', 'CREATE UNIQUE INDEX IF NOT EXISTS');
            await pool.query(s);
          } else if (s.startsWith('CREATE INDEX')) {
            s = s.replace('CREATE INDEX', 'CREATE INDEX IF NOT EXISTS');
            await pool.query(s);
          } else if (s.startsWith('ALTER TABLE')) {
            const m = s.match(/ADD CONSTRAINT\s+"([^"]+)"/);
            if (m) {
              await pool.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${m[1]}') THEN ${s}; END IF; END $$;`);
            } else {
              await pool.query(s);
            }
          } else {
            await pool.query(s);
          }
        } catch (stmtErr) {
          // If already exists or harmless syntax difference, log and continue
          if (!stmtErr.message.includes('already exists')) {
            console.warn(`[ensureDbTables] Notice for statement: ${stmtErr.message}`);
          }
        }
      }
      console.log('  Admin tables created.');
    }

    console.log('Database schema initialization completed successfully.');
  } catch (err) {
    console.error('Warning during ensureDbTables:', err.message);
    // Don't crash here; Prisma and bootstrap will still attempt to connect
  }
}

module.exports = { ensureDbTables };
