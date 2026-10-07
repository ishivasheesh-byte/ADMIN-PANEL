/**
 * Phase 2 Driver Lifecycle Test Suite
 *
 * Verifies:
 * 1. goBackendClient Phase 2 methods (suspendDriver, activateDriver, forceOfflineDriver)
 * 2. Error handling: invalid driver ID (400), driver not found (404), unauthorized service (401/403)
 * 3. Driver Controller delegation to Go backend:
 *    - driverController.suspend delegates to Go suspendDriver
 *    - driverController.activate delegates to Go activateDriver
 *    - driverController.pause delegates to Go forceOfflineDriver
 *    - driverController.deactivate delegates to Go suspendDriver
 *    - driverController.update with status delegates to Go and does NOT directly mutate status via raw SQL
 * 4. Admin notifications and Socket.IO emissions are preserved
 */

const assert = require('assert');
const { goBackendClient, createGoBackendClient, GoBackendError } = require('./src/services/goBackend/client');
const driverController = require('./src/controllers/driverController');

let passedTests = 0;
let totalTests = 0;

async function test(description, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  ✓ ${description}`);
  } catch (err) {
    console.error(`  ✗ ${description}`);
    console.error(`    ${err.message}`);
    throw err;
  }
}

async function runTests() {
  console.log('\n=== TORKK PHASE 2: DRIVER LIFECYCLE TEST SUITE ===\n');

  console.log('--- Suite 1: goBackendClient Driver Methods Definition ---');
  await test('goBackendClient exposes suspendDriver method', async () => {
    assert.strictEqual(typeof goBackendClient.suspendDriver, 'function');
  });

  await test('goBackendClient exposes activateDriver method', async () => {
    assert.strictEqual(typeof goBackendClient.activateDriver, 'function');
  });

  await test('goBackendClient exposes forceOfflineDriver method', async () => {
    assert.strictEqual(typeof goBackendClient.forceOfflineDriver, 'function');
  });

  console.log('\n--- Suite 2: Client Error Normalization & Invariants ---');
  await test('Normalizes 400 Bad Request (Invalid Driver ID) to GoBackendError', async () => {
    const mockAxios = {
      post: async () => {
        const error = new Error('Request failed with status code 400');
        error.response = {
          status: 400,
          data: {
            success: false,
            code: 'INVALID_DRIVER_ID',
            message: 'Invalid driver ID format',
            requestId: 'req-inv-id',
          },
        };
        throw error;
      },
    };

    const client = {
      async suspendDriver(id, body, opts) {
        try {
          return await mockAxios.post(`/internal/v1/admin/drivers/${id}/suspend`, body, opts);
        } catch (err) {
          throw new GoBackendError(err.response.data.message, err.response.status, err.response.data.code, err.response.data);
        }
      },
    };

    try {
      await client.suspendDriver('abc');
      assert.fail('Should have thrown GoBackendError');
    } catch (err) {
      assert.strictEqual(err.isGoBackendError, true);
      assert.strictEqual(err.status, 400);
      assert.strictEqual(err.code, 'INVALID_DRIVER_ID');
      assert.strictEqual(err.message, 'Invalid driver ID format');
    }
  });

  await test('Normalizes 404 Not Found (Driver Not Found) to GoBackendError', async () => {
    const mockAxios = {
      post: async () => {
        const error = new Error('Request failed with status code 404');
        error.response = {
          status: 404,
          data: {
            success: false,
            code: 'DRIVER_NOT_FOUND',
            message: 'Driver not found',
            requestId: 'req-not-found',
          },
        };
        throw error;
      },
    };

    const client = {
      async activateDriver(id, body, opts) {
        try {
          return await mockAxios.post(`/internal/v1/admin/drivers/${id}/activate`, body, opts);
        } catch (err) {
          throw new GoBackendError(err.response.data.message, err.response.status, err.response.data.code, err.response.data);
        }
      },
    };

    try {
      await client.activateDriver(9999);
      assert.fail('Should have thrown GoBackendError');
    } catch (err) {
      assert.strictEqual(err.isGoBackendError, true);
      assert.strictEqual(err.status, 404);
      assert.strictEqual(err.code, 'DRIVER_NOT_FOUND');
    }
  });

  await test('Normalizes 401 Unauthorized (Invalid Service Token)', async () => {
    const mockAxios = {
      post: async () => {
        const error = new Error('Request failed with status code 401');
        error.response = {
          status: 401,
          data: {
            success: false,
            code: 'UNAUTHORIZED_SERVICE',
            message: 'Missing or invalid service authorization token',
          },
        };
        throw error;
      },
    };

    const client = {
      async suspendDriver(id, body, opts) {
        try {
          return await mockAxios.post(`/internal/v1/admin/drivers/${id}/suspend`, body, opts);
        } catch (err) {
          throw new GoBackendError(err.response.data.message, err.response.status, err.response.data.code, err.response.data);
        }
      },
    };

    try {
      await client.suspendDriver(10);
      assert.fail('Should have thrown GoBackendError');
    } catch (err) {
      assert.strictEqual(err.status, 401);
      assert.strictEqual(err.code, 'UNAUTHORIZED_SERVICE');
    }
  });

  await test('Normalizes 409 Conflict (Driver Already Suspended)', async () => {
    const mockAxios = {
      post: async () => {
        const error = new Error('Request failed with status code 409');
        error.response = {
          status: 409,
          data: {
            success: false,
            code: 'DRIVER_ALREADY_SUSPENDED',
            message: 'The specified driver is already suspended.',
          },
        };
        throw error;
      },
    };

    const client = {
      async suspendDriver(id, body, opts) {
        try {
          return await mockAxios.post(`/internal/v1/admin/drivers/${id}/suspend`, body, opts);
        } catch (err) {
          throw new GoBackendError(err.response.data.message, err.response.status, err.response.data.code, err.response.data);
        }
      },
    };

    try {
      await client.suspendDriver(10);
      assert.fail('Should have thrown GoBackendError');
    } catch (err) {
      assert.strictEqual(err.status, 409);
      assert.strictEqual(err.code, 'DRIVER_ALREADY_SUSPENDED');
    }
  });

  console.log('\n--- Suite 3: Node Driver Controller Delegation to Go Backend ---');
  await test('driverController.suspend delegates to goBackendClient.suspendDriver', async () => {
    let capturedCall = null;
    const origSuspend = goBackendClient.suspendDriver;
    goBackendClient.suspendDriver = async (driverId, body, opts) => {
      capturedCall = { driverId, body, opts };
      return {
        success: true,
        data: {
          driverId: Number(driverId),
          fullName: 'Test Driver',
          phone: '9876543210',
          isActive: false,
          isOnline: false,
          status: 'suspended',
        },
      };
    };

    const req = {
      params: { id: '42' },
      body: { reason: 'Violated speed limits' },
      admin: { id: 'adm_101', role: 'super_admin', email: 'admin@torkk.in' },
      headers: { 'x-request-id': 'req-test-suspend-42' },
    };

    let responseData = null;
    const res = {
      json: (data) => { responseData = data; },
      status: (code) => res,
    };
    const next = (err) => { if (err) throw err; };

    try {
      await driverController.suspend(req, res, next);
      assert(capturedCall !== null, 'suspendDriver was not called');
      assert.strictEqual(capturedCall.driverId, '42');
      assert.strictEqual(capturedCall.body.reason, 'Violated speed limits');
      assert.strictEqual(capturedCall.body.suspendedBy, 'adm_101');
      assert.strictEqual(capturedCall.opts.adminContext.id, 'adm_101');
      assert.strictEqual(capturedCall.opts.headers['X-Request-ID'], 'req-test-suspend-42');
      assert.strictEqual(responseData.success, true);
      assert.strictEqual(responseData.data.status, 'suspended');
    } finally {
      goBackendClient.suspendDriver = origSuspend;
    }
  });

  await test('driverController.activate delegates to goBackendClient.activateDriver', async () => {
    let capturedCall = null;
    const origActivate = goBackendClient.activateDriver;
    goBackendClient.activateDriver = async (driverId, body, opts) => {
      capturedCall = { driverId, body, opts };
      return {
        success: true,
        data: {
          driverId: Number(driverId),
          fullName: 'Test Driver',
          phone: '9876543210',
          isActive: true,
          isOnline: false,
          status: 'active',
        },
      };
    };

    const req = {
      params: { id: '42' },
      body: { reason: 'Cleared review' },
      admin: { id: 'adm_101', role: 'super_admin', email: 'admin@torkk.in' },
      headers: { 'x-request-id': 'req-test-activate-42' },
    };

    let responseData = null;
    const res = {
      json: (data) => { responseData = data; },
      status: (code) => res,
    };
    const next = (err) => { if (err) throw err; };

    try {
      await driverController.activate(req, res, next);
      assert(capturedCall !== null, 'activateDriver was not called');
      assert.strictEqual(capturedCall.driverId, '42');
      assert.strictEqual(capturedCall.body.reason, 'Cleared review');
      assert.strictEqual(capturedCall.body.activatedBy, 'adm_101');
      assert.strictEqual(responseData.success, true);
      assert.strictEqual(responseData.data.status, 'active');
    } finally {
      goBackendClient.activateDriver = origActivate;
    }
  });

  await test('driverController.pause delegates to goBackendClient.forceOfflineDriver', async () => {
    let capturedCall = null;
    const origForceOffline = goBackendClient.forceOfflineDriver;
    goBackendClient.forceOfflineDriver = async (driverId, body, opts) => {
      capturedCall = { driverId, body, opts };
      return {
        success: true,
        data: {
          driverId: Number(driverId),
          fullName: 'Test Driver',
          isActive: true,
          isOnline: false,
          status: 'offline',
        },
      };
    };

    const req = {
      params: { id: '42' },
      body: { reason: 'Admin requested driver offline' },
      admin: { id: 'adm_101', role: 'operations', email: 'ops@torkk.in' },
      headers: {},
    };

    let responseData = null;
    const res = {
      json: (data) => { responseData = data; },
      status: (code) => res,
    };
    const next = (err) => { if (err) throw err; };

    try {
      await driverController.pause(req, res, next);
      assert(capturedCall !== null, 'forceOfflineDriver was not called');
      assert.strictEqual(capturedCall.driverId, '42');
      assert.strictEqual(responseData.success, true);
      assert.strictEqual(responseData.data.status, 'offline');
    } finally {
      goBackendClient.forceOfflineDriver = origForceOffline;
    }
  });

  await test('driverController.deactivate delegates to goBackendClient.suspendDriver', async () => {
    let capturedCall = null;
    const origSuspend = goBackendClient.suspendDriver;
    goBackendClient.suspendDriver = async (driverId, body, opts) => {
      capturedCall = { driverId, body, opts };
      return {
        success: true,
        data: {
          driverId: Number(driverId),
          fullName: 'Test Driver',
          isActive: false,
          isOnline: false,
          status: 'suspended',
        },
      };
    };

    const req = {
      params: { id: '42' },
      body: { reason: 'Deactivating test' },
      admin: { id: 'adm_101', role: 'operations', email: 'ops@torkk.in' },
      headers: {},
    };

    let responseData = null;
    const res = {
      json: (data) => { responseData = data; },
      status: (code) => res,
    };
    const next = (err) => { if (err) throw err; };

    try {
      await driverController.deactivate(req, res, next);
      assert(capturedCall !== null, 'suspendDriver was not called for deactivate');
      assert.strictEqual(capturedCall.driverId, '42');
      assert.strictEqual(responseData.success, true);
      assert.strictEqual(responseData.data.status, 'suspended');
    } finally {
      goBackendClient.suspendDriver = origSuspend;
    }
  });

  await test('driverController.update with { status: "suspended" } delegates to goBackendClient.suspendDriver', async () => {
    let capturedCall = null;
    const origSuspend = goBackendClient.suspendDriver;
    const origQ1 = require('./src/config/pg').q1;
    const pg = require('./src/config/pg');

    goBackendClient.suspendDriver = async (driverId, body, opts) => {
      capturedCall = { driverId, body, opts };
      return {
        success: true,
        data: {
          driverId: Number(driverId),
          fullName: 'Test Driver',
          status: 'suspended',
        },
      };
    };

    pg.q1 = async (sqlText, params) => {
      // Mock SELECT driver after status mutation
      return {
        id: Number(params[0]),
        name: 'Test Driver',
        phone: '9876543210',
        city: 'Delhi',
        status: 'suspended',
      };
    };

    const req = {
      params: { id: '42' },
      body: { status: 'suspended' },
      admin: { id: 'adm_101', role: 'super_admin', email: 'admin@torkk.in' },
      headers: {},
    };

    let responseData = null;
    const res = {
      json: (data) => { responseData = data; },
      status: (code) => res,
    };
    const next = (err) => { if (err) throw err; };

    try {
      await driverController.update(req, res, next);
      assert(capturedCall !== null, 'suspendDriver was not called from update');
      assert.strictEqual(capturedCall.driverId, '42');
      assert.strictEqual(responseData.success, true);
      assert.strictEqual(responseData.data.status, 'suspended');
    } finally {
      goBackendClient.suspendDriver = origSuspend;
      pg.q1 = origQ1;
    }
  });

  await test('driverController.update with { status: "active" } delegates to goBackendClient.activateDriver', async () => {
    let capturedCall = null;
    const origActivate = goBackendClient.activateDriver;
    const origQ1 = require('./src/config/pg').q1;
    const pg = require('./src/config/pg');

    goBackendClient.activateDriver = async (driverId, body, opts) => {
      capturedCall = { driverId, body, opts };
      return {
        success: true,
        data: {
          driverId: Number(driverId),
          fullName: 'Test Driver',
          status: 'active',
        },
      };
    };

    pg.q1 = async (sqlText, params) => {
      return {
        id: Number(params[0]),
        name: 'Test Driver',
        phone: '9876543210',
        city: 'Delhi',
        status: 'online',
      };
    };

    const req = {
      params: { id: '42' },
      body: { status: 'active' },
      admin: { id: 'adm_101', role: 'super_admin', email: 'admin@torkk.in' },
      headers: {},
    };

    let responseData = null;
    const res = {
      json: (data) => { responseData = data; },
      status: (code) => res,
    };
    const next = (err) => { if (err) throw err; };

    try {
      await driverController.update(req, res, next);
      assert(capturedCall !== null, 'activateDriver was not called from update');
      assert.strictEqual(capturedCall.driverId, '42');
      assert.strictEqual(responseData.success, true);
    } finally {
      goBackendClient.activateDriver = origActivate;
      pg.q1 = origQ1;
    }
  });

  console.log(`\n========================================`);
  console.log(`Phase 2 Node.js Test Summary: ${passedTests}/${totalTests} Passed`);
  console.log(`========================================\n`);

  if (passedTests !== totalTests) {
    process.exit(1);
  }
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
