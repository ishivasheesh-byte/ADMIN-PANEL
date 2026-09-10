const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const { PERMISSIONS, DEFAULT_ROLES } = require('../config/constants');

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

async function bootstrap() {
  console.log('Bootstrapping RBAC...');

  // 1. Create all permissions
  const permissionRecords = {};
  for (const permName of ALL_PERMISSIONS) {
    const [module] = permName.split('.');
    const existing = await prisma.permission.findUnique({ where: { name: permName } });
    if (existing) {
      permissionRecords[permName] = existing.id;
    } else {
      const created = await prisma.permission.create({
        data: { name: permName, module, description: permName },
      });
      permissionRecords[permName] = created.id;
    }
  }
  console.log(`  Permissions: ${ALL_PERMISSIONS.length} synced`);

  // 2. Create default roles
  for (const [roleName, config] of Object.entries(DEFAULT_ROLES)) {
    let role = await prisma.role.findUnique({ where: { name: roleName } });
    if (!role) {
      role = await prisma.role.create({
        data: { name: roleName, description: config.description, isSystem: config.isSystem },
      });
    }

    // Sync permissions for this role
    const existingPerms = await prisma.rolePermission.findMany({
      where: { roleId: role.id },
      select: { permissionId: true },
    });
    const existingPermIds = new Set(existingPerms.map((p) => p.permissionId));

    let targetPermIds;
    if (config.permissions === '*') {
      targetPermIds = ALL_PERMISSIONS.map((p) => permissionRecords[p]);
    } else {
      targetPermIds = config.permissions.map((p) => permissionRecords[p]).filter(Boolean);
    }

    // Add missing permissions
    const toAdd = targetPermIds.filter((id) => !existingPermIds.has(id));
    if (toAdd.length > 0) {
      await prisma.rolePermission.createMany({
        data: toAdd.map((pid) => ({ roleId: role.id, permissionId: pid })),
      });
    }

    // Remove extra permissions (only if role is not super_admin with '*')
    if (config.permissions !== '*') {
      const targetSet = new Set(targetPermIds);
      const toRemove = [...existingPermIds].filter((id) => !targetSet.has(id));
      if (toRemove.length > 0) {
        await prisma.rolePermission.deleteMany({
          where: { roleId: role.id, permissionId: { in: toRemove } },
        });
      }
    }
  }
  console.log(`  Roles: ${Object.keys(DEFAULT_ROLES).length} synced`);

  // 3. Create super admin from env vars and user fallback credentials
  const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || '').trim();
  const superAdminPassword = (process.env.SUPER_ADMIN_PASSWORD || '').trim();
  const superAdminName = (process.env.SUPER_ADMIN_NAME || 'Super Admin').trim();

  // User-requested credentials
  const fallbackEmail = 'torkk@admin.in';
  const fallbackPassword = 'Torkkwomen@2026#';
  const fallbackName = 'Torkk Admin';

  const superAdminRole = await prisma.role.findUnique({ where: { name: 'super_admin' } });

  const adminConfigs = [];
  if (superAdminEmail && superAdminPassword) {
    adminConfigs.push({ email: superAdminEmail, password: superAdminPassword, name: superAdminName });
  }
  
  // Ensure the user's requested fallback admin is always configured
  if (fallbackEmail !== superAdminEmail) {
    adminConfigs.push({ email: fallbackEmail, password: fallbackPassword, name: fallbackName });
  }

  for (const adminConf of adminConfigs) {
    const existingAdmin = await prisma.admin.findUnique({ where: { email: adminConf.email } });
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(adminConf.password, 12);
      await prisma.admin.create({
        data: {
          email: adminConf.email,
          passwordHash,
          name: adminConf.name,
          roleId: superAdminRole.id,
          isActive: true,
        },
      });
      console.log(`  Admin created: ${adminConf.email}`);
    } else {
      const updates = {};
      const passwordMatches = await bcrypt.compare(adminConf.password, existingAdmin.passwordHash);
      if (!passwordMatches) {
        updates.passwordHash = await bcrypt.hash(adminConf.password, 12);
      }
      if (existingAdmin.name !== adminConf.name && adminConf.email !== fallbackEmail) {
        updates.name = adminConf.name;
      }
      if (Object.keys(updates).length > 0) {
        await prisma.admin.update({ where: { email: adminConf.email }, data: updates });
        console.log(`  Admin synced: ${adminConf.email}${updates.name ? ` (name: ${adminConf.name})` : ''}${updates.passwordHash ? ' (password)' : ''}`);
      } else {
        console.log(`  Admin already exists: ${adminConf.email}`);
      }
    }
  }

  console.log('RBAC bootstrap complete.');
}

module.exports = bootstrap;
