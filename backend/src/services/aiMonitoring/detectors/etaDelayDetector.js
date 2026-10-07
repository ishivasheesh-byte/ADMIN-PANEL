const {
  ETA_DELAY_PERCENTAGE_THRESHOLD,
  ETA_DELAY_MINUTES_THRESHOLD,
  ALERT_TYPES,
  ALERT_SEVERITIES,
} = require('../constants');

/**
 * Detects significant arrival delay compared against original planned ETA
 */
function evaluateEtaDelay({ rideId, expectedEtaSeconds, currentEtaSeconds, startedAt }) {
  if (!rideId || !expectedEtaSeconds || !currentEtaSeconds || expectedEtaSeconds <= 0) {
    return null;
  }

  const delaySeconds = currentEtaSeconds - expectedEtaSeconds;
  if (delaySeconds <= 0) return null;

  const delayPercentage = Math.round((delaySeconds / expectedEtaSeconds) * 100);
  const delayMinutes = Math.round(delaySeconds / 60);

  if (
    delayPercentage >= ETA_DELAY_PERCENTAGE_THRESHOLD ||
    delayMinutes >= ETA_DELAY_MINUTES_THRESHOLD
  ) {
    const isSevere = delayPercentage >= 60 || delayMinutes >= 30;
    return {
      type: ALERT_TYPES.ETA_DELAY,
      severity: isSevere ? ALERT_SEVERITIES.HIGH : ALERT_SEVERITIES.WARNING,
      title: isSevere ? 'Severe Trip ETA Delay' : 'Trip ETA Delayed',
      description: `Ride ETA is delayed by ${delayMinutes} minutes (${delayPercentage}% beyond expected duration).`,
      confidence: Math.min(0.95, 0.82 + (delayPercentage / 200)),
      evidence: {
        expectedEtaSeconds,
        currentEtaSeconds,
        delaySeconds,
        delayMinutes,
        delayPercentage,
        thresholdPercentage: ETA_DELAY_PERCENTAGE_THRESHOLD,
        thresholdMinutes: ETA_DELAY_MINUTES_THRESHOLD,
        startedAt: startedAt || null,
        detectedAt: new Date().toISOString(),
      },
    };
  }

  return null;
}

module.exports = {
  evaluateEtaDelay,
};
