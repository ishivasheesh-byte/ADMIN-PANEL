const { query } = require('../backend/src/config/pg');

async function main() {
  const perms = await query(`SELECT * FROM permissions WHERE module = 'parcels' ORDER BY name`);
  console.log('PARCEL PERMISSIONS IN DB:');
  console.table(perms.rows);

  const rolePerms = await query(`
    SELECT r.name as role, p.name as permission 
    FROM role_permissions map 
    JOIN roles r ON r.id = map.role_id 
    JOIN permissions p ON p.id = map.permission_id 
    WHERE p.module = 'parcels' 
    ORDER BY r.name, p.name
  `);
  console.log('ROLE PARCEL PERMISSIONS IN DB:');
  console.table(rolePerms.rows);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
