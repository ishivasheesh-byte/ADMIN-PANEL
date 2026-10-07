/**
 * Controlled Live Phase 3 Ride Operational Lifecycle End-to-End Test
 * 
 * Target: Ride 46 (historical seed ride) & Driver 6 (Karan Verma)
 * Lifecycle: ASSIGN -> START -> COMPLETE -> DUPLICATE REJECTION -> RESTORATION
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const assert = require('assert');
const { query, q1 } = require('./src/config/pg');
const prisma = require('./src/config/database');
const { goBackendClient } = require('./src/services/goBackend/client');
const rideController = require('./src/controllers/rideController');

const RIDE_ID = 46;
const DRIVER_ID = 6;

async function getRideState(id) {
  return await q1(`
    SELECT id, status, driver_id AS "driverId", customer_phone AS "customerPhone",
           pickup_address AS "pickupAddress", drop_address AS "dropAddress",
           estimated_fare AS "estimatedFare", driver_earnings AS "driverEarnings",
           is_picked_up AS "isPickedUp", is_dropped AS "isDropped",
           created_at AS "createdAt", updated_at AS "updatedAt"
    FROM rides
    WHERE id = $1
  `, [id]);
}

async function getDriverState(id) {
  return await q1(`
    SELECT id, full_name AS "fullName", gender, is_active AS "isActive", is_online AS "isOnline"
    FROM drivers
    WHERE id = $1
  `, [id]);
}

async function getWalletState(driverId) {
  return await q1(`
    SELECT wallet_id AS "walletId", driver_id AS "driverId",
           balance::float8 AS balance,
           total_earnings::float8 AS "totalEarnings",
           last_settled_at AS "lastSettledAt"
    FROM driver_wallets
    WHERE driver_id = $1
  `, [driverId]);
}

async function getPaymentsForRide(rideId) {
  const res = await query(`
    SELECT id, transaction_id AS "transactionId", ride_id AS "rideId", driver_id AS "driverId",
           type, amount::float8 AS amount, fee::float8 AS fee, net_amount::float8 AS "netAmount",
           method, status, description, created_at AS "createdAt"
    FROM payments
    WHERE ride_id = $1
    ORDER BY created_at ASC
  `, [String(rideId)]);
  return res.rows;
}

async function getWalletTransactionsForDriver(driverId) {
  const res = await query(`
    SELECT id, wallet_id AS "walletId", driver_id AS "driverId", type,
           amount::float8 AS amount, balance_after::float8 AS "balanceAfter",
           method, status, reference, description, created_at AS "createdAt"
    FROM driver_wallet_transactions
    WHERE driver_id = $1
    ORDER BY created_at ASC
  `, [String(driverId)]);
  return res.rows;
}

async function getRideEvents(rideId) {
  const res = await query(`
    SELECT id, ride_id AS "rideId", from_status AS "fromStatus", to_status AS "toStatus",
           triggered_by AS "triggeredBy", triggered_by_id AS "triggeredById",
           metadata, created_at AS "createdAt"
    FROM ride_events
    WHERE ride_id = $1
    ORDER BY created_at ASC
  `, [String(rideId)]);
  return res.rows;
}

const mockAdmin = {
  id: 'adm_phase3_live_01',
  role: 'super_admin',
  email: 'admin@torkk.in',
};

function createMockReqRes(body = {}, params = { id: String(RIDE_ID) }, customReqId = null) {
  const reqId = customReqId || `req-phase3-live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const req = {
    params,
    body,
    query: {},
    admin: mockAdmin,
    headers: {
      'x-request-id': reqId,
    },
  };
  let responseData = null;
  let statusCode = 200;
  const res = {
    status(code) { statusCode = code; return res; },
    json(data) { responseData = data; return res; },
  };
  return { req, res, getResponse: () => ({ statusCode, data: responseData, reqId }) };
}

async function runControlledLiveRideTest() {
  console.log('================================================================');
  console.log('   TORKK PHASE 3: CONTROLLED LIVE RIDE LIFECYCLE MUTATION TEST  ');
  console.log('================================================================');
  console.log(`Target Ride ID:   ${RIDE_ID}`);
  console.log(`Target Driver ID: ${DRIVER_ID}\n`);

  // ─── 0. Go Backend Health & Connection Verification ─────────────
  console.log('[0/6] Verifying Go Core Backend Status & Database Connectivity...');
  const health = await goBackendClient.healthCheck();
  console.log('Go Backend Response:', JSON.stringify(health));
  assert.strictEqual(health.success, true, 'Go health check failed');
  assert.strictEqual(health.data.database, 'connected', 'Go database is disconnected');
  console.log('✓ Go Core Backend is HEALTHY and CONNECTED to PostgreSQL.\n');

  // ─── 1. Baseline Capture ─────────────────────────────────────────
  console.log('[1/6] Capturing Pre-Mutation Baseline State...');
  const baselineRide = await getRideState(RIDE_ID);
  const baselineDriver = await getDriverState(DRIVER_ID);
  const baselineWallet = await getWalletState(DRIVER_ID);
  const baselinePayments = await getPaymentsForRide(RIDE_ID);
  const baselineWalletTxs = await getWalletTransactionsForDriver(DRIVER_ID);
  const baselineEvents = await getRideEvents(RIDE_ID);

  console.log('Baseline Ride:', baselineRide);
  console.log('Baseline Driver:', baselineDriver);
  console.log('Baseline Wallet:', baselineWallet);
  console.log(`Baseline Payments count: ${baselinePayments.length}`);
  console.log(`Baseline Wallet Txs count: ${baselineWalletTxs.length}`);
  console.log(`Baseline Events count: ${baselineEvents.length}`);

  // Safety assertions on baseline
  assert(baselineRide, `Ride ${RIDE_ID} does not exist`);
  assert.strictEqual(baselineRide.status, 'requested', `Expected ride status 'requested', found '${baselineRide.status}'`);
  assert.strictEqual(baselineRide.driverId, null, 'Expected baseline driverId to be null');
  assert(baselineDriver, `Driver ${DRIVER_ID} does not exist`);
  assert.strictEqual(baselineDriver.isActive, true, 'Driver must be active for assignment');
  assert.strictEqual(baselineDriver.isOnline, false, 'Driver baseline isOnline expected false');
  assert(baselineWallet, `Wallet for driver ${DRIVER_ID} does not exist`);

  console.log('✓ Baseline successfully recorded. Safety confirmed: Ride is an inactive historical seed record.\n');

  // ─── 2. Step 1: Assign ──────────────────────────────────────────
  console.log('[2/6] Executing STEP 1: ASSIGN (POST /api/rides/:id/assign-driver)...');
  const assignReqId = `torkk-live-assign-${Date.now()}`;
  {
    const { req, res, getResponse } = createMockReqRes({ driverId: DRIVER_ID }, { id: String(RIDE_ID) }, assignReqId);
    let nextErr = null;
    await rideController.assignDriver(req, res, (err) => { nextErr = err; });
    if (nextErr) {
      console.error('Assign failed with error:', nextErr);
      throw nextErr;
    }

    const resp = getResponse();
    console.log('Node Assign Response:', JSON.stringify(resp.data));
    assert.strictEqual(resp.data.success, true, 'Assign response success should be true');
    assert.strictEqual(resp.data.message, 'Driver assigned');

    // Verify DB state after Assign
    const dbRide = await getRideState(RIDE_ID);
    console.log('Post-Assign DB Ride:', dbRide);
    assert.strictEqual(dbRide.status, 'accepted', 'Ride status should be accepted');
    assert.strictEqual(dbRide.driverId, DRIVER_ID, `Ride driverId should be ${DRIVER_ID}`);

    // Verify Node ride event side effect
    const events = await getRideEvents(RIDE_ID);
    const assignEvent = events.find(e => e.toStatus === 'accepted');
    assert(assignEvent, 'Expected ride_events to record accepted event');
    console.log('✓ STEP 1 ASSIGN PASSED: Go updated driver_id and status to accepted; Node side effects recorded.\n');
  }

  // ─── 3. Step 2: Start ───────────────────────────────────────────
  console.log('[3/6] Executing STEP 2: START (POST /api/rides/:id/start)...');
  const startReqId = `torkk-live-start-${Date.now()}`;
  {
    const { req, res, getResponse } = createMockReqRes({}, { id: String(RIDE_ID) }, startReqId);
    let nextErr = null;
    await rideController.startRide(req, res, (err) => { nextErr = err; });
    if (nextErr) {
      console.error('Start failed with error:', nextErr);
      throw nextErr;
    }

    const resp = getResponse();
    console.log('Node Start Response:', JSON.stringify(resp.data));
    assert.strictEqual(resp.data.success, true, 'Start response success should be true');
    assert.strictEqual(resp.data.message, 'Ride started');

    // Verify DB state after Start
    const dbRide = await getRideState(RIDE_ID);
    console.log('Post-Start DB Ride:', dbRide);
    assert.strictEqual(dbRide.status, 'in_progress', 'Ride status should be in_progress');
    assert.strictEqual(dbRide.isPickedUp, 1, 'Ride isPickedUp should be 1');

    // Verify Node ride event side effect
    const events = await getRideEvents(RIDE_ID);
    const startEvent = events.find(e => e.toStatus === 'in_progress');
    assert(startEvent, 'Expected ride_events to record in_progress event');
    console.log('✓ STEP 2 START PASSED: Go updated status to in_progress and is_picked_up to 1; Node side effects recorded.\n');
  }

  // ─── 4. Step 3: Complete ────────────────────────────────────────
  console.log('[4/6] Executing STEP 3: COMPLETE (POST /api/rides/:id/complete)...');
  const completeReqId = `torkk-live-complete-${Date.now()}`;
  const expectedFare = parseFloat(baselineRide.estimatedFare); // 48.00
  const expectedDriverEarnings = Math.round(expectedFare * 0.8 * 100) / 100; // 38.40
  const expectedPlatformFee = Math.round(expectedFare * 0.2 * 100) / 100; // 9.60
  const expectedWalletBalance = baselineWallet.balance + expectedDriverEarnings; // 1055 + 38.40 = 1093.40
  const expectedWalletTotalEarnings = baselineWallet.totalEarnings + expectedDriverEarnings; // 0 + 38.40 = 38.40

  console.log(`Accounting expectations:`);
  console.log(`  Fare:               ₹${expectedFare.toFixed(2)}`);
  console.log(`  Driver Earnings:    ₹${expectedDriverEarnings.toFixed(2)} (80%)`);
  console.log(`  Platform Fee:       ₹${expectedPlatformFee.toFixed(2)} (20%)`);
  console.log(`  Expected Balance:   ₹${expectedWalletBalance.toFixed(2)}`);
  console.log(`  Expected Earnings:  ₹${expectedWalletTotalEarnings.toFixed(2)}`);

  {
    // Use existing estimated fare without fareFinal override
    const { req, res, getResponse } = createMockReqRes({}, { id: String(RIDE_ID) }, completeReqId);
    let nextErr = null;
    await rideController.completeRide(req, res, (err) => { nextErr = err; });
    if (nextErr) {
      console.error('Complete failed with error:', nextErr);
      throw nextErr;
    }

    const resp = getResponse();
    console.log('Node Complete Response:', JSON.stringify(resp.data));
    assert.strictEqual(resp.data.success, true);
    assert.strictEqual(resp.data.message, 'Ride completed');

    // 4.1 Verify Rides DB state
    const dbRide = await getRideState(RIDE_ID);
    console.log('\nPost-Complete DB Ride:', dbRide);
    assert.strictEqual(dbRide.status, 'completed', 'Ride status should be completed');
    assert.strictEqual(dbRide.isDropped, 1, 'isDropped should be 1');
    assert.strictEqual(parseFloat(dbRide.estimatedFare), expectedFare, 'estimatedFare should match fare');
    assert.strictEqual(parseFloat(dbRide.driverEarnings), expectedDriverEarnings, 'driverEarnings should be 80%');

    // 4.2 Verify Driver Wallet DB state
    const postWallet = await getWalletState(DRIVER_ID);
    console.log('Post-Complete Driver Wallet:', postWallet);
    assert.strictEqual(postWallet.balance, expectedWalletBalance, `Wallet balance should be ${expectedWalletBalance}`);
    assert.strictEqual(postWallet.totalEarnings, expectedWalletTotalEarnings, `Total earnings should be ${expectedWalletTotalEarnings}`);
    assert(postWallet.lastSettledAt !== null, 'lastSettledAt should be updated');

    // 4.3 Verify Payment / Ledger entries & DB triggers
    const postPayments = await getPaymentsForRide(RIDE_ID);
    console.log('Post-Complete Payments count:', postPayments.length);
    console.table(postPayments);

    // Verify DB trigger on rides created the app_ride_46 ledger payment
    const triggerPayment = postPayments.find(p => p.transactionId === `app_ride_${RIDE_ID}`);
    console.log('DB Trigger Payment (sync_torkk_payment_ledger):', triggerPayment);
    assert(triggerPayment, 'Expected DB trigger trg_sync_payment_ledger to create app payment row');
    assert.strictEqual(triggerPayment.amount, expectedFare);
    assert.strictEqual(triggerPayment.status, 'completed');

    // Verify Node side effect created the admin payment ledger row
    const adminPayment = postPayments.find(p => p.transactionId.startsWith('TXN-'));
    console.log('Node Prisma Payment Ledger:', adminPayment);
    assert(adminPayment, 'Expected Node prisma.payment.create to record admin payment');
    assert.strictEqual(adminPayment.amount, expectedFare);
    assert.strictEqual(adminPayment.fee, expectedPlatformFee);
    assert.strictEqual(adminPayment.netAmount, expectedDriverEarnings);

    // Verify DB trigger on driver_wallets created earning transaction
    const postWalletTxs = await getWalletTransactionsForDriver(DRIVER_ID);
    const earningTx = postWalletTxs.find(tx => tx.type === 'earning' && tx.amount === expectedDriverEarnings);
    console.log('DB Trigger Wallet Earning Transaction (sync_torkk_driver_wallet_ledger):', earningTx);
    assert(earningTx, 'Expected DB trigger trg_sync_driver_wallet_ledger to record earning transaction');
    assert.strictEqual(earningTx.balanceAfter, expectedWalletBalance);

    console.log('✓ STEP 3 COMPLETE PASSED: Atomic completion, exact 80/20 financial accounting, DB triggers, and Node side effects verified.\n');
  }

  // ─── 5. Step 4: Duplicate Completion Conflict Verification ──────
  console.log('[5/6] Executing DUPLICATE COMPLETION REJECTION TEST...');
  {
    // A. Verify Node Controller rejection (Node State Machine)
    const { req, res, getResponse } = createMockReqRes({}, { id: String(RIDE_ID) }, `dup-complete-node-${Date.now()}`);
    let nodeDuplicateErr = null;
    await rideController.completeRide(req, res, (err) => { nodeDuplicateErr = err; });

    console.log('Node Duplicate Completion Error:', nodeDuplicateErr?.message, 'StatusCode:', nodeDuplicateErr?.statusCode || nodeDuplicateErr?.status);
    assert(nodeDuplicateErr, 'Expected Node duplicate completeRide call to fail');
    const nodeStatus = nodeDuplicateErr.statusCode || nodeDuplicateErr.status;
    assert.strictEqual(nodeStatus, 400, 'Expected Node state machine to reject invalid transition with HTTP 400');
    console.log('✓ Node layer rejected duplicate completion with HTTP 400 (Invalid ride transition: completed → completed).');

    // B. Verify Go Core Backend direct rejection (Go Handler Conflict Check)
    let goDuplicateErr = null;
    try {
      await goBackendClient.completeRide(RIDE_ID, {}, {
        adminContext: mockAdmin,
        headers: { 'X-Request-ID': `dup-complete-go-${Date.now()}` },
      });
    } catch (err) {
      goDuplicateErr = err;
    }
    console.log('Go Direct Rejection Status:', goDuplicateErr?.status, 'Code:', goDuplicateErr?.code, 'Message:', goDuplicateErr?.message);
    assert(goDuplicateErr, 'Expected Go direct completeRide call to fail');
    assert.strictEqual(goDuplicateErr.status, 409, 'Expected Go to reject already-completed ride with HTTP 409 Conflict');
    assert.strictEqual(goDuplicateErr.code, 'RIDE_ALREADY_COMPLETED', 'Expected Go error code RIDE_ALREADY_COMPLETED');
    console.log('✓ Go core backend rejected duplicate completion with HTTP 409 Conflict (RIDE_ALREADY_COMPLETED).');

    // C. Verify wallet balance remains unchanged with zero duplicate credit
    const walletAfterDup = await getWalletState(DRIVER_ID);
    console.log('Wallet After Duplicate Attempt:', walletAfterDup);
    assert.strictEqual(walletAfterDup.balance, expectedWalletBalance, 'Balance must not change on duplicate complete');
    assert.strictEqual(walletAfterDup.totalEarnings, expectedWalletTotalEarnings, 'Total earnings must not change on duplicate complete');

    console.log('✓ DUPLICATE COMPLETION REJECTED ACROSS BOTH LAYERS: Driver wallet balance remained strictly at ₹' + expectedWalletBalance.toFixed(2) + ' with zero duplicate credit.\n');
  }

  // ─── 6. Controlled Restoration to Exact Baseline ─────────────────
  console.log('[6/6] Executing CONTROLLED RESTORATION to Exact Pre-Mutation Baseline...');
  {
    // 6.1 Clean up created payment records for ride 46
    await query(`DELETE FROM payments WHERE ride_id = $1`, [String(RIDE_ID)]);

    // 6.2 Clean up created earning transaction in driver_wallet_transactions
    await query(`DELETE FROM driver_wallet_transactions WHERE driver_id = $1 AND type = 'earning' AND amount = $2`, [String(DRIVER_ID), expectedDriverEarnings]);

    // 6.3 Clean up created ride events for ride 46
    await query(`DELETE FROM ride_events WHERE ride_id = $1`, [String(RIDE_ID)]);

    // 6.4 Restore driver wallet
    await query(`
      UPDATE driver_wallets
      SET balance = $1, total_earnings = $2, last_settled_at = $3
      WHERE driver_id = $4
    `, [baselineWallet.balance, baselineWallet.totalEarnings, baselineWallet.lastSettledAt, DRIVER_ID]);

    // 6.5 Restore ride 46
    await query(`
      UPDATE rides
      SET status = $1, driver_id = $2, driver_earnings = $3,
          is_picked_up = $4, is_dropped = $5, estimated_fare = $6, updated_at = $7
      WHERE id = $8
    `, [
      baselineRide.status,
      baselineRide.driverId,
      baselineRide.driverEarnings,
      baselineRide.isPickedUp,
      baselineRide.isDropped,
      baselineRide.estimatedFare,
      baselineRide.updatedAt,
      RIDE_ID,
    ]);

    // 6.6 Verify Restored State matches Baseline exactly
    const restoredRide = await getRideState(RIDE_ID);
    const restoredDriver = await getDriverState(DRIVER_ID);
    const restoredWallet = await getWalletState(DRIVER_ID);
    const restoredPayments = await getPaymentsForRide(RIDE_ID);
    const restoredWalletTxs = await getWalletTransactionsForDriver(DRIVER_ID);
    const restoredEvents = await getRideEvents(RIDE_ID);

    console.log('\n--- VERIFICATION OF RESTORED STATE AGAINST BASELINE ---');
    console.log('Restored Ride:', restoredRide);
    console.log('Restored Wallet:', restoredWallet);

    assert.strictEqual(restoredRide.status, baselineRide.status, 'Restored status mismatch');
    assert.strictEqual(restoredRide.driverId, baselineRide.driverId, 'Restored driverId mismatch');
    assert.strictEqual(restoredRide.driverEarnings, baselineRide.driverEarnings, 'Restored driverEarnings mismatch');
    assert.strictEqual(restoredRide.isPickedUp, baselineRide.isPickedUp, 'Restored isPickedUp mismatch');
    assert.strictEqual(restoredRide.isDropped, baselineRide.isDropped, 'Restored isDropped mismatch');
    assert.strictEqual(restoredWallet.balance, baselineWallet.balance, 'Restored balance mismatch');
    assert.strictEqual(restoredWallet.totalEarnings, baselineWallet.totalEarnings, 'Restored totalEarnings mismatch');
    assert.strictEqual(restoredPayments.length, baselinePayments.length, 'Restored payments count mismatch');
    assert.strictEqual(restoredWalletTxs.length, baselineWalletTxs.length, 'Restored wallet txs count mismatch');
    assert.strictEqual(restoredEvents.length, baselineEvents.length, 'Restored ride events count mismatch');

    console.log('✓ RESTORATION FULLY VERIFIED: Database is 100% restored to exact pre-test baseline.\n');
  }

  console.log('================================================================');
  console.log('          ALL PHASE 3 CONTROLLED LIVE TESTS PASSED!             ');
  console.log('================================================================\n');

  process.exit(0);
}

runControlledLiveRideTest().catch(err => {
  console.error('\n❌ LIVE TEST TERMINATED ON ERROR:', err);
  process.exit(1);
});
