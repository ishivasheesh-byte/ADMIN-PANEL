const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const axios = require('axios');
const prisma = require('./src/config/database');

async function main() {
  console.log('--- Starting Comprehensive API & Integration Test ---');
  
  // 1. Get an active admin
  const admin = await prisma.admin.findFirst({
    where: { isActive: true },
    include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
  });

  if (!admin) {
    console.error('No active admin found in database');
    process.exit(1);
  }

  console.log(`Found active admin: ${admin.email} (ID: ${admin.id}, Role: ${admin.role?.name})`);

  // 2. Sign a valid JWT
  const token = jwt.sign(
    { id: admin.id, email: admin.email, jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const client = axios.create({
    baseURL: 'http://localhost:5000/api',
    headers: { Authorization: `Bearer ${token}` },
    validateStatus: () => true, // Don't throw on non-2xx
  });

  const tests = [
    { name: 'KYC Stats', method: 'get', url: '/verification/stats', expected: 200 },
    { name: 'KYC Pending (alias)', method: 'get', url: '/verification/pending', expected: 200 },
    { name: 'KYC List (query param)', method: 'get', url: '/verification?status=pending', expected: 200 },
    { name: 'KYC Non-numeric Driver ID (safe 400)', method: 'get', url: '/verification/not-a-number', expected: 400 },
    { name: 'Nearby Drivers (radiusKm param)', method: 'get', url: '/tracking/drivers/nearby?lat=28.6139&lng=77.2090&radiusKm=15', expected: 200 },
    { name: 'Ride Requests', method: 'get', url: '/rides/requests', expected: 200 },
    { name: 'Live Rides', method: 'get', url: '/rides/live', expected: 200 },
    { name: 'Settings Operational Location', method: 'get', url: '/settings', expected: 200 },
    { name: 'Subscription Plans', method: 'get', url: '/subscriptions/plans', expected: 200 },
    { name: 'Subscriptions List', method: 'get', url: '/subscriptions', expected: 200 },
    { name: 'Subscriptions Drivers (alias)', method: 'get', url: '/subscriptions/drivers', expected: 200 },
    { name: 'Admin Notifications Inbox', method: 'get', url: '/admin-notifications', expected: 200 },
    { name: 'Admin Notifications (nested mount)', method: 'get', url: '/admin/notifications', expected: 200 },
    { name: 'Analytics Dashboard', method: 'get', url: '/analytics/dashboard', expected: 200 },
    { name: 'Carbon Emissions ESG', method: 'get', url: '/analytics/carbon-emissions', expected: 200 },
    { name: 'Women Safety Governance', method: 'get', url: '/analytics/women-safety', expected: 200 },
    { name: 'Customers List', method: 'get', url: '/customers?page=1&limit=5', expected: 200 },
    { name: 'Drivers List', method: 'get', url: '/drivers?page=1&limit=5', expected: 200 },
    { name: 'Ride History', method: 'get', url: '/ride-history?page=1&limit=5', expected: 200 },
    { name: 'SOS Alerts', method: 'get', url: '/sos', expected: 200 },
    { name: 'SOS Stats', method: 'get', url: '/sos/stats', expected: 200 },
    { name: 'Driver Wallet Stats', method: 'get', url: '/driver-wallet/stats', expected: 200 },
    { name: 'Driver Wallet Auto-Recharge Settings', method: 'get', url: '/driver-wallet/auto-recharge/settings', expected: 200 },
    { name: 'Payments List', method: 'get', url: '/payments?page=1&limit=5', expected: 200 },
    { name: 'Coupons Management', method: 'get', url: '/coupons', expected: 200 },
    { name: 'Fare Management', method: 'get', url: '/admin/fare', expected: 200 },
    { name: 'Auth /me Profile', method: 'get', url: '/auth/me', expected: 200 },
  ];

  let passed = 0;
  let failed = 0;

  for (const t of tests) {
    try {
      const res = await client[t.method](t.url);
      const isSuccess = res.status === t.expected;
      if (isSuccess) {
        console.log(`[PASS] ${t.name}: ${res.status} OK`);
        passed++;
      } else {
        console.error(`[FAIL] ${t.name}: expected ${t.expected}, got ${res.status} - ${JSON.stringify(res.data)}`);
        failed++;
      }
    } catch (err) {
      console.error(`[ERROR] ${t.name}: ${err.message}`);
      failed++;
    }
  }

  console.log(`\n--- Test Summary: ${passed} passed, ${failed} failed out of ${tests.length} tests ---`);
  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
