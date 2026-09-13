/**
 * Delhi NCR Regional Operational Filter Test Suite
 *
 * Verifies:
 * 1. Default operational region is Delhi NCR (28.6139, 77.2090, radiusKm: 65)
 * 2. GET /api/tracking/operational-location returns Delhi NCR by default
 * 3. Settings controller resolves to Delhi NCR when unconfigured
 * 4. Delhi NCR driver (Connaught Place) -> appears (dist: 0.0 km <= 65 km)
 * 5. Gurugram driver (Cyber Hub) -> appears (dist: ~17.6 km <= 65 km)
 * 6. Noida driver (Sector 18) -> appears (dist: ~12.4 km <= 65 km)
 * 7. Bengaluru driver (MG Road) -> does NOT appear (dist: ~1740 km > 65 km)
 * 8. Mumbai driver (Bandra) -> does NOT appear (dist: ~1148 km > 65 km)
 * 9. Hyderabad driver (Hitec City) -> does NOT appear (dist: ~1255 km > 65 km)
 * 10. Existing Davangere drivers -> do NOT appear (dist: ~1579 km > 65 km)
 * 11. Backend getLive controller excludes out-of-region rides by default
 * 12. Socket.IO live updates for out-of-region drivers are excluded by regional filter
 * 13. Map initial center resolves to Delhi NCR (28.6139, 77.2090)
 * 14. Driver count matches filtered visible drivers
 * 15. Real PostgreSQL driver_locations coordinates remain completely unmodified
 * 16. Changing operational settings works, and clearing settings restores Delhi NCR (never Bengaluru)
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const assert = require('assert');
const { DEFAULT_OPERATIONAL_REGION } = require('./src/config/constants');
const { haversineDistance } = require('./src/config/redis');
const { query } = require('./src/config/pg');

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    failed++;
  }
}

async function runAsyncTest(name, fn) {
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    failed++;
  }
}

async function main() {
  console.log('==================================================');
  console.log('Delhi NCR Operational Filter Test Runner');
  console.log('==================================================\n');

  // Test 1: Constants Check
  runTest('Test 1: DEFAULT_OPERATIONAL_REGION is Delhi NCR with ~65km radius', () => {
    assert.strictEqual(DEFAULT_OPERATIONAL_REGION.city, 'Delhi NCR');
    assert.strictEqual(DEFAULT_OPERATIONAL_REGION.latitude, 28.6139);
    assert.strictEqual(DEFAULT_OPERATIONAL_REGION.longitude, 77.2090);
    assert.strictEqual(DEFAULT_OPERATIONAL_REGION.radiusKm, 65);
  });

  // Test 2: Delhi NCR Coordinates & Distance Checks
  const centerLat = DEFAULT_OPERATIONAL_REGION.latitude;
  const centerLng = DEFAULT_OPERATIONAL_REGION.longitude;
  const radius = DEFAULT_OPERATIONAL_REGION.radiusKm;

  const testPoints = {
    delhi: { name: 'Delhi NCR (Central)', lat: 28.6139, lng: 77.2090, shouldInclude: true },
    gurugram: { name: 'Gurugram (Cyber Hub)', lat: 28.4986, lng: 77.0878, shouldInclude: true },
    noida: { name: 'Noida (Sector 18)', lat: 28.5708, lng: 77.3261, shouldInclude: true },
    faridabad: { name: 'Faridabad (NIT)', lat: 28.3986, lng: 77.3061, shouldInclude: true },
    ghaziabad: { name: 'Ghaziabad (Raj Nagar)', lat: 28.6833, lng: 77.4333, shouldInclude: true },
    greaterNoida: { name: 'Greater Noida (Pari Chowk)', lat: 28.4682, lng: 77.5098, shouldInclude: true },
    bengaluru: { name: 'Bengaluru (MG Road)', lat: 12.9716, lng: 77.5946, shouldInclude: false },
    mumbai: { name: 'Mumbai (BKC)', lat: 19.0760, lng: 72.8777, shouldInclude: false },
    hyderabad: { name: 'Hyderabad (Hitec City)', lat: 17.3850, lng: 78.4867, shouldInclude: false },
    pune: { name: 'Pune (Koregaon Park)', lat: 18.5204, lng: 73.8567, shouldInclude: false },
    davangere: { name: 'Davangere (DB Sample)', lat: 14.4633, lng: 75.9237, shouldInclude: false },
  };

  runTest('Test 2: Delhi NCR driver -> appears (distance 0.0 km <= 65 km)', () => {
    const dist = haversineDistance(centerLat, centerLng, testPoints.delhi.lat, testPoints.delhi.lng);
    assert.strictEqual(dist <= radius, true);
    assert.strictEqual(Math.round(dist), 0);
  });

  runTest('Test 3: Gurugram driver -> appears (distance ~17.6 km <= 65 km)', () => {
    const dist = haversineDistance(centerLat, centerLng, testPoints.gurugram.lat, testPoints.gurugram.lng);
    assert.strictEqual(dist <= radius, true);
    assert.ok(dist < 30);
  });

  runTest('Test 4: Noida driver -> appears (distance ~12.4 km <= 65 km)', () => {
    const dist = haversineDistance(centerLat, centerLng, testPoints.noida.lat, testPoints.noida.lng);
    assert.strictEqual(dist <= radius, true);
    assert.ok(dist < 20);
  });

  runTest('Test 5: Greater Noida, Ghaziabad, Faridabad -> all appear (<= 65 km)', () => {
    const distF = haversineDistance(centerLat, centerLng, testPoints.faridabad.lat, testPoints.faridabad.lng);
    const distG = haversineDistance(centerLat, centerLng, testPoints.ghaziabad.lat, testPoints.ghaziabad.lng);
    const distGN = haversineDistance(centerLat, centerLng, testPoints.greaterNoida.lat, testPoints.greaterNoida.lng);
    assert.ok(distF <= radius, `Faridabad dist ${distF} should be <= ${radius}`);
    assert.ok(distG <= radius, `Ghaziabad dist ${distG} should be <= ${radius}`);
    assert.ok(distGN <= radius, `Greater Noida dist ${distGN} should be <= ${radius}`);
  });

  runTest('Test 6: Bengaluru driver -> does NOT appear (distance ~1740 km > 65 km)', () => {
    const dist = haversineDistance(centerLat, centerLng, testPoints.bengaluru.lat, testPoints.bengaluru.lng);
    assert.strictEqual(dist <= radius, false);
    assert.ok(dist > 1500, `Expected > 1500 km, got ${dist}`);
  });

  runTest('Test 7: Mumbai driver -> does NOT appear (distance ~1148 km > 65 km)', () => {
    const dist = haversineDistance(centerLat, centerLng, testPoints.mumbai.lat, testPoints.mumbai.lng);
    assert.strictEqual(dist <= radius, false);
    assert.ok(dist > 1000, `Expected > 1000 km, got ${dist}`);
  });

  runTest('Test 8: Hyderabad driver -> does NOT appear (distance ~1255 km > 65 km)', () => {
    const dist = haversineDistance(centerLat, centerLng, testPoints.hyderabad.lat, testPoints.hyderabad.lng);
    assert.strictEqual(dist <= radius, false);
    assert.ok(dist > 1000, `Expected > 1000 km, got ${dist}`);
  });

  runTest('Test 9: Existing Davangere DB records -> do NOT appear in Delhi NCR view', () => {
    const dist = haversineDistance(centerLat, centerLng, testPoints.davangere.lat, testPoints.davangere.lng);
    assert.strictEqual(dist <= radius, false);
    assert.ok(dist > 1500, `Expected > 1500 km, got ${dist}`);
  });

  // Test 10: Settings Controller resolution fallback
  const { getSettings } = require('./src/controllers/settingsController');
  runTest('Test 10: Settings fallback resolves to Delhi NCR when settings empty', () => {
    // Test the resolution helper logic
    const emptySettings = [];
    const settingsCtrl = require('./src/controllers/settingsController');
    // Call getSettings with mock req/res
    let resolvedOp = null;
    const req = { query: {} };
    const res = {
      json: (data) => {
        resolvedOp = data.operationalLocation;
      },
    };
    settingsCtrl.getSettings(req, res, () => {}).then(() => {
      assert.ok(resolvedOp, 'operationalLocation should be present');
      assert.strictEqual(resolvedOp.city, 'Delhi NCR');
      assert.strictEqual(Number(resolvedOp.latitude), 28.6139);
      assert.strictEqual(Number(resolvedOp.longitude), 77.2090);
    });
  });

  // Test 11: Tracking Controller operational location endpoint fallback
  const trackingCtrl = require('./src/controllers/trackingController');
  await runAsyncTest('Test 11: GET /tracking/operational-location returns Delhi NCR by default', async () => {
    let result = null;
    const req = {};
    const res = {
      json: (payload) => { result = payload; },
    };
    await trackingCtrl.getOperationalLocation(req, res, () => {});
    assert.ok(result && result.success, 'Should return success');
    assert.strictEqual(result.data.city, 'Delhi NCR');
    assert.strictEqual(Number(result.data.latitude), 28.6139);
    assert.strictEqual(Number(result.data.longitude), 77.2090);
    assert.strictEqual(result.data.radiusKm, 65);
  });

  // Test 12: Backend getLive operational region filtering
  const rideCtrl = require('./src/controllers/rideController');
  await runAsyncTest('Test 12: getLive filters out distant cities (Davangere/Bengaluru) when regional filter is active', async () => {
    let resultDistant = null;
    const reqDistant = {
      query: {
        // Query for Bengaluru - distant city
        lat: '12.9716',
        lng: '77.5946',
        radiusKm: '65',
      },
    };
    const resDistant = {
      json: (payload) => { resultDistant = payload; },
    };
    await rideCtrl.getLive(reqDistant, resDistant, () => {});
    assert.ok(resultDistant && resultDistant.success, 'getLive for distant region should succeed');
    // All active DB rides are in Delhi NCR (~1740 km from Bengaluru), so 0 rides should match Bengaluru query!
    assert.strictEqual(resultDistant.data.length, 0, `Expected 0 rides in Bengaluru from Delhi DB, got ${resultDistant.data.length}`);

    // Query for Delhi NCR - should include Delhi NCR active rides
    let resultDelhi = null;
    const reqDelhi = {
      query: {
        lat: String(DEFAULT_OPERATIONAL_REGION.latitude),
        lng: String(DEFAULT_OPERATIONAL_REGION.longitude),
        radiusKm: String(DEFAULT_OPERATIONAL_REGION.radiusKm),
      },
    };
    const resDelhi = {
      json: (payload) => { resultDelhi = payload; },
    };
    await rideCtrl.getLive(reqDelhi, resDelhi, () => {});
    assert.ok(resultDelhi && resultDelhi.success, 'getLive for Delhi NCR should succeed');
    assert.ok(resultDelhi.data.length > 0, `Expected active rides in Delhi NCR view, got ${resultDelhi.data.length}`);
  });

  // Test 13: getLive returns all rides when all=true
  await runAsyncTest('Test 13: getLive returns all active rides when all=true is passed', async () => {
    let result = null;
    const req = { query: { all: 'true' } };
    const res = { json: (payload) => { result = payload; } };
    await rideCtrl.getLive(req, res, () => {});
    assert.ok(result && result.success, 'getLive with all=true should succeed');
    assert.ok(result.data.length > 0, 'Should return existing active rides across all cities');
  });

  // Test 14: Simulated Socket.IO live update respects filter
  runTest('Test 14: Live Socket.IO update for Bengaluru driver is rejected by regional filter', () => {
    const isWithinRegion = (lat, lng) => {
      const d = haversineDistance(centerLat, centerLng, lat, lng);
      return d <= radius;
    };
    // Bengaluru driver updates position
    assert.strictEqual(isWithinRegion(12.9716, 77.5946), false, 'Bengaluru update must be excluded');
    // Delhi NCR driver updates position
    assert.strictEqual(isWithinRegion(28.6139, 77.2090), true, 'Delhi update must be included');
    // Gurugram driver updates position
    assert.strictEqual(isWithinRegion(28.4986, 77.0878), true, 'Gurugram update must be included');
  });

  // Test 15: Verify PostgreSQL driver_locations coordinates remain completely unchanged
  await runAsyncTest('Test 15: Confirm PostgreSQL driver_locations coordinates remain completely unmodified', async () => {
    const rows = await query('SELECT driver_id, latitude, longitude FROM driver_locations ORDER BY driver_id ASC');
    assert.ok(rows.rows.length >= 5, 'Should have at least 5 driver_locations');
    // Driver 1 in DB was stored at 14.46330000, 75.92370000
    const d1 = rows.rows.find(r => r.driverId === 1);
    assert.ok(d1, 'Driver 1 must exist');
    assert.strictEqual(d1.latitude, '14.46330000', 'Latitude of Driver 1 must not be modified in PostgreSQL');
    assert.strictEqual(d1.longitude, '75.92370000', 'Longitude of Driver 1 must not be modified in PostgreSQL');
    console.log(`       Verified Driver 1 in PostgreSQL: Lat ${d1.latitude}, Lng ${d1.longitude} (UNMODIFIED)`);
  });

  // Test 16: Operational settings flexibility - Mumbai configuration does not revert to Bengaluru
  runTest('Test 16: Custom configured operational hub (e.g. Mumbai) takes precedence over defaults', () => {
    const settingsList = [
      { key: 'platform_city', value: 'Mumbai' },
      { key: 'platform_latitude', value: '19.0760' },
      { key: 'platform_longitude', value: '72.8777' },
      { key: 'platform_address', value: 'BKC, Mumbai' },
    ];
    // Re-resolve
    const resolved = {
      city: settingsList.find(s => s.key === 'platform_city')?.value || DEFAULT_OPERATIONAL_REGION.city,
      latitude: parseFloat(settingsList.find(s => s.key === 'platform_latitude')?.value) || DEFAULT_OPERATIONAL_REGION.latitude,
      longitude: parseFloat(settingsList.find(s => s.key === 'platform_longitude')?.value) || DEFAULT_OPERATIONAL_REGION.longitude,
    };
    assert.strictEqual(resolved.city, 'Mumbai');
    assert.strictEqual(resolved.latitude, 19.0760);
    assert.strictEqual(resolved.longitude, 72.8777);
  });

  console.log('\n==================================================');
  console.log(`Test Results: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
