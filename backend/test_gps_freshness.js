require('dotenv').config();
const assert = require('assert');
const { isValidCoordinate, evaluateDriverLocation, FRESHNESS_THRESHOLDS } = require('./src/utils/locationFreshness');
const mapsService = require('./src/services/mapsService');
const rideController = require('./src/controllers/rideController');

let passCount = 0;
let failCount = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passCount++;
  } catch (err) {
    console.error(`[FAIL] ${name}:`, err.message);
    failCount++;
  }
}

async function runAsyncTest(name, fn) {
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passCount++;
  } catch (err) {
    console.error(`[FAIL] ${name}:`, err.message);
    failCount++;
  }
}

async function main() {
  console.log('==================================================');
  console.log('GPS Freshness, Geographic Sanity & Routing Test Runner');
  console.log('==================================================\n');

  // 1. Coordinate Validation Tests
  runTest('isValidCoordinate accepts valid latitude and longitude', () => {
    assert.strictEqual(isValidCoordinate(28.6429, 77.2195), true);
    assert.strictEqual(isValidCoordinate(-33.8688, 151.2093), true);
    assert.strictEqual(isValidCoordinate('28.6429', '77.2195'), true);
  });

  runTest('isValidCoordinate rejects out-of-bounds, NaN, null, and empty coordinates', () => {
    assert.strictEqual(isValidCoordinate(91.0, 77.2), false, 'Lat > 90 must fail');
    assert.strictEqual(isValidCoordinate(-91.0, 77.2), false, 'Lat < -90 must fail');
    assert.strictEqual(isValidCoordinate(28.6, 181.0), false, 'Lng > 180 must fail');
    assert.strictEqual(isValidCoordinate(28.6, -181.0), false, 'Lng < -180 must fail');
    assert.strictEqual(isValidCoordinate(null, 77.2), false, 'Null lat must fail');
    assert.strictEqual(isValidCoordinate(28.6, undefined), false, 'Undefined lng must fail');
    assert.strictEqual(isValidCoordinate(NaN, 77.2), false, 'NaN lat must fail');
    assert.strictEqual(isValidCoordinate('', ''), false, 'Empty string must fail');
  });

  // 2. Freshness Categorization Tests
  runTest('Fresh GPS (<= 2 minutes) is marked fresh and valid live location', () => {
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
    const res = evaluateDriverLocation({ lat: 28.643, lng: 77.220, recordedAt: oneMinuteAgo }, 28.6429, 77.2195);
    assert.strictEqual(res.isValid, true);
    assert.strictEqual(res.isStale, false);
    assert.strictEqual(res.locationStatus, 'fresh');
    assert.notStrictEqual(res.liveLocation, null);
    assert.strictEqual(res.liveLocation.lat, 28.643);
  });

  runTest('Stale GPS (> 2 minutes, <= 10 minutes) is flagged as stale', () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const res = evaluateDriverLocation({ lat: 28.643, lng: 77.220, recordedAt: fiveMinutesAgo }, 28.6429, 77.2195);
    assert.strictEqual(res.isValid, false);
    assert.strictEqual(res.isStale, true);
    assert.strictEqual(res.locationStatus, 'stale');
    assert.strictEqual(res.liveLocation, null, 'Live location must be null when stale');
    assert.notStrictEqual(res.lastLocation, null, 'Last location must be preserved');
  });

  runTest('Very stale GPS (> 10 minutes, e.g. 90 hours) is flagged as very_stale', () => {
    const ninetyHoursAgo = new Date(Date.now() - 90 * 3600 * 1000).toISOString();
    const res = evaluateDriverLocation({ lat: 28.643, lng: 77.220, recordedAt: ninetyHoursAgo }, 28.6429, 77.2195);
    assert.strictEqual(res.isValid, false);
    assert.strictEqual(res.isStale, true);
    assert.strictEqual(res.isVeryStale, true);
    assert.strictEqual(res.locationStatus, 'very_stale');
    assert.strictEqual(res.liveLocation, null);
  });

  // 3. Geographic Sanity Check Tests
  runTest('Geographic mismatch (> 65 km away, e.g. Karnataka driver on Delhi ride) is flagged as suspicious', () => {
    const freshTimestamp = new Date().toISOString();
    // Karnataka coordinates for a Delhi ride
    const res = evaluateDriverLocation({ lat: 14.4633, lng: 75.9237, recordedAt: freshTimestamp }, 28.6429, 77.2195);
    assert.strictEqual(res.isValid, false, 'Geographically mismatched driver must not be valid live location');
    assert.strictEqual(res.isSuspicious, true);
    assert.strictEqual(res.locationStatus, 'suspicious');
    assert.strictEqual(res.liveLocation, null);
    assert(res.distanceToPickupKm > 1000, `Expected distance > 1000km, got ${res.distanceToPickupKm}`);
    assert(res.suspiciousReason.includes('geographically inconsistent'));
  });

  // 4. Routing Provider Tests
  await runAsyncTest('mapsService.getRoute computes route distance, duration and polyline between Delhi points', async () => {
    const route = await mapsService.getRoute(
      { lat: 28.6429, lng: 77.2195 },
      { lat: 28.6665, lng: 77.2333 }
    );
    assert.strictEqual(route.status, 'OK');
    assert(['google-routes', 'osrm'].includes(route.source));
    assert(route.distanceKm > 0, `distanceKm should be > 0, got ${route.distanceKm}`);
    assert(route.durationMinutes > 0, `durationMinutes should be > 0, got ${route.durationMinutes}`);
    assert(typeof route.durationText === 'string');
    assert(route.routes.length > 0);
  });

  // 5. End-to-End Delhi Active Ride (Ride 44) Test
  await runAsyncTest('getLiveById for Ride 44 (Delhi ride + stale Karnataka driver) validates all requirements', async () => {
    return new Promise((resolve, reject) => {
      const mockReq = { params: { id: '44' }, admin: { id: 'test' } };
      const mockRes = {
        json: (res) => {
          try {
            assert.strictEqual(res.success, true);
            const data = res.data;

            // 1. Pickup in Delhi
            assert.strictEqual(Number(data.pickup.lat).toFixed(4), '28.6429');
            assert.strictEqual(Number(data.pickup.lng).toFixed(4), '77.2195');

            // 2. Destination in Delhi
            assert.strictEqual(Number(data.destination.lat).toFixed(4), '28.6665');
            assert.strictEqual(Number(data.destination.lng).toFixed(4), '77.2333');

            // 3. Driver Rajesh Kumar
            assert.strictEqual(data.driver.name, 'Rajesh Kumar');
            assert.strictEqual(data.driver.vehicleNumber, 'KA01AB1234');

            // 4. Live location MUST be null (Karnataka coordinate excluded from live tracking)
            assert.strictEqual(data.driver.location, null, 'Stale/mismatched driver location must NOT be live');
            assert.strictEqual(data.driver.isStale, true);
            assert.strictEqual(data.driver.isSuspicious, true);

            // 5. Last location preserved with metadata
            assert.strictEqual(data.driver.lastLocation.latitude, 14.4633);
            assert.strictEqual(data.driver.lastLocation.longitude, 75.9237);
            assert(data.driver.lastLocation.ageSeconds > 300000, 'Age should be > 80 hours');

            // 6. Route distance and duration calculated
            assert(data.route != null);
            assert(data.route.distanceKm > 0);
            assert(data.route.durationMinutes > 0);
            assert(typeof data.route.durationText === 'string');

            // 7. Driver ETA unavailable because GPS is stale
            assert.strictEqual(data.driverEta.status, 'unavailable');

            resolve();
          } catch (e) {
            reject(e);
          }
        }
      };
      rideController.getLiveById(mockReq, mockRes, reject);
    });
  });

  console.log('\n==================================================');
  console.log(`Test Results: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('==================================================');

  if (failCount > 0) process.exit(1);
  else process.exit(0);
}

main().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
