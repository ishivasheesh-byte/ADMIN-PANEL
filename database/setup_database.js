#!/usr/bin/env node
// =============================================================
// database/setup_database.js
// Torkk Admin Panel — Automated Database Setup Script
// =============================================================
// Usage:
//   node database/setup_database.js [--check] [--verbose]
//
// Options:
//   --check     Dry run: verify scripts exist but don't execute SQL
//   --verbose   Print each SQL script output in full
//
// Environment:
//   DATABASE_URL   PostgreSQL connection string (required)
//                  e.g. postgresql://postgres:password@localhost:5432/torkk_db
//
// This script runs SQL files 002–008 in order. File 001 is
// informational only (instructions for database creation).
// File 009 is NEVER run by this script (development-only seed).
//
// SAFETY GUARANTEES:
//   ✅ No DROP TABLE / DROP DATABASE / TRUNCATE
//   ✅ All DDL uses CREATE IF NOT EXISTS
//   ✅ All seeds use ON CONFLICT DO NOTHING
//   ✅ Will not destroy existing data
// =============================================================

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const args = process.argv.slice(2);
const CHECK_ONLY = args.includes('--check');
const VERBOSE = args.includes('--verbose');

// ─── Configuration & Discovery ────────────────────────────────
const DB_DIR = path.join(__dirname);

function discoverDatabaseUrl() {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const candidatePaths = [
    path.resolve(DB_DIR, '../backend/.env'),
    path.resolve(DB_DIR, '../.env'),
    path.resolve(DB_DIR, '.env'),
  ];

  for (const envPath of candidatePaths) {
    if (fs.existsSync(envPath)) {
      try {
        const content = fs.readFileSync(envPath, 'utf8');
        for (const line of content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed.startsWith('#') || !trimmed.includes('=')) continue;
          const match = trimmed.match(/^DATABASE_URL\s*=\s*(?:["']?)(.*?)(?:["']?)$/);
          if (match && match[1]) {
            process.env.DATABASE_URL = match[1].trim();
            return process.env.DATABASE_URL;
          }
        }
      } catch {
        // Skip unreadable candidate files
      }
    }
  }

  return undefined;
}

function ensurePsqlAvailable() {
  try {
    execSync('psql --version', { stdio: 'pipe' });
    return true;
  } catch {
    // psql not currently in active PATH
  }

  if (process.platform === 'win32') {
    const candidateRoots = [
      process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'PostgreSQL') : 'C:\\Program Files\\PostgreSQL',
      process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'PostgreSQL') : 'C:\\Program Files (x86)\\PostgreSQL',
    ];

    for (const root of candidateRoots) {
      if (fs.existsSync(root)) {
        try {
          const entries = fs.readdirSync(root);
          const sorted = entries.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
          for (const ver of sorted) {
            const psqlBin = path.join(root, ver, 'bin');
            const psqlExe = path.join(psqlBin, 'psql.exe');
            if (fs.existsSync(psqlExe)) {
              process.env.PATH = `${psqlBin}${path.delimiter}${process.env.PATH || ''}`;
              try {
                execSync('psql --version', { stdio: 'pipe' });
                return true;
              } catch {
                // Try next version folder
              }
            }
          }
        } catch {
          // Ignore directory access permissions
        }
      }
    }
  }

  return false;
}

let DATABASE_URL = discoverDatabaseUrl();

// SQL files to run in order (001 is manual, 009 is dev-only)
const SQL_FILES = [
  '002_create_extensions.sql',
  '003_create_types.sql',
  '004_create_tables.sql',
  '005_create_indexes.sql',
  '006_create_constraints.sql',
  '007_seed_admin.sql',
  '008_seed_reference_data.sql',
  '014_add_driver_pan_number.sql',
];

// ─── Color helpers ────────────────────────────────────────────
const c = {
  reset: '\x1b[0m',
  bold:  '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red:   '\x1b[31m',
  cyan:  '\x1b[36m',
  gray:  '\x1b[90m',
};

function log(msg, color = '') { console.log(`${color}${msg}${c.reset}`); }
function ok(msg)    { log(`  ✅ ${msg}`, c.green); }
function warn(msg)  { log(`  ⚠️  ${msg}`, c.yellow); }
function err(msg)   { log(`  ❌ ${msg}`, c.red); }
function info(msg)  { log(`  ℹ️  ${msg}`, c.cyan); }
function step(msg)  { log(`\n${c.bold}→ ${msg}${c.reset}`); }
function sep()      { log('─'.repeat(60), c.gray); }

// ─── Validation ───────────────────────────────────────────────
function validateEnvironment() {
  step('Validating environment');

  DATABASE_URL = discoverDatabaseUrl();
  if (!DATABASE_URL) {
    err('DATABASE_URL environment variable is not set and could not be discovered.');
    err('Checked locations: process.env.DATABASE_URL, backend/.env, .env');
    err('Example: DATABASE_URL=postgresql://postgres:password@localhost:5432/torkk_db');
    process.exit(1);
  }

  // Parse URL to validate format
  let parsedUrl;
  try {
    parsedUrl = new URL(DATABASE_URL);
    if (!['postgresql:', 'postgres:'].includes(parsedUrl.protocol)) {
      throw new Error('Not a postgres URL');
    }
  } catch {
    err(`DATABASE_URL is not a valid PostgreSQL connection string: ${DATABASE_URL}`);
    process.exit(1);
  }

  const dbName = parsedUrl.pathname.slice(1);
  ok(`Database: ${parsedUrl.hostname}:${parsedUrl.port || 5432}/${dbName}`);

  // Safety check: warn if not torkk_db
  if (dbName !== 'torkk_db') {
    warn(`Database name is '${dbName}', not 'torkk_db'. Proceeding anyway.`);
  }

  // Check psql is available
  if (ensurePsqlAvailable()) {
    ok('psql CLI found');
  } else {
    err('psql not found in PATH or standard installation directories. Install PostgreSQL client tools.');
    process.exit(1);
  }

  return { parsedUrl, dbName };
}

function validateSqlFiles() {
  step('Checking SQL files');

  const missing = [];
  for (const file of SQL_FILES) {
    const filePath = path.join(DB_DIR, file);
    if (!fs.existsSync(filePath)) {
      missing.push(file);
      err(`Missing: ${file}`);
    } else {
      const size = fs.statSync(filePath).size;
      ok(`${file} (${(size / 1024).toFixed(1)} KB)`);
    }
  }

  if (missing.length > 0) {
    err(`${missing.length} SQL file(s) missing. Aborting.`);
    process.exit(1);
  }
}

// ─── Database connectivity check ──────────────────────────────
function checkDbConnectivity(dbUrl) {
  step('Testing database connectivity');
  try {
    const result = execSync(
      `psql "${dbUrl}" -c "SELECT version();" 2>&1`,
      { encoding: 'utf8', stdio: 'pipe' }
    );
    if (result.includes('PostgreSQL')) {
      const versionMatch = result.match(/PostgreSQL ([\d.]+)/);
      ok(`Connected — PostgreSQL ${versionMatch ? versionMatch[1] : 'unknown'}`);
    } else {
      warn('Connected but could not determine version');
    }
  } catch (e) {
    err('Cannot connect to database. Check:');
    err('  1. PostgreSQL is running');
    err('  2. DATABASE_URL credentials are correct');
    err(`  3. Database "torkk_db" exists`);
    info('To create the database manually:');
    info('  psql -U postgres -c "CREATE DATABASE torkk_db ENCODING \'UTF8\';"');
    if (VERBOSE) {
      console.error(e.stdout || e.message);
    }
    process.exit(1);
  }
}

// ─── Run SQL file ─────────────────────────────────────────────
function runSqlFile(dbUrl, sqlFile) {
  const filePath = path.join(DB_DIR, sqlFile);
  const label = sqlFile.replace('.sql', '');

  log(`\n  ${c.bold}Running: ${sqlFile}${c.reset}`);

  try {
    const result = execSync(
      `psql "${dbUrl}" -v ON_ERROR_STOP=1 -f "${filePath}" 2>&1`,
      { encoding: 'utf8', stdio: 'pipe' }
    );

    if (VERBOSE) {
      const lines = result.split('\n').filter(l => l.trim());
      lines.forEach(l => log(`    ${c.gray}${l}${c.reset}`));
    } else {
      // Just show NOTICE lines and summary
      const notices = result.split('\n')
        .filter(l => l.includes('NOTICE') || l.includes('WARNING'))
        .map(l => l.replace(/^.*?NOTICE:/, '').replace(/^.*?WARNING:/, '⚠️').trim());
      notices.forEach(n => log(`    ${c.cyan}${n}${c.reset}`));
    }

    ok(`${label} — done`);
    return true;
  } catch (e) {
    const output = e.stdout || e.stderr || e.message || '';
    err(`${label} — FAILED`);

    // Extract meaningful error from psql output
    const errorLines = output.split('\n')
      .filter(l => l.toLowerCase().includes('error') || l.toLowerCase().includes('detail'))
      .slice(0, 5);

    if (errorLines.length > 0) {
      errorLines.forEach(l => err(`    ${l}`));
    } else {
      err(`    ${output.slice(0, 300)}`);
    }

    return false;
  }
}

// ─── Post-setup summary ───────────────────────────────────────
function runSummaryQuery(dbUrl) {
  step('Database summary');

  const query = `
    SELECT
      (SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS tables,
      (SELECT count(*)::int FROM roles)       AS roles,
      (SELECT count(*)::int FROM permissions) AS permissions,
      (SELECT count(*)::int FROM admins)      AS admins,
      (SELECT count(*)::int FROM vehicle_fares) AS fares,
      (SELECT count(*)::int FROM platform_settings) AS settings;
  `;

  try {
    const result = execSync(
      `psql "${dbUrl}" -t -c "${query}" 2>&1`,
      { encoding: 'utf8', stdio: 'pipe' }
    );

    const values = result.trim().split('|').map(v => v.trim());
    if (values.length >= 6) {
      ok(`Tables created:   ${values[0]}`);
      ok(`Roles seeded:     ${values[1]}`);
      ok(`Permissions:      ${values[2]}`);
      ok(`Admin accounts:   ${values[3]}`);
      ok(`Vehicle fares:    ${values[4]}`);
      ok(`Platform settings:${values[5]}`);
    }
  } catch {
    warn('Could not run summary query (tables may still be created correctly)');
  }
}

// ─── Main ─────────────────────────────────────────────────────
async function main() {
  sep();
  log(`${c.bold}🚖 Torkk Admin Panel — Database Setup${c.reset}`, c.bold);
  log(`   Mode: ${CHECK_ONLY ? 'CHECK ONLY (dry run)' : 'EXECUTE'}`, c.gray);
  sep();

  // Step 1: Validate environment
  const { parsedUrl, dbName } = validateEnvironment();

  // Step 2: Validate SQL files exist
  validateSqlFiles();

  if (CHECK_ONLY) {
    sep();
    ok('Dry run complete — all files verified. Use without --check to execute.');
    return;
  }

  // Step 3: Test connectivity
  checkDbConnectivity(DATABASE_URL);

  // Step 4: Run SQL files
  step('Executing SQL migration files');

  const results = [];
  for (const sqlFile of SQL_FILES) {
    const success = runSqlFile(DATABASE_URL, sqlFile);
    results.push({ sqlFile, success });

    if (!success) {
      sep();
      err('Setup halted due to SQL error. Fix the error and re-run.');
      err('The script is idempotent — it is safe to re-run after fixing issues.');
      process.exit(1);
    }
  }

  // Step 5: Summary
  runSummaryQuery(DATABASE_URL);

  // Step 6: Next steps
  sep();
  ok(`Database setup complete!`);
  sep();
  log(`\n${c.bold}Next Steps:${c.reset}`);
  info('1. Start backend: cd backend && npm run dev');
  info('   bootstrap.js will run automatically and set correct admin password hash.');
  info(`2. Login at admin panel:`);
  info(`   Email:    torkk@admin.in`);
  info(`   Password: Torkkwomen@2026#`);
  info('3. (Optional) For development data: psql -d torkk_db -f database/009_seed_development_data.sql');
  info('4. Validate setup: node database/validate_database.js');
  sep();
}

main().catch(e => {
  err('Unexpected error: ' + e.message);
  process.exit(1);
});
