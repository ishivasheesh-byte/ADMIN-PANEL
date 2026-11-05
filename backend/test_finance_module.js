require('dotenv').config();
const axios = require('axios');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

async function testFinance() {
  console.log('=== TESTING FINANCE MODULE ===');

  const token = jwt.sign(
    { id: 'cmtt45i5h0053jgsiqehqdjjb', email: 'admin@test.invalid', role: 'super_admin', permissions: ['payments.read', 'wallet.read', 'subscriptions.read', 'fare.read', 'coupons.read'], jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const client = axios.create({ baseURL: 'http://localhost:5000/api', headers: { Authorization: 'Bearer ' + token }, validateStatus: () => true });

  // 1. Payments List & Stats
  let res = await client.get('/payments?page=1&limit=5');
  console.log('1. Payments list:', res.status, 'Count:', res.data.data?.length, 'Pagination:', res.data.pagination);
  res = await client.get('/payments/stats');
  console.log('   Payments stats:', res.status, res.data.data);

  // 2. Driver Wallet & Stats
  res = await client.get('/wallet?page=1&limit=5');
  console.log('2. Driver wallet list:', res.status, 'Count:', res.data.data?.length, 'Pagination:', res.data.pagination);
  res = await client.get('/driver-wallet/stats');
  console.log('   Driver wallet stats:', res.status, res.data.data);

  // 3. Subscriptions List & Plans
  res = await client.get('/subscriptions?page=1&limit=5');
  console.log('3. Subscriptions list:', res.status, 'Count:', res.data.data?.length);
  res = await client.get('/subscriptions/plans');
  console.log('   Subscription plans:', res.status, 'Count:', res.data.data?.length);

  // 4. Fare Management
  res = await client.get('/admin/fare');
  console.log('4. Fare management config:', res.status, 'Vehicles configured:', res.data.data?.pricing?.length || Object.keys(res.data.data || {}).length);

  // 5. Coupons List & Stats
  res = await client.get('/coupons');
  console.log('5. Coupons list:', res.status, 'Count:', res.data.data?.length);
  res = await client.get('/coupons/stats');
  console.log('   Coupons stats:', res.status, res.data.data);

  process.exit(0);
}

testFinance().catch(err => {
  console.error(err);
  process.exit(1);
});
