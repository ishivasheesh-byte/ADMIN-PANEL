const path = require('path');
if (!process.env.DATABASE_URL) {
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
}
const { Pool } = require('pg');

function parseDatabaseUrl(url) {
  let cleanUrl = (url || '').trim();
  if (cleanUrl.startsWith('DATABASE_URL=')) {
    cleanUrl = cleanUrl.slice('DATABASE_URL='.length).trim();
  }
  if ((cleanUrl.startsWith('"') && cleanUrl.endsWith('"')) || (cleanUrl.startsWith("'") && cleanUrl.endsWith("'"))) {
    cleanUrl = cleanUrl.slice(1, -1).trim();
  }
  const u = new URL(cleanUrl);
  const host = (!u.hostname || u.hostname === 'localhost') ? '127.0.0.1' : u.hostname;
  const sslmode = u.searchParams.get('sslmode');
  const sslParam = u.searchParams.get('ssl');
  const isLocal = host === '127.0.0.1' || host === 'localhost';
  const isSsl = ['require', 'verify-ca', 'verify-full'].includes(sslmode) ||
                sslParam === 'true' ||
                process.env.PGSSLMODE === 'require' ||
                (!isLocal && (process.env.NODE_ENV === 'production' || process.env.RENDER === 'true'));
  return {
    host,
    port: parseInt(u.port, 10) || 5432,
    user: u.username ? decodeURIComponent(u.username) : 'postgres',
    password: u.password ? decodeURIComponent(u.password) : '',
    database: u.pathname.slice(1),
    ssl: isSsl ? { rejectUnauthorized: (sslmode === 'verify-full' || sslmode === 'verify-ca' || process.env.PG_REJECT_UNAUTHORIZED === 'true') } : undefined,
  };
}

function getPostgresConfig() {
  if (process.env.DATABASE_URL) {
    return parseDatabaseUrl(process.env.DATABASE_URL);
  }

  if (process.env.PGPASSWORD === undefined || process.env.PGPASSWORD === null) {
    throw new Error('PostgreSQL configuration error: Missing database credentials. Set DATABASE_URL or PGPASSWORD in environment variables.');
  }

  const rawHost = process.env.PGHOST || 'localhost';
  const host = (rawHost === 'localhost') ? '127.0.0.1' : rawHost;

  return {
    host,
    port: parseInt(process.env.PGPORT, 10) || 5432,
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE || 'torkk_db',
  };
}

const cfg = getPostgresConfig();

const pool = new Pool({
  ...cfg,
  max: parseInt(process.env.PG_POOL_MAX || '10', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected postgres pool error', err);
});

function toCamel(str) {
  if (str.indexOf('_') === -1) return str;
  return str.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function mapRow(row) {
  if (!row) return row;
  const out = {};
  for (const key of Object.keys(row)) {
    out[toCamel(key)] = row[key];
  }
  return out;
}

function mapRows(rows) {
  return Array.isArray(rows) ? rows.map(mapRow) : rows;
}

async function query(text, params) {
  const res = await pool.query(text, params);
  return { rows: mapRows(res.rows), rowCount: res.rowCount };
}

async function q1(text, params) {
  const res = await pool.query(text, params);
  return mapRow(res.rows[0] || null);
}

async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const wrapped = {
      query: async (text, params) => {
        const res = await client.query(text, params);
        return { rows: mapRows(res.rows), rowCount: res.rowCount };
      },
      q1: async (text, params) => {
        const res = await client.query(text, params);
        return mapRow(res.rows[0] || null);
      },
    };
    const result = await fn(wrapped);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, q1, tx, mapRow, mapRows, toCamel };
