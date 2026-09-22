const axios = require('axios');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('./src/config/database');

async function auditLiveEndpoints() {
  console.log('=== STARTING LIVE ENDPOINT AUDIT AGAINST RUNNING BACKEND ===\n');

  const admin = await prisma.admin.findFirst({
    where: { role: { name: 'super_admin' }, isActive: true },
    include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
  });

  const token = jwt.sign(
    { id: admin.id, email: admin.email, role: 'super_admin', permissions: admin.role.rolePermissions.map(rp => rp.permission.name), jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const client = axios.create({
    baseURL: 'http://localhost:5000/api',
    headers: { Authorization: `Bearer ${token}` },
    validateStatus: () => true,
    timeout: 5000,
  });

  const frontendApis = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'frontend_apis.json'), 'utf8'));

  const results = [];
  const notFound404 = [];
  const serverError500 = [];
  const working = [];

  // Sample ID substitutions for parameterized routes
  const sampleParams = {
    ':id': '1',
    ':driverId': '1',
    ':customerId': '1',
    ':rideId': '1',
    ':documentId': '1',
    ':parcelId': '1',
    ':accountId': '1',
    ':vehicleType': 'bike',
  };

  for (const item of frontendApis) {
    let url = item.endpoint;
    // Replace URL parameters like /customers/${id} or /drivers/:id with sample values
    url = url.replace(/\$\{[^}]+\}/g, '1');
    url = url.replace(/:[a-zA-Z0-9_]+/g, '1');

    try {
      let res;
      if (item.method === 'GET') {
        res = await client.get(url);
      } else if (item.method === 'POST') {
        // Send a dummy body
        res = await client.post(url, {});
      } else if (item.method === 'PUT') {
        res = await client.put(url, {});
      } else if (item.method === 'PATCH') {
        res = await client.patch(url, {});
      } else if (item.method === 'DELETE') {
        // Skip destructive deletes during discovery
        res = { status: 999, data: 'SKIPPED_DELETE' };
      }

      const entry = {
        originalEndpoint: item.endpoint,
        testedUrl: url,
        method: item.method,
        file: item.file,
        status: res.status,
        responseSnippet: typeof res.data === 'object' ? JSON.stringify(res.data).slice(0, 150) : String(res.data).slice(0, 150),
      };

      results.push(entry);

      if (res.status === 404) {
        notFound404.push(entry);
        console.log(`[404 NOT FOUND] ${item.method} ${url} (from ${item.file})`);
      } else if (res.status === 500) {
        serverError500.push(entry);
        console.log(`[500 SERVER ERROR] ${item.method} ${url} (from ${item.file}): ${entry.responseSnippet}`);
      } else {
        working.push(entry);
      }
    } catch (err) {
      console.log(`[NET ERROR] ${item.method} ${url}: ${err.message}`);
    }
  }

  console.log('\n=== AUDIT SUMMARY ===');
  console.log(`Total Tested: ${results.length}`);
  console.log(`Working / Handled (200, 400, 422, etc): ${working.length}`);
  console.log(`404 Not Found (Missing/Mismatched Route): ${notFound404.length}`);
  console.log(`500 Internal Server Errors: ${serverError500.length}`);

  fs.writeFileSync(path.resolve(__dirname, 'endpoint_audit_live.json'), JSON.stringify({
    summary: {
      total: results.length,
      working: working.length,
      notFound404Count: notFound404.length,
      serverError500Count: serverError500.length,
    },
    notFound404,
    serverError500,
    allResults: results
  }, null, 2));

  console.log('Saved to backend/endpoint_audit_live.json');
  await prisma.$disconnect();
  process.exit(0);
}

auditLiveEndpoints().catch(err => {
  console.error(err);
  process.exit(1);
});
