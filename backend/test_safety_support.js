require('dotenv').config();
const axios = require('axios');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('./src/config/pg');

async function testSafetySupport() {
  console.log('=== TESTING SAFETY & SUPPORT MODULE ===');

  const token = jwt.sign(
    { id: 'cmtt45i5h0053jgsiqehqdjjb', email: 'admin@test.invalid', role: 'super_admin', permissions: ['sos.manage', 'support.read', 'support.create', 'support.update'], jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const client = axios.create({ baseURL: 'http://localhost:5000/api', headers: { Authorization: 'Bearer ' + token }, validateStatus: () => true });

  // 1. SOS Alerts
  let res = await client.get('/sos');
  console.log('1. SOS alerts list:', res.status, 'Count:', res.data.data?.length);

  // 2. SOS Stats
  res = await client.get('/sos/stats');
  console.log('2. SOS stats:', res.status, res.data.data);

  // 3. Support Tickets List
  res = await client.get('/support');
  console.log('3. Support tickets list:', res.status, 'Count:', res.data.data?.length, 'Pagination:', res.data.pagination);

  // 4. Support Stats
  res = await client.get('/support/stats');
  console.log('4. Support stats:', res.status, res.data.data);

  // 5. Create Ticket
  res = await client.post('/support', {
    subject: 'E2E Audit Test Ticket',
    description: 'Testing ticket creation end-to-end',
    priority: 'medium',
    category: 'general',
    userType: 'customer',
  });
  console.log('5. Create support ticket:', res.status, 'Created ID:', res.data.data?.id);
  const ticketId = res.data.data?.id;

  if (ticketId) {
    // 6. Get Ticket Detail
    res = await client.get('/support/' + ticketId);
    console.log('6. Get support ticket detail:', res.status, 'Subject:', res.data.data?.subject, 'Status:', res.data.data?.status);

    // 7. Update Status
    res = await client.put('/support/' + ticketId + '/status', { status: 'in_progress' });
    console.log('7. Update ticket status:', res.status, res.data.message);

    // 8. Add Response
    res = await client.post('/support/' + ticketId + '/respond', { message: 'We are investigating this issue.' });
    console.log('8. Add response to ticket:', res.status, res.data.message);
  }

  process.exit(0);
}

testSafetySupport().catch(err => {
  console.error(err);
  process.exit(1);
});
