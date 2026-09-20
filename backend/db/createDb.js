const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

function getLocalDatabaseConfig() {
  const rawUrl = (process.env.DATABASE_URL || '').trim()
    .replace(/^DATABASE_URL=/, '')
    .replace(/^"|"$/g, '');
  let parsedUrl;

  if (rawUrl) {
    parsedUrl = new URL(rawUrl);
  }

  const host = process.env.PGHOST || parsedUrl?.hostname || 'localhost';
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('Database setup only supports a local PostgreSQL host');
  }

  return {
    host,
    port: Number(process.env.PGPORT || parsedUrl?.port || 5432),
    user: process.env.PGUSER || (parsedUrl?.username ? decodeURIComponent(parsedUrl.username) : 'postgres'),
    password: process.env.PGPASSWORD || (parsedUrl?.password ? decodeURIComponent(parsedUrl.password) : ''),
  };
}

const CONFIG = getLocalDatabaseConfig();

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

async function main() {
  const admin = new Client({ ...CONFIG, database: 'postgres' });
  await admin.connect();
  const exists = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'torkk_db'");
  if (exists.rowCount === 0) {
    await admin.query('CREATE DATABASE torkk_db');
    console.log('Created database torkk_db');
  }
  await admin.end();

  const db = new Client({ ...CONFIG, database: 'torkk_db' });
  await db.connect();

  // ── App tables (shared with Go backend) ──
  const ddl = fs.readFileSync(path.join(__dirname, '..', 'db', 'torkk_db_ddl.sql'), 'utf8')
    .replace(/^CREATE DATABASE torkk_db;.*$/m, '');
  await db.query(ddl);
  console.log('App DDL applied');

  const seed = fs.readFileSync(path.join(__dirname, '..', 'db', 'torkk_db_seed.sql'), 'utf8');
  await db.query(seed);
  console.log('Seed applied');

  // ── Admin tables (admin-panel owned; from trimmed prisma schema) ──
  const adminSql = fs.readFileSync(path.join(__dirname, '..', 'db', 'admin_tables.sql'), 'utf8')
    .replace(/^\uFEFF/, '')
    .replace(/^\s*--[^\r\n]*(?:\r?\n|$)/gm, '');
  const statements = splitStatements(adminSql);
  for (const stmt of statements) {
    let s = stmt.trim();
    if (s.startsWith('CREATE TABLE')) {
      s = s.replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS');
      await db.query(s);
    } else if (s.startsWith('CREATE UNIQUE INDEX')) {
      s = s.replace('CREATE UNIQUE INDEX', 'CREATE UNIQUE INDEX IF NOT EXISTS');
      await db.query(s);
    } else if (s.startsWith('CREATE INDEX')) {
      s = s.replace('CREATE INDEX', 'CREATE INDEX IF NOT EXISTS');
      await db.query(s);
    } else if (s.startsWith('ALTER TABLE')) {
      const m = s.match(/ADD CONSTRAINT\s+"([^"]+)"/);
      if (m) {
        await db.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${m[1]}') THEN ${s}; END IF; END $$;`);
      }
    }
  }
  console.log('Admin DDL applied');

  // ── Performance indexes ──
  const indexesPath = path.join(__dirname, '..', '..', 'database', '005_create_indexes.sql');
  if (fs.existsSync(indexesPath)) {
    const idxSql = fs.readFileSync(indexesPath, 'utf8')
      .replace(/^\uFEFF/, '')
      .replace(/^\s*--[^\r\n]*(?:\r?\n|$)/gm, '');
    const idxStmts = splitStatements(idxSql);
    for (const stmt of idxStmts) {
      try {
        await db.query(stmt);
      } catch (err) {
        // Table or column may not exist in all environments, skip gracefully
      }
    }
    console.log('Performance indexes applied');
  }

  const tables = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`);
  console.log('Tables:', tables.rows.map(r => r.table_name).join(', '));
  await db.end();
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
