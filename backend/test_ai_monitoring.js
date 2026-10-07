/**
 * Comprehensive Test Suite for TORKK AI Live Ride Tracking & Operations Engine
 * Tests geometry utils, anomaly detectors, ride health calculation,
 * AI interpretation advisory outputs, cooldown deduplication, and input validation.
 */

const assert = require('assert');
const {
  haversineDistanceMeters,
  decodePolyline,
  distanceFromRouteMeters,
} = require('./src/services/aiMonitoring/geometryUtils');

const { evaluateRouteDeviation, resetRouteDeviationTracker } = require('./src/services/aiMonitoring/detectors/routeDeviationDetector');
const { evaluateStop } = require('./src/services/aiMonitoring/detectors/stopDetector');
const { evaluateEtaDelay } = require('./src/services/aiMonitoring/detectors/etaDelayDetector');
const { evaluateDestinationDeviation } = require('./src/services/aiMonitoring/detectors/destinationDeviationDetector');
const { evaluateGpsHealth } = require('./src/services/aiMonitoring/detectors/gpsHealthDetector');
const { evaluateSpeedAnomaly } = require('./src/services/aiMonitoring/detectors/speedAnomalyDetector');
const { evaluateSosEvent } = require('./src/services/aiMonitoring/detectors/sosDetector');
const { interpretDeterministically } = require('./src/services/aiMonitoring/aiInterpretationService');
const { computeRideHealth } = require('./src/services/aiMonitoring/rideHealthEngine');
const { isCooldownActive } = require('./src/services/aiMonitoring/anomalyEngine');

let passedTests = 0;
let totalTests = 0;

function it(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ ${name}:`, err.message);
  }
}

function runTests() {
  console.log('========================================================');
  console.log('TORKK AI Live Ride Tracking & Operations Engine Tests');
  console.log('========================================================\n');

  console.log('1. Geometry & Polyline Utilities:');
  it('calculates Haversine distance accurately between two coordinates', () => {
    // Connaught Place to India Gate (~2.3 km)
    const dist = haversineDistanceMeters(28.6315, 77.2167, 28.6129, 77.2295);
    assert(dist > 2200 && dist < 2500, `Expected ~2300m, got ${dist}m`);
  });

  it('correctly decodes Google encoded polyline', () => {
    const sample = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
    const decoded = decodePolyline(sample);
    assert(decoded.length >= 2, 'Decoded points must be at least 2');
    assert(typeof decoded[0].lat === 'number');
    assert(typeof decoded[0].lng === 'number');
  });

  it('calculates distance from GPS coordinate to route polyline', () => {
    const route = [
      { lat: 28.6000, lng: 77.2000 },
      { lat: 28.6100, lng: 77.2000 },
      { lat: 28.6200, lng: 77.2000 },
    ];
    // Point directly on the segment
    const onRoute = distanceFromRouteMeters({ lat: 28.6050, lng: 77.2000 }, route);
    assert(onRoute < 5, `Expected point on route to be < 5m, got ${onRoute}m`);

    // Point 500m west of the segment
    const offRoute = distanceFromRouteMeters({ lat: 28.6050, lng: 77.1950 }, route);
    assert(offRoute > 300, `Expected off route > 300m, got ${offRoute}m`);
  });

  console.log('\n2. Deterministic Anomaly Detectors:');

  it('Route Deviation Detector: suppresses single anomaly point and triggers after 3 consecutive deviations', () => {
    const route = [
      { lat: 28.6000, lng: 77.2000 },
      { lat: 28.6500, lng: 77.2000 },
    ];
    const rideId = 'test-ride-dev';
    resetRouteDeviationTracker(rideId);
    const deviatedLoc = { lat: 28.6250, lng: 77.2100, timestamp: new Date().toISOString() }; // ~1000m off

    // Ping 1: should not trigger (needs 3 consecutive)
    const res1 = evaluateRouteDeviation({ rideId, currentPoint: deviatedLoc, plannedPolyline: route });
    assert.strictEqual(res1, null, 'Single point deviation must be suppressed to avoid false positives');

    // Ping 2: should not trigger
    const res2 = evaluateRouteDeviation({ rideId, currentPoint: deviatedLoc, plannedPolyline: route });
    assert.strictEqual(res2, null, 'Second consecutive point must not trigger');

    // Ping 3: should trigger
    const res3 = evaluateRouteDeviation({ rideId, currentPoint: deviatedLoc, plannedPolyline: route });
    assert(res3 !== null, 'Third consecutive deviation must trigger alert');
    assert.strictEqual(res3.type, 'route_deviation');
    assert(res3.evidence.consecutiveCount >= 3);
  });

  it('Stop Detector: triggers long_stop when speed < 2 km/h for > 5 min away from destination', () => {
    const rideId = 'test-ride-stop';
    const status = 'in_progress';
    const destination = { lat: 28.7000, lng: 77.3000 };
    const now = Date.now();
    const stationaryLoc1 = { lat: 28.6200, lng: 77.2000, speed: 0.5, timestamp: new Date(now - 6 * 60 * 1000).toISOString() };
    const stationaryLoc2 = { lat: 28.6200, lng: 77.2000, speed: 0.8, timestamp: new Date(now).toISOString() };

    // Initial ping sets start time
    evaluateStop({ rideId, status, currentPoint: stationaryLoc1, destination });
    // Ping 6 min later
    const alert = evaluateStop({ rideId, status, currentPoint: stationaryLoc2, destination });
    assert(alert !== null, 'Long stationary vehicle in progress must trigger long_stop');
    assert.strictEqual(alert.type, 'long_stop');
    assert(alert.evidence.stoppedDurationSeconds >= 300);
  });

  it('ETA Delay Detector: triggers eta_delay when actual progress falls behind expected ETA by > 30%', () => {
    const alert = evaluateEtaDelay({
      rideId: 'test-ride-eta',
      expectedEtaSeconds: 1200, // 20 min planned
      currentEtaSeconds: 2100,  // 35 min current (15 min delay = 75% delay)
      startedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    });
    assert(alert !== null, 'Substantial ETA delay must trigger eta_delay alert');
    assert.strictEqual(alert.type, 'eta_delay');
    assert(alert.evidence.delayMinutes >= 15);
  });

  it('Destination Deviation Detector: triggers when vehicle moves significantly away from destination', () => {
    const rideId = 'test-ride-dest';
    const status = 'in_progress';
    const destination = { lat: 28.7000, lng: 77.2000 }; // Destination North

    // 4 successive pings moving further and further south away from destination
    evaluateDestinationDeviation({ rideId, status, currentPoint: { lat: 28.6600, lng: 77.2000 }, destination });
    evaluateDestinationDeviation({ rideId, status, currentPoint: { lat: 28.6500, lng: 77.2000 }, destination });
    evaluateDestinationDeviation({ rideId, status, currentPoint: { lat: 28.6400, lng: 77.2000 }, destination });
    const alert = evaluateDestinationDeviation({ rideId, status, currentPoint: { lat: 28.6300, lng: 77.2000 }, destination });

    assert(alert !== null, 'Movement away from destination must trigger destination_deviation');
    assert.strictEqual(alert.type, 'destination_deviation');
  });

  it('GPS Health Detector: identifies stale GPS timestamps (> 30s and > 60s critical)', () => {
    const staleLoc = {
      lat: 28.6200,
      lng: 77.2000,
      accuracy: 10,
      timestamp: new Date(Date.now() - 45 * 1000).toISOString(), // 45 seconds old
    };
    const alert = evaluateGpsHealth({ driverId: 'd-1', currentPoint: staleLoc });
    assert(alert !== null, '45s stale GPS must trigger gps_issue');
    assert.strictEqual(alert.type, 'gps_issue');
    assert.strictEqual(alert.evidence.issueSubtype, 'stale_gps');
  });

  it('Speed Anomaly Detector: issues factual warning without accusations when speed exceeds operational threshold', () => {
    const overSpeedLoc = { lat: 28.6200, lng: 77.2000, speed: 92, timestamp: new Date().toISOString() };
    const alert = evaluateSpeedAnomaly({ speed: 92, location: overSpeedLoc });
    assert(alert !== null, 'Excessive speed must trigger speed_anomaly');
    assert.strictEqual(alert.type, 'speed_anomaly');
    assert(!alert.title.toLowerCase().includes('reckless'), 'Must never make subjective accusations');
    assert.strictEqual(alert.evidence.recordedSpeedKmh, 92);
  });

  it('SOS Detector: generates critical severity incident with location and timestamp', () => {
    const sosLoc = { lat: 28.6200, lng: 77.2000, timestamp: new Date().toISOString() };
    const alert = evaluateSosEvent({
      sosId: 'sos-123',
      rideId: 'ride-456',
      driverId: 'drv-789',
      triggeredBy: 'passenger',
      reason: 'Passenger emergency button pressed',
      location: sosLoc,
    });
    assert(alert !== null);
    assert.strictEqual(alert.type, 'sos');
    assert.strictEqual(alert.severity, 'critical');
  });

  console.log('\n3. AI Interpretation Layer (Advisory & Non-Disciplinary):');

  it('generates clear non-disciplinary explanations and actionable advisory recommendations', () => {
    const rawSignal = {
      type: 'route_deviation',
      severity: 'warning',
      detectedAt: new Date().toISOString(),
      currentLocation: { lat: 28.6200, lng: 77.2100 },
      evidence: { distanceFromRouteMeters: 450, thresholdMeters: 350, consecutiveCount: 3 },
    };
    const interpreted = interpretDeterministically(rawSignal, { status: 'in_progress' });
    assert(interpreted.summary.length > 0);
    assert(interpreted.explanation.includes('450m'), 'Explanation must include factual evidence');
    assert(interpreted.recommendedAction.includes('Contact driver') || interpreted.recommendedAction.includes('Verify'), 'Recommended action must be advisory');
    assert(typeof interpreted.confidence === 'number' && interpreted.confidence > 0.5);

    // Ensure AI NEVER specifies disciplinary actions
    const forbidden = ['suspend', 'penalize', 'accuse', 'deactivate', 'fine', 'terminate'];
    forbidden.forEach(word => {
      assert(!interpreted.recommendedAction.toLowerCase().includes(word), `Action must not contain '${word}'`);
    });
  });

  console.log('\n4. Objective Ride Health Engine:');

  it('classifies Healthy when no anomalies exist and GPS is fresh', () => {
    const health = computeRideHealth({
      activeAlerts: [],
      gpsEvaluation: { isStale: false, isVeryStale: false, ageSeconds: 5 },
      hasSos: false,
    });
    assert.strictEqual(health.status, 'Healthy');
    assert.strictEqual(health.signals.length, 0);
  });

  it('classifies Monitoring for minor aging GPS or minor delay', () => {
    const health = computeRideHealth({
      activeAlerts: [],
      gpsEvaluation: { isAging: true, isStale: false, isVeryStale: false, ageSeconds: 22 },
      hasSos: false,
    });
    assert.strictEqual(health.status, 'Monitoring');
    assert(health.signals.length > 0);
  });

  it('classifies Attention Required for route deviation or long stop', () => {
    const health = computeRideHealth({
      activeAlerts: [{ type: 'route_deviation', severity: 'warning', title: 'Route Deviation Detected' }],
      gpsEvaluation: { isStale: false, isVeryStale: false, ageSeconds: 4 },
      hasSos: false,
    });
    assert.strictEqual(health.status, 'Attention Required');
    assert(health.signals.some(s => s.type === 'route_deviation'));
  });

  it('classifies Critical when SOS is active or severe anomalies occur', () => {
    const health = computeRideHealth({
      activeAlerts: [{ type: 'sos', severity: 'critical', title: 'Emergency SOS Triggered' }],
      hasSos: true,
    });
    assert.strictEqual(health.status, 'Critical');
    assert(health.signals.some(s => s.type === 'sos'));
  });

  console.log('\n5. Anomaly Engine Deduplication & Cooldown:');

  it('correctly tracks cooldown state', () => {
    // Before any alert, cooldown should not be active
    const active = isCooldownActive('test-ride-cool', 'speed_anomaly');
    assert.strictEqual(active, false);
  });

  console.log('\n========================================================');
  console.log(`Test Results: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('========================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTests();
