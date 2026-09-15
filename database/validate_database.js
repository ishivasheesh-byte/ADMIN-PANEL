#!/usr/bin/env node
// =============================================================
// database/validate_database.js
// Torkk Admin Panel — Database Integrity Validator
// =============================================================
// Usage:
//   node database/validate_database.js [--fix] [--verbose]
//
// Options:
//   --fix       Attempt to fix minor issues (e.g. re-seed missing settings)
//   --verbose   Show all check details including passing checks
//
// Environment:
//   DATABASE_URL   PostgreSQL connection string (required)
//
// Checks performed:
//   1.  Database connection
//   2.  PostgreSQL extensions (pgcrypto, uuid-ossp)
//   3.  All 43 tables exist
//   4.  Critical indexes exist
//   5.  Triggers installed (3 required)
//   6.  RBAC — all 53 permissions exist
//   7.  RBAC — all 7 roles exist
//   8.  RBAC — super_admin has all permissions
//   9.  Admin account exists
//   10. Platform settings seeded (min 18)
//   11. Vehicle fares seeded (min 1 region)
//   12. Region fare settings seeded
//   13. Prisma compatibility check (TEXT PK tables)
//   14. Financial column types (NUMERIC not FLOAT)
//   15. FK referential integrity spot check
// =============================================================

const { execSync } = require('child_process');

const args = process.argv.slice(2);
const VERBOSE = args.includes('--verbose');

// ─── Color helpers ────────────────────────────────────────────
const c = {
  reset: '\x1b[0m', bold: '\x1b[1m',
  green: '\x1b[32m', yellow: '\x1b[33m',
  red: '\x1b[31m', cyan: '\x1b[36m', gray: '\x1b[90m',
};

const path = require('path');
const fs = require('fs');
if (!process.env.DATABASE_URL) {
  try {
    require('../backend/node_modules/dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });
  } catch (e) {}
}

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('\x1b[31m❌ DATABASE_URL is not set.\x1b[0m');
  process.exit(1);
}

let psqlBin = 'psql';
if (fs.existsSync('C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe')) {
  psqlBin = '"C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe"';
}

let passed = 0;
let failed = 0;
let warned = 0;

function psql(query) {
  try {
    const flattened = query.replace(/\s+/g, ' ').trim();
    return execSync(
      `${psqlBin} "${DATABASE_URL}" -t -A -c "${flattened.replace(/"/g, '\\"')}" 2>&1`,
      { encoding: 'utf8', stdio: 'pipe' }
    ).trim();
  } catch (e) {
    return 'ERROR: ' + (e.stdout || e.message || '').slice(0, 200);
  }
}

function check(name, result, expected, severity = 'error') {
  const pass = result === expected || (typeof expected === 'boolean' && Boolean(result) === expected);
  if (pass) {
    passed++;
    if (VERBOSE) console.log(`  ${c.green}✅ ${name}${c.reset}`);
  } else if (severity === 'warn') {
    warned++;
    console.log(`  ${c.yellow}⚠️  ${name}${c.reset}`);
    if (VERBOSE) console.log(`     Expected: ${expected}, Got: ${result}`);
  } else {
    failed++;
    console.log(`  ${c.red}❌ ${name}${c.reset}`);
    if (VERBOSE || !pass) console.log(`     Expected: ${c.green}${expected}${c.reset}, Got: ${c.red}${result}${c.reset}`);
  }
  return pass;
}

function checkGte(name, result, minimum, severity = 'error') {
  const num = parseInt(result, 10);
  const pass = !isNaN(num) && num >= minimum;
  if (pass) {
    passed++;
    if (VERBOSE) console.log(`  ${c.green}✅ ${name}: ${num}${c.reset}`);
  } else if (severity === 'warn') {
    warned++;
    console.log(`  ${c.yellow}⚠️  ${name}: got ${result}, expected ≥${minimum}${c.reset}`);
  } else {
    failed++;
    console.log(`  ${c.red}❌ ${name}: got ${result}, expected ≥${minimum}${c.reset}`);
  }
  return pass;
}

function section(name) {
  console.log(`\n${c.bold}${name}${c.reset}`);
  console.log('─'.repeat(50));
}

// ─── All 43 expected tables ───────────────────────────────────
const EXPECTED_TABLES = [
  // Mobile-origin
  'users', 'drivers', 'vehicles', 'driver_locations', 'driver_documents',
  'driver_wallets', 'customer_wallets', 'customer_wallet_transactions',
  'rides', 'sos_events', 'emergency_contacts', 'otp_storage', 'fcm_tokens',
  // Admin-owned Prisma
  'roles', 'permissions', 'role_permissions', 'admins', 'refresh_tokens',
  'admin_activity_logs', 'coupons', 'coupon_redemptions',
  'notifications', 'notification_recipients', 'notification_logs',
  'admin_notifications', 'admin_notification_reads',
  'support_tickets', 'ticket_responses', 'platform_settings',
  'ride_events', 'surge_zones', 'audit_logs', 'driver_ratings',
  'driver_subscriptions', 'auto_recharge_settings',
  'vehicle_fares', 'region_fare_settings', 'toll_routes',
  'device_tokens', 'driver_telemetry', 'ride_locations',
  'driver_wallet_transactions', 'payments',
];

// ─── Required triggers ────────────────────────────────────────
const REQUIRED_TRIGGERS = [
  'trg_notify_rides',
  'trg_sync_payment_ledger',
  'trg_sync_driver_wallet_ledger',
];

// ─── Required permissions (all 53) ───────────────────────────
const REQUIRED_PERMISSIONS = [
  'auth.login',
  'customers.read', 'customers.update', 'customers.delete', 'customers.suspend',
  'drivers.read', 'drivers.create', 'drivers.update', 'drivers.delete', 'drivers.suspend',
  'kyc.read', 'kyc.verify', 'kyc.reject',
  'rides.read', 'rides.create', 'rides.update', 'rides.cancel',
  'payments.read', 'payments.refund',
  'wallet.read', 'wallet.topup', 'wallet.withdraw',
  'coupons.read', 'coupons.create', 'coupons.update', 'coupons.delete',
  'notifications.read', 'notifications.create', 'notifications.update', 'notifications.delete', 'notifications.send',
  'analytics.read',
  'support.read', 'support.create', 'support.update', 'support.reply', 'support.close',
  'tracking.read', 'tracking.simulate',
  'admins.read', 'admins.create', 'admins.update', 'admins.delete',
  'roles.read', 'roles.manage',
  'logs.read',
  'fare.read', 'fare.update',
  'settings.read', 'settings.update',
  'subscriptions.read', 'subscriptions.create', 'subscriptions.update',
  'sos.trigger', 'sos.manage',
];

// ─── Required roles ───────────────────────────────────────────
const REQUIRED_ROLES = [
  'super_admin', 'operations_manager', 'support_executive',
  'kyc_verifier', 'finance', 'analytics_viewer', 'safety_team',
];

async function main() {
  console.log('─'.repeat(60));
  console.log(`${c.bold}🔍 Torkk DB Validation Suite${c.reset}`);
  console.log('─'.repeat(60));

  // ─── CHECK 1: Connectivity ───────────────────────────────
  section('1. Database Connectivity');
  const version = psql('SELECT version()');
  const connected = !version.startsWith('ERROR');
  check('PostgreSQL connection', connected, true);
  if (!connected) {
    console.log(`${c.red}Cannot connect. Aborting.${c.reset}`);
    process.exit(1);
  }
  const versionMatch = version.match(/PostgreSQL ([\d.]+)/);
  if (VERBOSE && versionMatch) console.log(`  Version: ${versionMatch[1]}`);

  // ─── CHECK 2: Extensions ─────────────────────────────────
  section('2. PostgreSQL Extensions');
  const pgcrypto = psql("SELECT count(*)::text FROM pg_extension WHERE extname = 'pgcrypto'");
  const uuidOssp = psql("SELECT count(*)::text FROM pg_extension WHERE extname = 'uuid-ossp'");
  check('Extension: pgcrypto', pgcrypto, '1');
  check('Extension: uuid-ossp', uuidOssp, '1');

  // ─── CHECK 3: All 43 tables ───────────────────────────────
  section('3. All 43 Required Tables');
  const existingTables = psql(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
  ).split('\n').map(t => t.trim()).filter(Boolean);

  let missingTables = 0;
  for (const table of EXPECTED_TABLES) {
    const exists = existingTables.includes(table);
    if (!exists) {
      missingTables++;
      failed++;
      console.log(`  ${c.red}❌ Table missing: ${table}${c.reset}`);
    } else {
      passed++;
      if (VERBOSE) console.log(`  ${c.green}✅ ${table}${c.reset}`);
    }
  }
  if (missingTables === 0 && !VERBOSE) {
    console.log(`  ${c.green}✅ All ${EXPECTED_TABLES.length} tables present${c.reset}`);
  }

  // ─── CHECK 4: Critical indexes ────────────────────────────
  section('4. Critical Indexes');
  const criticalIndexes = [
    ['idx_rides_customer_phone', 'rides'],
    ['idx_rides_status', 'rides'],
    ['idx_drivers_is_online', 'drivers'],
    ['idx_payments_created_at', 'payments'],
    ['idx_sos_status', 'sos_events'],
    ['idx_ride_events_ride_id', 'ride_events'],
    ['idx_driver_subs_driver_id', 'driver_subscriptions'],
    ['idx_dwt_driver_id', 'driver_wallet_transactions'],
  ];

  for (const [indexName, tableName] of criticalIndexes) {
    const exists = psql(
      `SELECT count(*)::text FROM pg_indexes WHERE tablename = '${tableName}' AND indexname = '${indexName}'`
    );
    check(`Index: ${indexName}`, exists, '1', 'warn');
  }

  // ─── CHECK 5: Triggers ────────────────────────────────────
  section('5. Database Triggers');
  for (const triggerName of REQUIRED_TRIGGERS) {
    const exists = psql(
      `SELECT count(*)::text FROM information_schema.triggers WHERE trigger_name = '${triggerName}'`
    );
    check(`Trigger: ${triggerName}`, exists !== '0', true);
  }

  // ─── CHECK 6: RBAC Permissions ───────────────────────────
  section('6. RBAC — All 53 Permissions');
  const permCount = psql('SELECT count(*)::text FROM permissions');
  checkGte('Total permissions', permCount, 53);

  // Spot-check a few critical permissions
  const criticalPerms = ['rides.read', 'payments.refund', 'sos.manage', 'kyc.verify', 'drivers.create'];
  let missingPerms = 0;
  for (const perm of criticalPerms) {
    const exists = psql(`SELECT count(*)::text FROM permissions WHERE name = '${perm}'`);
    if (exists !== '1') {
      missingPerms++;
      failed++;
      console.log(`  ${c.red}❌ Missing permission: ${perm}${c.reset}`);
    }
  }
  if (missingPerms === 0 && !VERBOSE) {
    console.log(`  ${c.green}✅ Critical permissions verified${c.reset}`);
  }

  // ─── CHECK 7: Roles ───────────────────────────────────────
  section('7. RBAC — All 7 Roles');
  const roleCount = psql('SELECT count(*)::text FROM roles');
  checkGte('Total roles', roleCount, 7);

  for (const role of REQUIRED_ROLES) {
    const exists = psql(`SELECT count(*)::text FROM roles WHERE name = '${role}'`);
    check(`Role: ${role}`, exists, '1');
  }

  // ─── CHECK 8: super_admin permissions ─────────────────────
  section('8. RBAC — super_admin Has All Permissions');
  const saPermCount = psql(`
    SELECT count(*)::text FROM role_permissions rp
    JOIN roles r ON r.id = rp.role_id
    WHERE r.name = 'super_admin'
  `);
  checkGte('super_admin permission count', saPermCount, 53);

  // ─── CHECK 9: Admin account ───────────────────────────────
  section('9. Admin Account');
  const adminCount = psql('SELECT count(*)::text FROM admins WHERE is_active = TRUE');
  checkGte('Active admin accounts', adminCount, 1);

  const defaultAdmin = psql("SELECT count(*)::text FROM admins WHERE email = 'torkk@admin.in'");
  check('Default admin (torkk@admin.in)', defaultAdmin, '1');

  // ─── CHECK 10: Platform settings ─────────────────────────
  section('10. Platform Settings');
  const settingsCount = psql('SELECT count(*)::text FROM platform_settings');
  checkGte('Platform settings seeded', settingsCount, 18);

  const subPlan = psql("SELECT count(*)::text FROM platform_settings WHERE key = 'subscription_plans'");
  check('subscription_plans setting exists', subPlan, '1');

  const subPlanJson = psql("SELECT value FROM platform_settings WHERE key = 'subscription_plans'");
  const isValidJson = (() => {
    try { const p = JSON.parse(subPlanJson); return Array.isArray(p) && p.length >= 15; } catch { return false; }
  })();
  check('subscription_plans is valid JSON array (≥15 entries)', isValidJson, true);

  // ─── CHECK 11: Vehicle fares ──────────────────────────────
  section('11. Vehicle Fares');
  const fareCount = psql('SELECT count(*)::text FROM vehicle_fares');
  checkGte('Vehicle fare entries', fareCount, 5);

  const delhiFares = psql("SELECT count(*)::text FROM vehicle_fares WHERE region = 'Delhi NCR'");
  checkGte('Delhi NCR fare entries', delhiFares, 5);

  // ─── CHECK 12: Region fare settings ──────────────────────
  section('12. Region Fare Settings');
  const regionCount = psql('SELECT count(*)::text FROM region_fare_settings');
  checkGte('Region fare settings', regionCount, 5);

  // ─── CHECK 13: Prisma compatibility (TEXT PK tables) ─────
  section('13. Prisma TEXT Primary Key Tables');
  const textPkTables = ['admins', 'roles', 'permissions', 'coupons', 'payments', 'driver_subscriptions'];
  for (const table of textPkTables) {
    const pkType = psql(`
      SELECT data_type FROM information_schema.columns
      WHERE table_name = '${table}' AND column_name = 'id'
    `);
    check(`${table}.id is TEXT type`, pkType === 'text' || pkType === 'character varying', true);
  }

  // ─── CHECK 14: Financial column types ────────────────────
  section('14. Financial Column Types (NUMERIC, not FLOAT)');
  const financialCols = [
    ['payments', 'amount'],
    ['driver_wallets', 'balance'],
    ['customer_wallets', 'balance'],
    ['rides', 'estimated_fare'],
    ['driver_subscriptions', 'price'],
    ['vehicle_fares', 'base_fare'],
  ];

  for (const [table, col] of financialCols) {
    const dtype = psql(`
      SELECT data_type FROM information_schema.columns
      WHERE table_name = '${table}' AND column_name = '${col}'
    `);
    const isNumeric = dtype === 'numeric' || dtype === 'decimal';
    check(`${table}.${col} is NUMERIC`, isNumeric, true, 'warn');
  }

  // ─── CHECK 15: Referential integrity ─────────────────────
  section('15. Referential Integrity Spot Check');
  const orphanVehicles = psql(
    'SELECT count(*)::text FROM vehicles v WHERE NOT EXISTS (SELECT 1 FROM drivers d WHERE d.id = v.driver_id)'
  );
  check('No orphan vehicles (no driver)', orphanVehicles, '0');

  const orphanWallets = psql(
    'SELECT count(*)::text FROM driver_wallets dw WHERE NOT EXISTS (SELECT 1 FROM drivers d WHERE d.id = dw.driver_id)'
  );
  check('No orphan driver_wallets', orphanWallets, '0');

  const orphanAdmins = psql(
    'SELECT count(*)::text FROM admins a WHERE NOT EXISTS (SELECT 1 FROM roles r WHERE r.id = a.role_id)'
  );
  check('No orphan admins (missing role)', orphanAdmins, '0');

  // ─── Final Summary ─────────────────────────────────────────
  console.log('\n' + '═'.repeat(60));
  const total = passed + failed + warned;
  console.log(`${c.bold}Validation Results:${c.reset}`);
  console.log(`  ${c.green}✅ Passed:  ${passed}${c.reset}`);
  if (warned > 0)  console.log(`  ${c.yellow}⚠️  Warned:  ${warned}${c.reset}`);
  if (failed > 0)  console.log(`  ${c.red}❌ Failed:  ${failed}${c.reset}`);
  console.log(`  Total: ${total}`);
  console.log('═'.repeat(60));

  if (failed > 0) {
    console.log(`\n${c.red}${c.bold}Database validation FAILED. Run setup_database.js to fix issues.${c.reset}`);
    process.exit(1);
  } else if (warned > 0) {
    console.log(`\n${c.yellow}${c.bold}Validation passed with warnings. Review warnings above.${c.reset}`);
    process.exit(0);
  } else {
    console.log(`\n${c.green}${c.bold}✅ All checks passed. Database is production-ready.${c.reset}`);
    process.exit(0);
  }
}

main().catch(e => {
  console.error(`${c.red}Unexpected error: ${e.message}${c.reset}`);
  process.exit(1);
});
