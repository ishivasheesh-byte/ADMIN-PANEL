const assert = require('node:assert/strict');
const test = require('node:test');
const http = require('node:http');
const Module = require('node:module');
const path = require('node:path');
const express = require('express');

const calls = [];
const controller = new Proxy({}, {
  get: (_, name) => async (req, res) => {
    calls.push({ name, method: req.method, path: req.path });
    res.status(req.method === 'POST' ? 201 : 200).json({ success: true, handler: name });
  },
});
const auth = {
  authenticate: (req, res, next) => {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ success: false });
    req.admin = { id: 'admin-1', permissions: token.replace('Bearer ', '').split(',') };
    next();
  },
  authorizePermission: (...required) => (req, res, next) => {
    if (!required.some((permission) => req.admin.permissions.includes(permission))) {
      return res.status(403).json({ success: false, message: 'forbidden' });
    }
    next();
  },
  logActivity: async () => {},
};

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (parent && parent.filename.endsWith(`${path.sep}routes${path.sep}coins.js`)) {
    if (request === '../controllers/coinsController') return controller;
    if (request === '../middleware/auth') return auth;
  }
  return originalLoad(request, parent, isMain);
};
const router = require('./src/routes/coins');
Module._load = originalLoad;

const app = express();
app.use(express.json());
app.use('/api/coins', router);
let server;
let base;

function request(method, path, permission, payload) {
  return new Promise((resolve, reject) => {
    const body = payload === undefined ? undefined : JSON.stringify(payload);
    const req = http.request(`${base}${path}`, {
      method,
      headers: {
        ...(permission ? { authorization: `Bearer ${permission}` } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        let parsed = body;
        try { parsed = JSON.parse(body); } catch {}
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

test.before(async () => {
  server = await new Promise((resolve) => {
    const value = app.listen(0, '127.0.0.1', () => resolve(value));
  });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const readRoutes = [
  ['/dashboard', 'dashboard'], ['/accounts', 'accounts'], ['/accounts/customer', 'customerAccounts'],
  ['/accounts/driver', 'driverAccounts'], ['/accounts/a1', 'accountDetail'],
  ['/accounts/a1/ledger', 'accountLedger'], ['/ledger', 'ledger'], ['/rules', 'rules'],
  ['/levels', 'levels'], ['/rewards', 'rewards'], ['/redemptions', 'redemptions'],
  ['/reward-events', 'rewardEvents'], ['/fraud', 'fraudFlags'], ['/adjustments', 'adjustments'],
  ['/match-rewards', 'matchRewards'], ['/analytics', 'analytics'],
];

test('every Coins GET route is authenticated and requires coins.read', async () => {
  for (const [path, handler] of readRoutes) {
    assert.equal((await request('GET', `/api/coins${path}`)).status, 401, path);
    assert.equal((await request('GET', `/api/coins${path}`, 'other.permission')).status, 403, path);
    const response = await request('GET', `/api/coins${path}`, 'coins.read');
    assert.equal(response.status, 200, path);
    assert.equal(response.body.handler, handler, path);
  }
});

const managementRoutes = [
  ['POST', '/levels', 'coins.levels', 'createLevel'], ['PATCH', '/levels/a1', 'coins.levels', 'updateLevel'],
  ['POST', '/rules', 'coins.rules', 'createRule'], ['PATCH', '/rules/a1', 'coins.rules', 'updateRule'],
  ['PATCH', '/rules/a1/toggle', 'coins.rules', 'toggleRule'],
  ['POST', '/rewards', 'coins.rewards', 'createReward'], ['PATCH', '/rewards/a1', 'coins.rewards', 'updateReward'],
  ['PATCH', '/redemptions/a1/status', 'coins.redemptions', 'updateRedemptionStatus'],
  ['POST', '/adjustments', 'coins.adjust', 'adjust'],
  ['POST', '/fraud/f1/action', 'coins.fraud', 'fraudAction'],
];

test('management routes enforce their resource-specific permissions', async () => {
  for (const [method, path, permission, handler] of managementRoutes) {
    assert.equal((await request(method, `/api/coins${path}`)).status, 401, path);
    assert.equal((await request(method, `/api/coins${path}`, 'other.permission')).status, 403, path);
    const response = await request(method, `/api/coins${path}`, permission);
    assert.equal(response.status, method === 'POST' ? 201 : 200, path);
    assert.equal(response.body.handler, handler, path);
  }
});

test('admin credit requires coins.adjust while ledger mutation endpoints stay private', async () => {
  assert.equal((await request('POST', '/api/coins/credit')).status, 401);
  assert.equal((await request('POST', '/api/coins/credit', 'coins.read')).status, 403);
  const credit = await request('POST', '/api/coins/credit', 'coins.adjust', {
    phone: '9876543210', coins: 5, reason: 'Route test', reference_id: 'test-credit-1',
  });
  assert.equal(credit.status, 201);
  assert.equal(credit.body.handler, 'creditCoins');

  for (const path of ['/debit', '/redeem', '/reverse', '/expire', '/ledger']) {
    assert.equal((await request('POST', `/api/coins${path}`, 'coins.read')).status, 404, path);
  }
});
