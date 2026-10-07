const { haversineDistanceMeters } = require('../geometryUtils');
const {
  GPS_AGING_THRESHOLD_SECONDS,
  GPS_STALE_THRESHOLD_SECONDS,
  GPS_CRITICAL_THRESHOLD_SECONDS,
  GPS_MAX_ACCURACY_METERS,
  TELEPORT_MAX_SPEED_KMH,
  ALERT_TYPES,
  ALERT_SEVERITIES,
} = require('../constants');

// Previous ping storage per driver: driverId -> { lat, lng, timestamp }
const lastPings = new Map();

/**
 * Validates GPS telemetry quality, timestamp freshness, accuracy, and coordinate plausibility
 */
function evaluateGpsHealth({ driverId, currentPoint, previousPoint }) {
  if (!currentPoint) return null;

  const now = Date.now();
  const rawTs = currentPoint.timestamp ? new Date(currentPoint.timestamp).getTime() : now;
  const ageSeconds = Math.max(0, Math.round((now - rawTs) / 1000));

  // 1. Stale / Critical GPS Delay
  if (ageSeconds >= GPS_STALE_THRESHOLD_SECONDS) {
    const isCritical = ageSeconds >= GPS_CRITICAL_THRESHOLD_SECONDS;
    return {
      type: ALERT_TYPES.GPS_ISSUE,
      severity: isCritical ? ALERT_SEVERITIES.CRITICAL : ALERT_SEVERITIES.WARNING,
      title: isCritical ? 'Critical GPS Telemetry Loss' : 'Stale GPS Signal',
      description: `Driver telemetry has not updated for ${ageSeconds} seconds (${isCritical ? 'critical outage' : 'stale signal'}).`,
      confidence: 0.95,
      evidence: {
        issueSubtype: 'stale_gps',
        ageSeconds,
        thresholdSeconds: GPS_STALE_THRESHOLD_SECONDS,
        lastReportedAt: new Date(rawTs).toISOString(),
        detectedAt: new Date().toISOString(),
      },
    };
  }

  // 2. Unusually Poor Accuracy
  const accuracy = Number(currentPoint.accuracy || 0);
  if (accuracy > GPS_MAX_ACCURACY_METERS) {
    return {
      type: ALERT_TYPES.GPS_ISSUE,
      severity: ALERT_SEVERITIES.INFO,
      title: 'Low GPS Accuracy',
      description: `GPS accuracy radius degraded to ${Math.round(accuracy)}m (threshold: ${GPS_MAX_ACCURACY_METERS}m).`,
      confidence: 0.88,
      evidence: {
        issueSubtype: 'low_accuracy',
        accuracyMeters: Math.round(accuracy),
        thresholdMeters: GPS_MAX_ACCURACY_METERS,
        detectedAt: new Date().toISOString(),
      },
    };
  }

  // 3. Teleportation / Impossible Speed Jump
  const prev = previousPoint || (driverId ? lastPings.get(String(driverId)) : null);
  if (prev && prev.lat != null && prev.lng != null && currentPoint.lat != null && currentPoint.lng != null) {
    const prevTs = prev.timestamp ? new Date(prev.timestamp).getTime() : (now - 5000);
    const elapsedSeconds = Math.max(1, (rawTs - prevTs) / 1000);

    if (elapsedSeconds < 60) {
      const distanceMeters = haversineDistanceMeters(prev.lat, prev.lng, currentPoint.lat, currentPoint.lng);
      const impliedSpeedKmh = Math.round((distanceMeters / elapsedSeconds) * 3.6);

      if (impliedSpeedKmh > TELEPORT_MAX_SPEED_KMH) {
        return {
          type: ALERT_TYPES.GPS_ISSUE,
          severity: ALERT_SEVERITIES.HIGH,
          title: 'Implausible Coordinate Jump',
          description: `Vehicle position jumped ${Math.round(distanceMeters)}m in ${Math.round(elapsedSeconds)}s (implied speed ${impliedSpeedKmh} km/h). Potential GPS spoofing or cell-tower jump.`,
          confidence: 0.92,
          evidence: {
            issueSubtype: 'coordinate_jump',
            distanceMeters: Math.round(distanceMeters),
            elapsedSeconds: Math.round(elapsedSeconds),
            impliedSpeedKmh,
            previousPoint: { lat: prev.lat, lng: prev.lng },
            currentPoint: { lat: currentPoint.lat, lng: currentPoint.lng },
            detectedAt: new Date().toISOString(),
          },
        };
      }
    }
  }

  if (driverId && currentPoint.lat != null && currentPoint.lng != null) {
    lastPings.set(String(driverId), {
      lat: currentPoint.lat,
      lng: currentPoint.lng,
      timestamp: rawTs,
    });
  }

  return null;
}

module.exports = {
  evaluateGpsHealth,
};
