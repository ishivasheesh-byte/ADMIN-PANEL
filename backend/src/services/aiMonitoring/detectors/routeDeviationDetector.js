const { distanceFromRouteMeters, decodePolyline } = require('../geometryUtils');
const {
  ROUTE_DEVIATION_METERS,
  ROUTE_DEVIATION_SEVERE_METERS,
  ROUTE_DEVIATION_CONSECUTIVE_POINTS,
  ALERT_TYPES,
  ALERT_SEVERITIES,
} = require('../constants');

// In-memory tracker for consecutive deviations per ride: rideId -> { count: number, lastDistance: number }
const deviationTrackers = new Map();

/**
 * Detects route deviations based on consecutive GPS pings exceeding distance threshold
 */
function evaluateRouteDeviation({ rideId, currentPoint, plannedPolyline }) {
  if (!rideId || !currentPoint || !plannedPolyline) {
    return null;
  }

  const routePoints = Array.isArray(plannedPolyline)
    ? plannedPolyline
    : decodePolyline(plannedPolyline);

  if (routePoints.length < 2) return null;

  const distanceMeters = Math.round(distanceFromRouteMeters(currentPoint, routePoints));
  const trackerKey = String(rideId);
  const currentTracker = deviationTrackers.get(trackerKey) || { count: 0, lastDistance: 0 };

  if (distanceMeters > ROUTE_DEVIATION_METERS) {
    currentTracker.count += 1;
    currentTracker.lastDistance = distanceMeters;
    deviationTrackers.set(trackerKey, currentTracker);

    if (currentTracker.count >= ROUTE_DEVIATION_CONSECUTIVE_POINTS) {
      const isSevere = distanceMeters >= ROUTE_DEVIATION_SEVERE_METERS;
      return {
        type: ALERT_TYPES.ROUTE_DEVIATION,
        severity: isSevere ? ALERT_SEVERITIES.HIGH : ALERT_SEVERITIES.WARNING,
        title: isSevere ? 'Severe Route Deviation' : 'Route Deviation Detected',
        description: `Vehicle is ${distanceMeters}m away from the planned route across ${currentTracker.count} consecutive updates.`,
        confidence: Math.min(0.95, 0.8 + currentTracker.count * 0.05),
        evidence: {
          distanceFromRouteMeters: distanceMeters,
          thresholdMeters: ROUTE_DEVIATION_METERS,
          consecutiveCount: currentTracker.count,
          currentLocation: {
            lat: currentPoint.lat,
            lng: currentPoint.lng,
            accuracy: currentPoint.accuracy || null,
          },
          detectedAt: new Date().toISOString(),
        },
      };
    }
  } else {
    // Reset tracker when back on track
    if (currentTracker.count > 0) {
      deviationTrackers.delete(trackerKey);
    }
  }

  return null;
}

function resetRouteDeviationTracker(rideId) {
  if (rideId) deviationTrackers.delete(String(rideId));
}

module.exports = {
  evaluateRouteDeviation,
  resetRouteDeviationTracker,
};
