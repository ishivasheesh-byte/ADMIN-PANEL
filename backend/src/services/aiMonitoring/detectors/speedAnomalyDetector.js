const {
  SPEED_LIMIT_KMH,
  SPEED_CRITICAL_KMH,
  ALERT_TYPES,
  ALERT_SEVERITIES,
} = require('../constants');

/**
 * Detects factual speed threshold exceedance.
 * NOTE: As per architectural guidelines, the system states factual measurements
 * ("Speed threshold exceeded") rather than accusatory or disciplinary statements.
 */
function evaluateSpeedAnomaly({ speed, location }) {
  const currentSpeed = Number(speed || 0);

  if (currentSpeed > SPEED_LIMIT_KMH) {
    const isCritical = currentSpeed >= SPEED_CRITICAL_KMH;
    return {
      type: ALERT_TYPES.SPEED_ANOMALY,
      severity: isCritical ? ALERT_SEVERITIES.HIGH : ALERT_SEVERITIES.WARNING,
      title: isCritical ? 'Critical Speed Threshold Exceeded' : 'Speed Threshold Exceeded',
      description: `Vehicle telemetry recorded speed of ${Math.round(currentSpeed)} km/h (threshold: ${SPEED_LIMIT_KMH} km/h).`,
      confidence: 0.94,
      evidence: {
        recordedSpeedKmh: Math.round(currentSpeed),
        thresholdKmh: SPEED_LIMIT_KMH,
        speedUnit: 'km/h',
        location: location || null,
        detectedAt: new Date().toISOString(),
      },
    };
  }

  return null;
}

module.exports = {
  evaluateSpeedAnomaly,
};
