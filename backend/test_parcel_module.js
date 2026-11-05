require('dotenv').config();
const axios = require('axios');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

async function testParcels() {
  console.log('=== TESTING PARCEL MANAGEMENT MODULE ===');

  const token = jwt.sign(
    { id: 'cmtt45i5h0053jgsiqehqdjjb', email: 'admin@test.invalid', role: 'super_admin', permissions: ['parcels.read', 'parcels.pricing', 'parcels.categories', 'parcels.disputes', 'parcels.reports', 'parcels.create'], jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const client = axios.create({ baseURL: 'http://localhost:5000/api/parcels', headers: { Authorization: 'Bearer ' + token }, validateStatus: () => true });

  const endpoints = [
    '/dashboard',
    '/',
    '/categories',
    '/pricing',
    '/restrictions',
    '/disputes',
    '/reports/financial',
    '/reports/performance',
    '/reports/operational',
  ];

  for (const ep of endpoints) {
    const res = await client.get(ep);
    const count = Array.isArray(res.data.data) ? ` (${res.data.data.length} items)` : (res.data.data ? ' (data obj)' : '');
    console.log(`GET /api/parcels${ep.padEnd(25)}: ${res.status} ${res.data.success ? 'OK' : 'FAIL'}${count}`);
  }

  process.exit(0);
}

testParcels().catch(err => {
  console.error(err);
  process.exit(1);
});
