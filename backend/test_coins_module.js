require('dotenv').config();
const axios = require('axios');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

async function testCoins() {
  console.log('=== TESTING COINS & REWARDS MODULE ===');

  const token = jwt.sign(
    { id: 'cmtt45i5h0053jgsiqehqdjjb', email: 'admin@test.invalid', role: 'super_admin', permissions: ['coins.read', 'coins.adjust', 'coins.fraud', 'coins.levels', 'coins.redemptions', 'coins.rewards', 'coins.rules'], jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const client = axios.create({ baseURL: 'http://localhost:5000/api/coins', headers: { Authorization: 'Bearer ' + token }, validateStatus: () => true });

  const endpoints = [
    '/dashboard',
    '/accounts',
    '/accounts/customer',
    '/accounts/driver',
    '/ledger',
    '/rules',
    '/levels',
    '/rewards',
    '/redemptions',
    '/fraud',
    '/adjustments',
    '/match-rewards',
    '/analytics',
  ];

  for (const ep of endpoints) {
    const res = await client.get(ep);
    const count = Array.isArray(res.data.data) ? ` (${res.data.data.length} items)` : '';
    console.log(`GET /api/coins${ep.padEnd(20)}: ${res.status} ${res.data.success ? 'OK' : 'FAIL'}${count}`);
  }

  process.exit(0);
}

testCoins().catch(err => {
  console.error(err);
  process.exit(1);
});
