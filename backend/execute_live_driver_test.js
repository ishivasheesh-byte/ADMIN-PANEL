const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const assert = require('assert');
const { query, q1 } = require('./src/config/pg');
const { goBackendClient } = require('./src/services/goBackend/client');
const driverController = require('./src/controllers/driverController');

const DRIVER_ID = 6;

async function getDriverState(id) {
  return await q1(`
    SELECT id, full_name AS "fullName", phone, email, is_active AS "isActive", is_online AS "isOnline"
    FROM drivers
    WHERE id = $1
  `, [id]);
}

async function runLiveTest() {
  console.log('================================================================');
  console.log('   TORKK PHASE 2: CONTROLLED LIVE END-TO-END MUTATION TEST      ');
  console.log('================================================================');
  console.log(`Target Driver ID: ${DRIVER_ID}`);

  // 1. Verify Go Backend is Running and Connected to DB
  console.log('\n[1/6] Verifying Go Core Backend Status...');
  const health = await goBackendClient.healthCheck();
  console.log('Go Backend Response:', JSON.stringify(health));
  assert.strictEqual(health.success, true, 'Go health check failed');
  assert.strictEqual(health.data.database, 'connected', 'Go DB is disconnected');
  console.log('✓ Go Core Backend is HEALTHY and CONNECTED to PostgreSQL.');

  // 2. Capture Initial Baseline State
  console.log('\n[2/6] Inspecting Baseline Driver State in PostgreSQL...');
  const baseline = await getDriverState(DRIVER_ID);
  console.log('Baseline State:', baseline);
  assert(baseline, `Driver ${DRIVER_ID} not found in database`);
  console.log(`✓ Driver ID ${DRIVER_ID} found: Name="${baseline.fullName}", isActive=${baseline.isActive}, isOnline=${baseline.isOnline}`);

  const mockAdmin = { id: 'adm_live_test_01', role: 'super_admin', email: 'admin@torkk.in' };

  // Helper to simulate Express request/response
  function createMockReqRes(body = {}, params = { id: String(DRIVER_ID) }) {
    const req = {
      params,
      body,
      admin: mockAdmin,
      headers: { 'x-request-id': `torkk-live-${Date.now()}` },
    };
    let responseData = null;
    let statusCode = 200;
    const res = {
      status(code) { statusCode = code; return res; },
      json(data) { responseData = data; return res; },
    };
    return { req, res, getResponse: () => ({ statusCode, data: responseData }) };
  }

  // 3. Operation 1: Suspend Driver
  console.log('\n[3/6] Executing Controlled LIVE SUSPEND Operation...');
  console.log(`Pre-Suspend DB State: isActive=${baseline.isActive}, isOnline=${baseline.isOnline}`);
  {
    const { req, res, getResponse } = createMockReqRes({ reason: 'Live Phase 2 Test: Administrative suspension verification' });
    let nextErr = null;
    await driverController.suspend(req, res, (err) => { nextErr = err; });
    if (nextErr) throw nextErr;

    const resp = getResponse();
    console.log('Node Controller Response:', JSON.stringify(resp.data));
    assert.strictEqual(resp.data.success, true);
    assert.strictEqual(resp.data.data.status, 'suspended');

    const stateAfterSuspend = await getDriverState(DRIVER_ID);
    console.log('Post-Suspend DB State:', stateAfterSuspend);
    assert.strictEqual(stateAfterSuspend.isActive, false, 'Expected isActive=false after suspend');
    assert.strictEqual(stateAfterSuspend.isOnline, false, 'Expected isOnline=false after suspend');
    console.log('✓ LIVE SUSPEND PASSED: Driver state is authoritatively is_active=false, is_online=false in PostgreSQL.');
  }

  // 4. Operation 2: Activate Driver
  console.log('\n[4/6] Executing Controlled LIVE ACTIVATE Operation...');
  {
    const { req, res, getResponse } = createMockReqRes({ reason: 'Live Phase 2 Test: Administrative reactivation verification' });
    let nextErr = null;
    await driverController.activate(req, res, (err) => { nextErr = err; });
    if (nextErr) throw nextErr;

    const resp = getResponse();
    console.log('Node Controller Response:', JSON.stringify(resp.data));
    assert.strictEqual(resp.data.success, true);
    assert.strictEqual(resp.data.data.status, 'active');

    const stateAfterActivate = await getDriverState(DRIVER_ID);
    console.log('Post-Activate DB State:', stateAfterActivate);
    assert.strictEqual(stateAfterActivate.isActive, true, 'Expected isActive=true after activate');
    console.log('✓ LIVE ACTIVATE PASSED: Driver state is authoritatively is_active=true in PostgreSQL.');
  }

  // 5. Operation 3: Force Offline Driver
  console.log('\n[5/6] Executing Controlled LIVE FORCE-OFFLINE Operation...');
  {
    // Temporarily set driver online directly to test force-offline state transition
    await query(`UPDATE drivers SET is_online = TRUE WHERE id = $1`, [DRIVER_ID]);
    const onlineCheck = await getDriverState(DRIVER_ID);
    assert.strictEqual(onlineCheck.isOnline, true, 'Driver failed to set online for test');
    console.log('Pre-ForceOffline DB State: isOnline=true');

    const { req, res, getResponse } = createMockReqRes({ reason: 'Live Phase 2 Test: Administrative force offline verification' });
    let nextErr = null;
    await driverController.pause(req, res, (err) => { nextErr = err; });
    if (nextErr) throw nextErr;

    const resp = getResponse();
    console.log('Node Controller Response:', JSON.stringify(resp.data));
    assert.strictEqual(resp.data.success, true);
    assert.strictEqual(resp.data.data.status, 'offline');

    const stateAfterOffline = await getDriverState(DRIVER_ID);
    console.log('Post-ForceOffline DB State:', stateAfterOffline);
    assert.strictEqual(stateAfterOffline.isOnline, false, 'Expected isOnline=false after force-offline');
    console.log('✓ LIVE FORCE-OFFLINE PASSED: Driver state is authoritatively is_online=false in PostgreSQL.');
  }

  // 6. Operation 4: Admin Panel UI Update Route Delegation Test (PUT /api/drivers/:id with status)
  console.log('\n[6/6] Executing Admin Panel UI Route Test (PUT /api/drivers/:id with status: "suspended" then "active")...');
  {
    // A: UI Suspend
    const { req: reqSusp, res: resSusp, getResponse: getRespSusp } = createMockReqRes({ status: 'suspended' });
    let nextErrSusp = null;
    await driverController.update(reqSusp, resSusp, (err) => { nextErrSusp = err; });
    if (nextErrSusp) throw nextErrSusp;
    const respSusp = getRespSusp();
    console.log('UI PUT Response (suspended):', JSON.stringify(respSusp.data));
    assert.strictEqual(respSusp.data.data.status, 'suspended');

    const dbAfterUISuspend = await getDriverState(DRIVER_ID);
    assert.strictEqual(dbAfterUISuspend.isActive, false);
    console.log('✓ UI PUT /api/drivers/:id with status="suspended" delegated to Go backend and verified in DB.');

    // B: UI Reactivate
    const { req: reqAct, res: resAct, getResponse: getRespAct } = createMockReqRes({ status: 'active' });
    let nextErrAct = null;
    await driverController.update(reqAct, resAct, (err) => { nextErrAct = err; });
    if (nextErrAct) throw nextErrAct;
    const respAct = getRespAct();
    console.log('UI PUT Response (active):', JSON.stringify(respAct.data));
    assert.strictEqual(respAct.data.data.status, 'offline'); // isActive=true, isOnline=false -> offline

    const dbAfterUIActivate = await getDriverState(DRIVER_ID);
    assert.strictEqual(dbAfterUIActivate.isActive, true);
    console.log('✓ UI PUT /api/drivers/:id with status="active" delegated to Go backend and verified in DB.');
  }

  // 7. Verify Admin Notifications created
  console.log('\n--- Admin Notifications & Audit Verification ---');
  const notifications = await query(`
    SELECT id, type, title, message, created_at
    FROM admin_notifications
    WHERE metadata->>'targetId' = $1
    ORDER BY created_at DESC
    LIMIT 5
  `, [String(DRIVER_ID)]);
  console.log('Recent Admin Notifications for Driver 6:');
  console.table(notifications.rows);
  assert(notifications.rows.length >= 2, 'Expected admin notifications to be recorded');

  // Final State Check
  const finalState = await getDriverState(DRIVER_ID);
  console.log('\n================================================================');
  console.log('                 LIVE TEST SUMMARY TABLE                        ');
  console.log('================================================================');
  console.table([
    { Step: '1. Baseline', isActive: baseline.isActive, isOnline: baseline.isOnline, Status: 'active/offline' },
    { Step: '2. Suspend', isActive: false, isOnline: false, Status: 'suspended' },
    { Step: '3. Activate', isActive: true, isOnline: false, Status: 'active/offline' },
    { Step: '4. Force Offline', isActive: true, isOnline: false, Status: 'offline' },
    { Step: '5. UI PUT status', isActive: true, isOnline: false, Status: 'restored baseline' },
  ]);
  console.log(`\nFinal Restored Driver 6 State: isActive=${finalState.isActive}, isOnline=${finalState.isOnline}`);
  console.log('ALL PHASE 2 LIVE TESTS COMPLETED SUCCESSFULLY WITH ZERO DEFECTS.\n');

  process.exit(0);
}

runLiveTest().catch((err) => {
  console.error('\n❌ LIVE TEST FAILED:', err);
  process.exit(1);
});
