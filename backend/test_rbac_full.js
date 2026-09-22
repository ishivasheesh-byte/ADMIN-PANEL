const axios = require('axios');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('./src/config/database');

async function testRBAC() {
  console.log('=== STARTING RBAC ENDPOINT AUDIT ACROSS ALL 7 ROLES ===\n');

  const roles = await prisma.role.findMany({
    include: { rolePermissions: { include: { permission: true } } },
  });

  const tokens = {};
  for (const r of roles) {
    let admin = await prisma.admin.findFirst({
      where: { roleId: r.id, isActive: true },
    });
    if (!admin) {
      const hash = await bcrypt.hash('TestAdmin@123', 10);
      admin = await prisma.admin.create({
        data: {
          email: `test_${r.name}@torkk.in`,
          passwordHash: hash,
          name: `Test ${r.name}`,
          roleId: r.id,
          isActive: true,
        },
      });
      console.log(`Created test admin for role ${r.name}: ${admin.email}`);
    }

    const perms = r.rolePermissions.map(rp => rp.permission.name);
    tokens[r.name] = jwt.sign(
      { id: admin.id, email: admin.email, role: r.name, permissions: perms, jti: crypto.randomUUID() },
      process.env.JWT_SECRET,
      { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
    );
  }

  const client = axios.create({ baseURL: 'http://localhost:5000/api', validateStatus: () => true });

  const testMatrix = [
    { url: '/analytics/dashboard', method: 'get', desc: 'Analytics Dashboard (analytics.read)', allowed: ['super_admin', 'operations_manager', 'finance', 'analytics_viewer'] },
    { url: '/customers?page=1&limit=1', method: 'get', desc: 'Customers List (customers.read)', allowed: ['super_admin', 'operations_manager', 'support_executive', 'safety_team'] },
    { url: '/drivers?page=1&limit=1', method: 'get', desc: 'Drivers List (drivers.read)', allowed: ['super_admin', 'operations_manager', 'support_executive', 'kyc_verifier', 'safety_team'] },
    { url: '/verification', method: 'get', desc: 'KYC List (kyc.read)', allowed: ['super_admin', 'operations_manager', 'support_executive', 'kyc_verifier'] },
    { url: '/rides?page=1&limit=1', method: 'get', desc: 'Rides List (rides.read)', allowed: ['super_admin', 'operations_manager', 'support_executive', 'finance', 'safety_team'] },
    { url: '/sos', method: 'get', desc: 'SOS Alerts (sos.manage)', allowed: ['super_admin', 'operations_manager', 'safety_team'] },
    { url: '/payments?page=1&limit=1', method: 'get', desc: 'Payments List (payments.read)', allowed: ['super_admin', 'operations_manager', 'support_executive', 'finance'] },
    { url: '/wallet?page=1&limit=1', method: 'get', desc: 'Driver Wallet (wallet.read)', allowed: ['super_admin', 'finance'] },
    { url: '/coins/dashboard', method: 'get', desc: 'Coins Dashboard (coins.read)', allowed: ['super_admin', 'operations_manager', 'finance', 'analytics_viewer'] },
    { url: '/coins/accounts', method: 'get', desc: 'Coins Accounts (coins.read)', allowed: ['super_admin', 'operations_manager', 'finance', 'analytics_viewer'] },
    { url: '/coins/adjustments', method: 'post', desc: 'Coins Adjust Mutation (coins.adjust)', allowed: ['super_admin', 'operations_manager'], body: { accountId: '1', amount: 10, reason: 'test' } },
    { url: '/parcels/dashboard', method: 'get', desc: 'Parcels Dashboard (parcels.read)', allowed: ['super_admin'] },
    { url: '/admin/admins', method: 'get', desc: 'Admin Management (admins.read)', allowed: ['super_admin'] },
    { url: '/admin/roles', method: 'get', desc: 'Roles Management (roles.read)', allowed: ['super_admin'] },
    { url: '/settings', method: 'get', desc: 'System Settings (settings.read)', allowed: ['super_admin'] },
    { url: '/coupons', method: 'get', desc: 'Coupons (coupons.read)', allowed: ['super_admin', 'operations_manager', 'finance'] },
    { url: '/subscriptions/plans', method: 'get', desc: 'Subscription Plans (subscriptions.read)', allowed: ['super_admin', 'operations_manager'] },
  ];

  let totalChecks = 0;
  let passedChecks = 0;
  let failedChecks = [];

  for (const t of testMatrix) {
    console.log(`\nTesting: ${t.desc} [${t.method.toUpperCase()} ${t.url}]`);
    for (const [roleName, token] of Object.entries(tokens)) {
      totalChecks++;
      const shouldAllow = t.allowed.includes(roleName);
      const headers = { Authorization: 'Bearer ' + token };
      let res;
      if (t.method === 'get') {
        res = await client.get(t.url, { headers });
      } else {
        res = await client.post(t.url, t.body || {}, { headers });
      }

      const isAllowed = res.status !== 403 && res.status !== 401;
      const pass = (shouldAllow && isAllowed) || (!shouldAllow && res.status === 403);
      if (pass) {
        passedChecks++;
        console.log(`  [OK] Role: ${roleName.padEnd(20)} -> ${res.status} (${shouldAllow ? 'ALLOWED' : 'FORBIDDEN 403'})`);
      } else {
        failedChecks.push({
          endpoint: t.url,
          role: roleName,
          expectedAllowed: shouldAllow,
          actualStatus: res.status,
          responseBody: res.data,
        });
        console.log(`  [MISMATCH] Role: ${roleName.padEnd(20)} -> Expected ${shouldAllow ? 'ALLOW (2xx/4xx business)' : '403 Forbidden'}, got ${res.status}`);
      }
    }
  }

  console.log(`\n======================================================`);
  console.log(`RBAC AUDIT SUMMARY: ${passedChecks} / ${totalChecks} CHECKS PASSED`);
  console.log(`======================================================`);
  if (failedChecks.length > 0) {
    console.log('FAILURES:');
    console.log(JSON.stringify(failedChecks, null, 2));
  }

  await prisma.$disconnect();
  process.exit(failedChecks.length > 0 ? 1 : 0);
}

testRBAC().catch(err => {
  console.error(err);
  process.exit(1);
});
