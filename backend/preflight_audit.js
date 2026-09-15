const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const { query } = require('./src/config/pg');

async function runAudit() {
  console.log('====================================================');
  console.log('   TORKK PRODUCTION DATABASE PREFLIGHT AUDIT       ');
  console.log('====================================================\n');

  // 1. Current database & version
  const dbInfo = await query('SELECT current_database() AS db, version() AS ver, current_user AS "user"');
  console.log('Database:', dbInfo.rows[0].db);
  console.log('Connected user:', dbInfo.rows[0].user);
  console.log('PostgreSQL version:', dbInfo.rows[0].ver.split(',')[0]);
  console.log('----------------------------------------------------\n');

  // 2. Check for any existing parcel-related tables, views, types, or sequences
  console.log('--- Checking for existing Parcel objects ---');
  const parcelTables = await query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name ILIKE '%parcel%'
  `);
  console.log('Existing parcel tables count:', parcelTables.rowCount);
  if (parcelTables.rowCount > 0) {
    console.log('Existing tables:', parcelTables.rows.map(r => r.tableName));
  } else {
    console.log('No parcel tables exist in database. (Clean state)');
  }

  // 3. Check for any migration history tables
  console.log('\n--- Checking for migration tables ---');
  const migTables = await query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' AND (table_name ILIKE '%migration%' OR table_name ILIKE '%prisma%')
  `);
  console.log('Migration tables found:', migTables.rows.map(r => r.tableName));
  for (const mt of migTables.rows) {
    try {
      const records = await query(`SELECT * FROM "${mt.tableName}" ORDER BY 1 DESC LIMIT 5`);
      console.log(`Contents of ${mt.tableName}:`, records.rows);
    } catch (e) {
      console.log(`Could not read ${mt.tableName}:`, e.message);
    }
  }

  // 4. Verify exact data types of key tables and foreign key targets
  console.log('\n--- Verifying Exact Target Column Types in Schema ---');
  const targetColumns = [
    { table: 'users', column: 'id' },
    { table: 'users', column: 'phone' },
    { table: 'drivers', column: 'id' },
    { table: 'drivers', column: 'phone' },
    { table: 'vehicles', column: 'id' },
    { table: 'vehicles', column: 'driver_id' },
    { table: 'admins', column: 'id' },
    { table: 'payments', column: 'id' },
    { table: 'payments', column: 'transaction_id' },
    { table: 'driver_wallets', column: 'wallet_id' },
    { table: 'driver_wallets', column: 'driver_id' },
    { table: 'customer_wallets', column: 'id' },
    { table: 'customer_wallets', column: 'customer_phone' },
    { table: 'rides', column: 'id' },
  ];

  for (const tc of targetColumns) {
    const colInfo = await query(`
      SELECT 
        table_name, column_name, data_type, udt_name, is_nullable, column_default
      FROM information_schema.columns 
      WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
    `, [tc.table, tc.column]);

    if (colInfo.rowCount > 0) {
      const c = colInfo.rows[0];
      console.log(`  ${c.tableName}.${c.columnName} -> Data Type: ${c.dataType} (${c.udtName}), Nullable: ${c.isNullable}, Default: ${c.columnDefault || 'none'}`);
    } else {
      console.log(`  WARNING: ${tc.table}.${tc.column} NOT FOUND!`);
    }
  }

  // 5. Check existing triggers in PostgreSQL
  console.log('\n--- Existing Database Triggers ---');
  const triggers = await query(`
    SELECT 
      trigger_name, event_manipulation, event_object_table, action_statement
    FROM information_schema.triggers
    WHERE trigger_schema = 'public'
    ORDER BY event_object_table, trigger_name
  `);
  console.log(`Total active triggers: ${triggers.rowCount}`);
  triggers.rows.forEach(t => {
    console.log(`  [${t.eventObjectTable}] ${t.triggerName} (${t.eventManipulation})`);
  });

  // 6. Check existing permissions related to parcel or operations
  console.log('\n--- Existing RBAC Modules in permissions table ---');
  const modules = await query(`
    SELECT module, count(*)::int AS count 
    FROM permissions 
    GROUP BY module 
    ORDER BY module
  `);
  console.log('Modules in permissions:', modules.rows);

  const parcelPerms = await query(`SELECT name, module FROM permissions WHERE module = 'parcels' OR name ILIKE '%parcel%'`);
  console.log('Existing parcel permissions count:', parcelPerms.rowCount);
  if (parcelPerms.rowCount > 0) {
    console.log('Permissions:', parcelPerms.rows);
  }

  console.log('\n====================================================');
  console.log('             PREFLIGHT AUDIT COMPLETE               ');
  console.log('====================================================');
  process.exit(0);
}

runAudit().catch(err => {
  console.error('Preflight audit failed:', err);
  process.exit(1);
});
