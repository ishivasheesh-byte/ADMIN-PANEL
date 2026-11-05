const assert = require('node:assert/strict');
const test = require('node:test');
const http = require('node:http');
const Module = require('node:module');
const path = require('node:path');
const express = require('express');

const calls = [];
const controller = new Proxy({}, {
  get: (_, name) => async (req, res) => {
    calls.push({ name, method: req.method, id: req.params.id, message: req.body?.message });
    res.json({ success: true, handler: name });
  },
});
const auth = {
  authenticate: (req, res, next) => {
    const header = req.headers.authorization;
    if (!header) return res.status(401).json({ success: false });
    req.admin = { id: 'support-agent-7', role: 'support_executive', permissions: header.split(',').slice(1) };
    next();
  },
  authorizePermission: (...required) => (req, res, next) => {
    if (!required.some((permission) => req.admin.permissions.includes(permission))) return res.status(403).json({ success: false });
    next();
  },
};
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (parent?.filename.endsWith(`${path.sep}routes${path.sep}adminChat.js`)) {
    if (request === '../controllers/chatController') return controller;
    if (request === '../middleware/auth') return auth;
  }
  return originalLoad(request, parent, isMain);
};
const router = require('./src/routes/adminChat');
Module._load = originalLoad;

const app = express();
app.use(express.json());
app.use('/api/admin/chat', router);
let server;
let base;

function request(method, path, permissions, payload) {
  return new Promise((resolve, reject) => {
    const body = payload === undefined ? undefined : JSON.stringify(payload);
    const req = http.request(`${base}${path}`, {
      method,
      headers: {
        ...(permissions ? { authorization: `Bearer,${permissions}` } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
    }, (res) => {
      let text = '';
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(text) }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test.before(async () => {
  server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test('support agent can access all five chat routes while unauthenticated and unrelated roles are blocked', async () => {
  const id = '7f9b6a21-31d8-46a8-b32e-fb2938dd9d61';
  const routes = [
    ['GET', '/conversations', 'support.read', 'getConversations'],
    ['GET', `/${id}/history`, 'support.read', 'getHistory'],
    ['POST', `/${id}/assign`, 'support.update', 'assignConversation'],
    ['POST', `/${id}/message`, 'support.reply', 'sendMessage'],
    ['POST', `/${id}/close`, 'support.update', 'closeConversation'],
  ];
  for (const [method, route, permission, handler] of routes) {
    assert.equal((await request(method, `/api/admin/chat${route}`)).status, 401, route);
    assert.equal((await request(method, `/api/admin/chat${route}`, 'drivers.read')).status, 403, route);
    const payload = method === 'POST' && route.endsWith('/message') ? { message: 'Hello from support' } : undefined;
    const response = await request(method, `/api/admin/chat${route}`, permission, payload);
    assert.equal(response.status, 200, route);
    assert.equal(response.body.handler, handler, route);
  }
  assert.deepEqual(calls.map((call) => call.name), routes.map((route) => route[3]));
  assert.equal(calls[3].message, 'Hello from support');
});

test('chat IDs and replies are validated before reaching the controller', async () => {
  assert.equal((await request('GET', '/api/admin/chat/not-a-uuid/history', 'support.read')).status, 400);
  assert.equal((await request('POST', '/api/admin/chat/7f9b6a21-31d8-46a8-b32e-fb2938dd9d61/message', 'support.reply', { message: '  ' })).status, 400);
  assert.equal(calls.length, 5);
});
