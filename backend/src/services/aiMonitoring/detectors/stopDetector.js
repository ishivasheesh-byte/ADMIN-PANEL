const { haversineDistanceMeters } = require('../geometryUtils');
const {
  STOP_MAX_SPEED_KMH,
  STOP_MAX_SECONDS,
  STOP_DESTINATION_MIN_DISTANCE_METERS,
  ALERT_TYPES,
  ALERT_SEVERITIES,
} = require('../constants');

// In-memory stop tracker per ride: rideId -> { stoppedSince: timestamp, lastLat: number, lastLng: number }
const stopTrackers = new Map();

/**
 * Detects extended unauthorized or unexpected stops during active rides
 */
function evaluateStop({ rideId, status, currentPoint, destination }) {
  if (!rideId || !currentPoint) return null;

  // Only evaluate active in_progress rides (not waiting at pickup or completed)
  if (status !== 'in_progress') {
    stopTrackers.delete(String(rideId));
    return null;
  }

  const speed = Number(currentPoint.speed || 0);
  const now = currentPoint.timestamp ? new Date(currentPoint.timestamp).getTime() : Date.now();
  const trackerKey = String(rideId);
  const tracker = stopTrackers.get(trackerKey);

  // Check proximity to destination: if within 200m of dropoff, prolonged stop is likely arrival / dropoff
  if (destination && destination.lat != null && destination.lng != null) {
    const distToDropMeters = haversineDistanceMeters(
      currentPoint.lat,
      currentPoint.lng,
      destination.lat,
      destination.lng
    );
    if (distToDropMeters <= STOP_DESTINATION_MIN_DISTANCE_METERS) {
      stopTrackers.delete(trackerKey);
      return null;
    }
  }

  if (speed <= STOP_MAX_SPEED_KMH) {
    if (!tracker) {
      // Mark start of stationary period
      stopTrackers.set(trackerKey, {
        stoppedSince: now,
        lastLat: currentPoint.lat,
        lastLng: currentPoint.lng,
      });
      return null;
    }

    const durationSeconds = Math.round((now - tracker.stoppedSince) / 1000);
    const durationMinutes = +(durationSeconds / 60).toFixed(1);

    if (durationSeconds >= STOP_MAX_SECONDS) {
      const isSevere = durationSeconds >= STOP_MAX_SECONDS * 2; // > 10 minutes
      return {
        type: ALERT_TYPES.LONG_STOP,
        severity: isSevere ? ALERT_SEVERITIES.HIGH : ALERT_SEVERITIES.WARNING,
        title: isSevere ? 'Critical Extended Vehicle Stop' : 'Extended Stationary Stop',
        description: `Vehicle has remained stationary (speed: ${speed} km/h) for ${durationMinutes} minutes away from destination.`,
        confidence: Math.min(0.95, 0.85 + (durationSeconds - STOP_MAX_SECONDS) / 1000),
        evidence: {
          stoppedDurationSeconds: durationSeconds,
          stoppedDurationMinutes: durationMinutes,
          speed,
          thresholdSeconds: STOP_MAX_SECONDS,
          currentLocation: {
            lat: currentPoint.lat,
            lng: currentPoint.lng,
          },
          detectedAt: new Date().toISOString(),
        },
      };
    }
  } else {
    // Vehicle is moving again
    if (tracker) {
      stopTrackers.delete(trackerKey);
    }
  }

  return null;
}

function resetStopTracker(rideId) {
  if (rideId) stopTrackers.delete(String(rideId));
}

module.exports = {
  evaluateStop,
  resetStopTracker,
};
