const { haversineDistanceMeters } = require('../geometryUtils');
const { ALERT_TYPES, ALERT_SEVERITIES } = require('../constants');

// Tracks distance history per ride: rideId -> [ { distMeters, timestamp, point } ]
const destDistanceTrackers = new Map();
const CONSECUTIVE_INCREASE_THRESHOLD = 3;
const MIN_INCREASE_METERS = 600;

/**
 * Detects anomalous movement steadily increasing distance away from destination
 */
function evaluateDestinationDeviation({ rideId, status, currentPoint, destination }) {
  if (!rideId || !currentPoint || !destination || status !== 'in_progress') {
    if (rideId && status !== 'in_progress') {
      destDistanceTrackers.delete(String(rideId));
    }
    return null;
  }

  if (destination.lat == null || destination.lng == null) return null;

  const currentDist = haversineDistanceMeters(
    currentPoint.lat,
    currentPoint.lng,
    destination.lat,
    destination.lng
  );

  const trackerKey = String(rideId);
  const history = destDistanceTrackers.get(trackerKey) || [];

  history.push({
    distMeters: currentDist,
    timestamp: Date.now(),
    point: { lat: currentPoint.lat, lng: currentPoint.lng },
  });

  // Keep last 6 pings
  if (history.length > 6) {
    history.shift();
  }
  destDistanceTrackers.set(trackerKey, history);

  if (history.length >= CONSECUTIVE_INCREASE_THRESHOLD) {
    let consecutiveIncreases = 0;
    for (let i = history.length - 1; i > history.length - CONSECUTIVE_INCREASE_THRESHOLD; i--) {
      if (history[i].distMeters > history[i - 1].distMeters + 50) {
        consecutiveIncreases++;
      }
    }

    const netIncrease = history[history.length - 1].distMeters - history[0].distMeters;

    if (
      consecutiveIncreases >= CONSECUTIVE_INCREASE_THRESHOLD - 1 &&
      netIncrease >= MIN_INCREASE_METERS
    ) {
      const netKm = +(netIncrease / 1000).toFixed(2);
      const currentDistKm = +(currentDist / 1000).toFixed(2);

      return {
        type: ALERT_TYPES.DESTINATION_DEVIATION,
        severity: ALERT_SEVERITIES.HIGH,
        title: 'Moving Away From Destination',
        description: `Vehicle is moving in reverse direction away from dropoff location (+${netKm} km over consecutive updates).`,
        confidence: 0.88,
        evidence: {
          netIncreaseMeters: Math.round(netIncrease),
          currentDistanceKm: currentDistKm,
          currentLocation: { lat: currentPoint.lat, lng: currentPoint.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          detectedAt: new Date().toISOString(),
        },
      };
    }
  }

  return null;
}

function resetDestinationTracker(rideId) {
  if (rideId) destDistanceTrackers.delete(String(rideId));
}

module.exports = {
  evaluateDestinationDeviation,
  resetDestinationTracker,
};
