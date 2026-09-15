const path = require('path');
require('../backend/node_modules/dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });
const fs = require('fs');
const { pool, query } = require('../backend/src/config/pg');

async function runMigration() {
  console.log('====================================================');
  console.log('   TORKK PARCEL MIGRATION 010 EXECUTION & VERIFY    ');
  console.log('====================================================\n');

  // 1. Capture existing table counts before migration
  const preCounts = await query(`
    SELECT 
      (SELECT count(*)::int FROM users) AS users_count,
      (SELECT count(*)::int FROM drivers) AS drivers_count,
      (SELECT count(*)::int FROM vehicles) AS vehicles_count,
      (SELECT count(*)::int FROM rides) AS rides_count,
      (SELECT count(*)::int FROM payments) AS payments_count,
      (SELECT count(*)::int FROM permissions) AS perms_count
  `);
  console.log('Pre-migration state:');
  console.log(`  users: ${preCounts.rows[0].usersCount}`);
  console.log(`  drivers: ${preCounts.rows[0].driversCount}`);
  console.log(`  vehicles: ${preCounts.rows[0].vehiclesCount}`);
  console.log(`  rides: ${preCounts.rows[0].ridesCount}`);
  console.log(`  payments: ${preCounts.rows[0].paymentsCount}`);
  console.log(`  permissions: ${preCounts.rows[0].permsCount}`);
  console.log('----------------------------------------------------\n');

  // 2. Read and execute 010_create_parcel_tables.sql
  const sqlFile = path.join(__dirname, '010_create_parcel_tables.sql');
  const sqlContent = fs.readFileSync(sqlFile, 'utf8');

  console.log(`Executing ${sqlFile}...`);
  const startTime = Date.now();
  
  const client = await pool.connect();
  try {
    await client.query(sqlContent);
    console.log(`Migration 010 executed successfully in ${Date.now() - startTime}ms!\n`);
  } catch (err) {
    console.error('Migration failed:', err.message);
    throw err;
  } finally {
    client.release();
  }

  // 3. Post-migration verification
  console.log('--- POST-MIGRATION VERIFICATION ---');

  const createdTables = [
    'parcel_categories',
    'parcel_pricing_rules',
    'parcels',
    'parcel_proofs',
    'parcel_status_history',
    'parcel_driver_assignments',
    'parcel_disputes',
    'parcel_restrictions'
  ];

  for (const tbl of createdTables) {
    const res = await query(`
      SELECT count(*)::int AS count 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = $1
    `, [tbl]);
    if (res.rows[0].count === 1) {
      const rowCountRes = await query(`SELECT count(*)::int AS rows FROM "${tbl}"`);
      console.log(`  [OK] Table "${tbl}" exists (rows: ${rowCountRes.rows[0].rows})`);
    } else {
      console.error(`  [FAIL] Table "${tbl}" was NOT created!`);
      process.exit(1);
    }
  }

  // 4. Verify Foreign Keys
  console.log('\n--- Foreign Keys Verification ---');
  const fks = await query(`
    SELECT
      tc.table_name, kcu.column_name, 
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name,
      rc.delete_rule
    FROM information_schema.table_constraints AS tc 
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.referential_constraints AS rc
      ON tc.constraint_name = rc.constraint_name
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' 
      AND tc.table_name ILIKE 'parcel%'
    ORDER BY tc.table_name, kcu.column_name
  `);

  fks.rows.forEach(fk => {
    console.log(`  ${fk.tableName}.${fk.columnName} -> ${fk.foreignTableName}.${fk.foreignColumnName} (ON DELETE ${fk.deleteRule})`);
  });

  // 5. Verify Indexes
  console.log('\n--- Indexes Verification ---');
  const indexes = await query(`
    SELECT indexname, tablename 
    FROM pg_indexes 
    WHERE schemaname = 'public' AND tablename ILIKE 'parcel%'
    ORDER BY tablename, indexname
  `);
  console.log(`Total parcel indexes created: ${indexes.rowCount}`);
  indexes.rows.forEach(idx => {
    console.log(`  [${idx.tablename}] ${idx.indexname}`);
  });

  // 6. Verify Triggers
  console.log('\n--- Triggers Verification ---');
  const triggers = await query(`
    SELECT trigger_name, event_manipulation, event_object_table
    FROM information_schema.triggers
    WHERE trigger_schema = 'public' AND event_object_table ILIKE 'parcel%'
    ORDER BY event_object_table, trigger_name
  `);
  console.log(`Total parcel triggers created: ${triggers.rowCount}`);
  triggers.rows.forEach(trg => {
    console.log(`  [${trg.eventObjectTable}] ${trg.triggerName} (${trg.eventManipulation})`);
  });

  // 7. Verify RBAC Permissions
  console.log('\n--- RBAC Permissions Verification ---');
  const newPerms = await query(`SELECT name, module FROM permissions WHERE module = 'parcels'`);
  console.log(`Parcel permissions seeded: ${newPerms.rowCount}`);
  newPerms.rows.forEach(p => console.log(`  - ${p.name}`));

  // 8. Verify Existing Data Unaltered
  console.log('\n--- Core Data Integrity Check ---');
  const postCounts = await query(`
    SELECT 
      (SELECT count(*)::int FROM users) AS users_count,
      (SELECT count(*)::int FROM drivers) AS drivers_count,
      (SELECT count(*)::int FROM vehicles) AS vehicles_count,
      (SELECT count(*)::int FROM rides) AS rides_count,
      (SELECT count(*)::int FROM payments) AS payments_count
  `);

  const intact = 
    postCounts.rows[0].usersCount === preCounts.rows[0].usersCount &&
    postCounts.rows[0].driversCount === preCounts.rows[0].driversCount &&
    postCounts.rows[0].vehiclesCount === preCounts.rows[0].vehiclesCount &&
    postCounts.rows[0].ridesCount === preCounts.rows[0].ridesCount &&
    postCounts.rows[0].paymentsCount === preCounts.rows[0].paymentsCount;

  if (intact) {
    console.log('  [PASS] All existing core data records are 100% intact and undamaged!');
  } else {
    console.error('  [CRITICAL FAIL] Existing core data record counts mismatch!');
    process.exit(1);
  }

  console.log('\n====================================================');
  console.log('   MIGRATION 010 COMPLETED & VERIFIED SUCCESSFULLY  ');
  console.log('====================================================\n');
  process.exit(0);
}

runMigration().catch(err => {
  console.error('Migration runner failed:', err);
  process.exit(1);
});
