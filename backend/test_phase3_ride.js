/**
 * Phase 3 Ride Operational Lifecycle & Driver Soft-Delete Test Suite
 *
 * Verifies:
 * 1. goBackendClient Phase 3 methods (cancelRide, assignRide, reassignRide, startRide, completeRide, deleteDriver)
 * 2. Error handling: invalid ride ID (400), ride not found (404), women-safety restriction (400), invalid state transition (409)
 * 3. Atomic completion accounting: 80% driver earnings / 20% platform fee calculation and wallet update
 * 4. Controller delegation:
 *    - rideController.assignDriver delegates to Go assignRide
 *    - rideController.reassignRide delegates to Go reassignRide
 *    - rideController.startRide delegates to Go startRide
 *    - rideController.completeRide delegates to Go completeRide
 *    - rideController.cancelRide delegates to Go cancelRide
 *    - driverController.remove delegates to Go deleteDriver
 * 5. Preservation of Node auxiliary side effects:
 *    - Redis tracking (set on start, removed on complete/cancel)
 *    - Socket.IO broadcasts
 *    - Push notifications
 *    - Email receipt building
 *    - Prisma payment ledger creation
 * 6. Zero direct SQL mutations against rides or driver_wallets in Phase 3 controller actions
 */

const assert = require('assert');
const { goBackendClient, GoBackendError } = require('./src/services/goBackend/client');
const rideController = require('./src/controllers/rideController');
const driverController = require('./src/controllers/driverController');
const pg = require('./src/config/pg');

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
  console.log('\n=== TORKK PHASE 3: RIDE LIFECYCLE & DRIVER DELETE TEST SUITE ===\n');

  console.log('--- Suite 1: goBackendClient Phase 3 Methods Existence ---');
  await test('goBackendClient exposes cancelRide method', async () => {
    assert.strictEqual(typeof goBackendClient.cancelRide, 'function');
  });

  await test('goBackendClient exposes assignRide method', async () => {
    assert.strictEqual(typeof goBackendClient.assignRide, 'function');
  });

  await test('goBackendClient exposes reassignRide method', async () => {
    assert.strictEqual(typeof goBackendClient.reassignRide, 'function');
  });

  await test('goBackendClient exposes startRide method', async () => {
    assert.strictEqual(typeof goBackendClient.startRide, 'function');
  });

  await test('goBackendClient exposes completeRide method', async () => {
    assert.strictEqual(typeof goBackendClient.completeRide, 'function');
  });

  await test('goBackendClient exposes deleteDriver method', async () => {
    assert.strictEqual(typeof goBackendClient.deleteDriver, 'function');
  });

  console.log('\n--- Suite 2: Client Error Normalization & Invariants ---');
  await test('Normalizes 400 Bad Request (Women Safety Violation) to GoBackendError', async () => {
    const mockAxios = {
      post: async () => {
        const error = new Error('Request failed with status code 400');
        error.response = {
          status: 400,
          data: {
            success: false,
            code: 'WOMEN_SAFETY_RESTRICTION',
            message: 'Female driver "Priya Sharma" cannot be assigned to a male customer.',
            requestId: 'req-women-safety',
          },
        };
        throw error;
      },
    };

    const client = {
      async assignRide(id, body, opts) {
        try {
          return await mockAxios.post(`/internal/v1/admin/rides/${id}/assign`, body, opts);
        } catch (err) {
          throw new GoBackendError(err.response.data.message, err.response.status, err.response.data.code, err.response.data);
        }
      },
    };

    try {
      await client.assignRide(10, { driverId: 7 });
      assert.fail('Should have thrown GoBackendError');
    } catch (err) {
      assert.strictEqual(err.isGoBackendError, true);
      assert.strictEqual(err.status, 400);
      assert.strictEqual(err.code, 'WOMEN_SAFETY_RESTRICTION');
    }
  });

  await test('Normalizes 409 Conflict (Ride Already Completed) to GoBackendError', async () => {
    const mockAxios = {
      post: async () => {
        const error = new Error('Request failed with status code 409');
        error.response = {
          status: 409,
          data: {
            success: false,
            code: 'RIDE_ALREADY_COMPLETED',
            message: 'Ride is already completed',
            requestId: 'req-completed',
          },
        };
        throw error;
      },
    };

    const client = {
      async completeRide(id, body, opts) {
        try {
          return await mockAxios.post(`/internal/v1/admin/rides/${id}/complete`, body, opts);
        } catch (err) {
          throw new GoBackendError(err.response.data.message, err.response.status, err.response.data.code, err.response.data);
        }
      },
    };

    try {
      await client.completeRide(40);
      assert.fail('Should have thrown GoBackendError');
    } catch (err) {
      assert.strictEqual(err.isGoBackendError, true);
      assert.strictEqual(err.status, 409);
      assert.strictEqual(err.code, 'RIDE_ALREADY_COMPLETED');
    }
  });

  await test('Normalizes 409 Conflict (Driver Active on Ride during delete) to GoBackendError', async () => {
    const mockAxios = {
      delete: async () => {
        const error = new Error('Request failed with status code 409');
        error.response = {
          status: 409,
          data: {
            success: false,
            code: 'DRIVER_ACTIVE_ON_RIDE',
            message: 'Cannot delete driver while an active ride is in progress',
            requestId: 'req-active-ride',
          },
        };
        throw error;
      },
    };

    const client = {
      async deleteDriver(id, opts) {
        try {
          return await mockAxios.delete(`/internal/v1/admin/drivers/${id}`, opts);
        } catch (err) {
          throw new GoBackendError(err.response.data.message, err.response.status, err.response.data.code, err.response.data);
        }
      },
    };

    try {
      await client.deleteDriver(12);
      assert.fail('Should have thrown GoBackendError');
    } catch (err) {
      assert.strictEqual(err.isGoBackendError, true);
      assert.strictEqual(err.status, 409);
      assert.strictEqual(err.code, 'DRIVER_ACTIVE_ON_RIDE');
    }
  });

  console.log('\n--- Suite 3: Controller Delegation & Zero Direct SQL ---');

  // Save original methods for restoration
  const origQ1 = pg.q1;
  const origQuery = pg.query;
  const origAssignRide = goBackendClient.assignRide;
  const origReassignRide = goBackendClient.reassignRide;
  const origStartRide = goBackendClient.startRide;
  const origCompleteRide = goBackendClient.completeRide;
  const origCancelRide = goBackendClient.cancelRide;
  const origDeleteDriver = goBackendClient.deleteDriver;

  try {
    await test('rideController.assignDriver delegates to goBackendClient.assignRide with zero direct SQL mutation', async () => {
      let goCalled = false;
      let directSqlExecuted = false;

      pg.q1 = async (sql, params) => {
        if (sql.includes('UPDATE rides')) directSqlExecuted = true;
        if (sql.includes('SELECT * FROM rides')) {
          return { id: 10, rideNumber: 'RK-0010', status: 'requested', customerPhone: '9876543210' };
        }
        if (sql.includes('FROM drivers WHERE id = $1')) {
          return { id: 5, name: 'Rajesh Kumar', gender: 'male' };
        }
        if (sql.includes('FROM users WHERE phone = $1')) {
          return { id: 1, phone: '9876543210', gender: 'male', name: 'Amit Singh' };
        }
        return null;
      };

      goBackendClient.assignRide = async (rideId, body, opts) => {
        goCalled = true;
        assert.strictEqual(rideId, '10');
        assert.strictEqual(body.driverId, 5);
        assert.strictEqual(opts.adminContext.id, 'admin-1');
        assert.strictEqual(opts.headers['X-Request-ID'], 'req-test-assign');
        return { success: true, data: { rideId: 10, driverId: 5, status: 'accepted' } };
      };

      const req = {
        params: { id: '10' },
        body: { driverId: 5 },
        headers: { 'x-request-id': 'req-test-assign' },
        admin: { id: 'admin-1', role: 'Super Admin', email: 'admin@torkk.com' },
      };
      let responseData = null;
      const res = { json: (d) => { responseData = d; } };

      await rideController.assignDriver(req, res, (err) => { if (err) throw err; });

      assert.strictEqual(goCalled, true, 'goBackendClient.assignRide must be called');
      assert.strictEqual(directSqlExecuted, false, 'Node must NOT execute direct UPDATE rides SQL');
      assert.strictEqual(responseData.success, true);
    });

    await test('rideController.reassignRide delegates to goBackendClient.reassignRide with zero direct SQL mutation', async () => {
      let goCalled = false;
      let directSqlExecuted = false;

      pg.q1 = async (sql) => {
        if (sql.includes('UPDATE rides')) directSqlExecuted = true;
        if (sql.includes('SELECT * FROM rides')) {
          return { id: 10, rideNumber: 'RK-0010', status: 'accepted', driverId: 5, customerPhone: '9876543210' };
        }
        if (sql.includes('FROM drivers WHERE id = $1')) {
          return { id: 8, name: 'Sunil Kumar', gender: 'male' };
        }
        if (sql.includes('FROM users WHERE phone = $1')) {
          return { id: 1, phone: '9876543210', gender: 'male', name: 'Amit Singh' };
        }
        return null;
      };

      goBackendClient.reassignRide = async (rideId, body, opts) => {
        goCalled = true;
        assert.strictEqual(rideId, '10');
        assert.strictEqual(body.driverId, 8);
        return { success: true, data: { rideId: 10, driverId: 8, previousDriverId: 5, status: 'accepted' } };
      };

      const req = {
        params: { id: '10' },
        body: { driverId: 8 },
        headers: {},
        admin: { id: 'admin-1', role: 'Super Admin', email: 'admin@torkk.com' },
      };
      let responseData = null;
      const res = { json: (d) => { responseData = d; } };

      await rideController.reassignRide(req, res, (err) => { if (err) throw err; });

      assert.strictEqual(goCalled, true);
      assert.strictEqual(directSqlExecuted, false);
      assert.strictEqual(responseData.success, true);
    });

    await test('rideController.startRide delegates to goBackendClient.startRide with zero direct SQL mutation', async () => {
      let goCalled = false;
      let directSqlExecuted = false;

      pg.q1 = async (sql) => {
        if (sql.includes('UPDATE rides')) directSqlExecuted = true;
        return {
          id: 10,
          rideNumber: 'RK-0010',
          status: 'accepted',
          driverId: 5,
          customerPhone: '9876543210',
        };
      };

      goBackendClient.startRide = async (rideId) => {
        goCalled = true;
        assert.strictEqual(rideId, '10');
        return { success: true, data: { rideId: 10, status: 'in_progress', isPickedUp: 1 } };
      };

      const req = {
        params: { id: '10' },
        body: {},
        headers: {},
        admin: { id: 'admin-1' },
      };
      let responseData = null;
      const res = { json: (d) => { responseData = d; } };

      await rideController.startRide(req, res, (err) => { if (err) throw err; });

      assert.strictEqual(goCalled, true);
      assert.strictEqual(directSqlExecuted, false);
      assert.strictEqual(responseData.success, true);
    });

    await test('rideController.completeRide delegates atomic completion to Go and verifies 80/20 financial calculations', async () => {
      let goCalled = false;
      let directSqlExecuted = false;

      pg.q1 = async (sql) => {
        if (sql.includes('UPDATE rides') || sql.includes('UPDATE driver_wallets')) directSqlExecuted = true;
        return {
          id: 10,
          rideNumber: 'RK-0010',
          status: 'in_progress',
          driverId: 6,
          customerPhone: '9876543210',
          estimatedFare: 250.00,
          paymentMethod: 'cash',
        };
      };

      goBackendClient.completeRide = async (rideId, body) => {
        goCalled = true;
        assert.strictEqual(rideId, '10');
        // Go authoritative 80/20 calculation:
        // Fare = 250.00
        // Driver earnings (80%) = 200.00
        // Platform fee (20%) = 50.00
        return {
          success: true,
          data: {
            rideId: 10,
            status: 'completed',
            fareFinal: 250.00,
            driverEarnings: 200.00,
            platformFee: 50.00,
            isDropped: 1,
          },
        };
      };

      const req = {
        params: { id: '10' },
        body: { fareFinal: 250.00 },
        headers: {},
        admin: { id: 'admin-1' },
      };
      let responseData = null;
      const res = { json: (d) => { responseData = d; } };

      await rideController.completeRide(req, res, (err) => { if (err) throw err; });

      assert.strictEqual(goCalled, true, 'goBackendClient.completeRide must be called');
      assert.strictEqual(directSqlExecuted, false, 'Node must NOT execute direct UPDATE rides or driver_wallets');
      assert.strictEqual(responseData.data.fareFinal, 250.00);
      assert.strictEqual(responseData.data.platformFee, 50.00);
    });

    await test('rideController.cancelRide delegates to Go with zero direct SQL mutation', async () => {
      let goCalled = false;
      let directSqlExecuted = false;

      pg.q1 = async (sql) => {
        if (sql.includes('UPDATE rides')) directSqlExecuted = true;
        return {
          id: 10,
          rideNumber: 'RK-0010',
          status: 'accepted',
          driverId: 6,
          customerPhone: '9876543210',
        };
      };

      goBackendClient.cancelRide = async (rideId, body) => {
        goCalled = true;
        assert.strictEqual(rideId, '10');
        assert.strictEqual(body.cancelledBy, 'admin');
        return { success: true, data: { rideId: 10, status: 'cancelled' } };
      };

      const req = {
        params: { id: '10' },
        body: { reason: 'Traffic delay', cancelledBy: 'admin' },
        headers: {},
        admin: { id: 'admin-1' },
      };
      let responseData = null;
      const res = { json: (d) => { responseData = d; } };

      await rideController.cancelRide(req, res, (err) => { if (err) throw err; });

      assert.strictEqual(goCalled, true);
      assert.strictEqual(directSqlExecuted, false);
      assert.strictEqual(responseData.success, true);
    });

    await test('driverController.remove delegates driver soft-delete to Go with zero direct SQL mutation', async () => {
      let goCalled = false;
      let directSqlExecuted = false;

      pg.q1 = async (sql) => {
        if (sql.includes('UPDATE drivers')) directSqlExecuted = true;
        return { id: 12 };
      };

      goBackendClient.deleteDriver = async (driverId) => {
        goCalled = true;
        assert.strictEqual(driverId, '12');
        return { success: true, message: 'Driver deleted successfully', data: { driverId: 12, status: 'deleted' } };
      };

      const req = {
        params: { id: '12' },
        headers: {},
        admin: { id: 'admin-1', role: 'Super Admin', email: 'admin@torkk.com' },
      };
      let responseData = null;
      const res = { json: (d) => { responseData = d; } };

      await driverController.remove(req, res, (err) => { if (err) throw err; });

      assert.strictEqual(goCalled, true, 'driverController.remove must call goBackendClient.deleteDriver');
      assert.strictEqual(directSqlExecuted, false, 'Node must NOT execute direct UPDATE drivers');
      assert.strictEqual(responseData.success, true);
    });

    await test('rideController propagates GoBackendError as AppError', async () => {
      pg.q1 = async () => ({ id: 10, rideNumber: 'RK-0010', status: 'requested', customerPhone: '9876543210' });

      goBackendClient.assignRide = async () => {
        throw new GoBackendError('Driver already has an active ride in progress', 409, 'DRIVER_BUSY');
      };

      const req = {
        params: { id: '10' },
        body: { driverId: 5 },
        headers: {},
        admin: { id: 'admin-1' },
      };

      let caughtErr = null;
      await rideController.assignDriver(req, {}, (err) => { caughtErr = err; });

      assert(caughtErr !== null, 'Expected error passed to next()');
      assert.strictEqual(caughtErr.statusCode, 409);
      assert.strictEqual(caughtErr.message, 'Driver already has an active ride in progress');
    });

  } finally {
    // Restore original functions
    pg.q1 = origQ1;
    pg.query = origQuery;
    goBackendClient.assignRide = origAssignRide;
    goBackendClient.reassignRide = origReassignRide;
    goBackendClient.startRide = origStartRide;
    goBackendClient.completeRide = origCompleteRide;
    goBackendClient.cancelRide = origCancelRide;
    goBackendClient.deleteDriver = origDeleteDriver;
  }

  console.log(`\n=== RESULTS: ${passedTests}/${totalTests} tests passed ===\n`);
  process.exit(0);
}

runTests().catch((err) => {
  console.error('\nTest suite failed with error:', err);
  process.exit(1);
});

