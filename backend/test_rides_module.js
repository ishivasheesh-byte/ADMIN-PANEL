require('dotenv').config();
const axios = require('axios');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('./src/config/pg');

async function testRidesModule() {
  console.log('=== TESTING RIDES / OPERATIONS MODULE ===');

  const token = jwt.sign(
    { id: 'cmtt45i5h0053jgsiqehqdjjb', email: 'admin@test.invalid', role: 'super_admin', permissions: ['rides.read', 'rides.update', 'rides.cancel', 'rides.create'], jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const client = axios.create({ baseURL: 'http://localhost:5000/api', headers: { Authorization: 'Bearer ' + token }, validateStatus: () => true });

  // 1. List
  let res = await client.get('/rides?page=1&limit=5');
  console.log('1. List rides:', res.status, 'Count:', res.data.data?.length, 'Pagination:', res.data.pagination);

  // 2. Stats
  res = await client.get('/rides/stats');
  console.log('2. Ride stats:', res.status, res.data.data);

  // 3. Live Rides
  res = await client.get('/rides/live');
  console.log('3. Live rides:', res.status, 'Count:', res.data.data?.length);

  // 4. Ride Requests
  res = await client.get('/rides/requests');
  console.log('4. Ride requests:', res.status, 'Count:', res.data.data?.length);

  // 5. Ride History
  res = await client.get('/ride-history?page=1&limit=5');
  console.log('5. Ride history:', res.status, 'Count:', res.data.data?.length, 'Pagination:', res.data.pagination);

  // 6. Ride Detail
  const rideId = (await query('SELECT id FROM rides LIMIT 1')).rows[0]?.id;
  if (rideId) {
    res = await client.get('/rides/' + rideId);
    console.log('6. Ride detail:', res.status, 'Ride #:', res.data.data?.rideNumber, 'Status:', res.data.data?.status, 'Fare:', res.data.data?.estimatedFare);
  }

  process.exit(0);
}

testRidesModule().catch(err => {
  console.error(err);
  process.exit(1);
});
