const { ALERT_TYPES, ALERT_SEVERITIES } = require('../constants');

/**
 * Normalizes critical SOS events into safety alert signals
 */
function evaluateSosEvent({ sosId, rideId, driverId, triggeredBy, reason, location }) {
  return {
    type: ALERT_TYPES.SOS,
    severity: ALERT_SEVERITIES.CRITICAL,
    title: 'EMERGENCY SOS TRIGGERED',
    description: reason || 'SOS emergency alert raised on active ride.',
    confidence: 1.0,
    evidence: {
      sosId,
      rideId,
      driverId,
      triggeredBy: triggeredBy || 'customer',
      reason: reason || 'Emergency triggered',
      location: location || null,
      detectedAt: new Date().toISOString(),
    },
  };
}

module.exports = {
  evaluateSosEvent,
};
