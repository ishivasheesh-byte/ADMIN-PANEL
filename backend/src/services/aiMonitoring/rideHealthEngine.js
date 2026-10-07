/**
 * Deterministic Ride Health Engine
 *
 * Computes objective operational health state for active rides:
 * - Healthy
 * - Monitoring
 * - Attention Required
 * - Critical
 *
 * Includes an array of contributing factual signals so operators understand
 * exactly why a ride has a particular health status.
 */

const { RIDE_HEALTH, ALERT_SEVERITIES } = require('./constants');

/**
 * Calculates health state based on active alerts and GPS telemetry
 *
 * @param {Object} options
 * @param {Array} options.activeAlerts - Active un-resolved alerts for this ride
 * @param {Object} options.gpsEvaluation - Freshness / sanity evaluation from locationFreshness
 * @param {Object} options.etaInfo - Current ETA progress info { delayPercentage, delayMinutes }
 * @param {boolean} options.hasSos - Whether active SOS exists
 */
function computeRideHealth({ activeAlerts = [], gpsEvaluation = null, etaInfo = null, hasSos = false }) {
  const contributingSignals = [];

  // 1. Check SOS
  if (hasSos || activeAlerts.some((a) => a.type === 'sos' && a.status !== 'resolved')) {
    contributingSignals.push({
      type: 'sos',
      severity: ALERT_SEVERITIES.CRITICAL,
      description: 'Emergency SOS is active on this ride',
    });
  }

  // 2. Check active alerts
  for (const alert of activeAlerts) {
    if (alert.status === 'resolved') continue;
    if (alert.type === 'sos') continue; // already added

    contributingSignals.push({
      type: alert.type,
      severity: alert.severity || ALERT_SEVERITIES.WARNING,
      description: alert.title || alert.description,
      detectedAt: alert.createdAt || alert.created_at,
    });
  }

  // 3. Check GPS Telemetry if not already covered in activeAlerts
  if (gpsEvaluation) {
    if (gpsEvaluation.isVeryStale) {
      if (!contributingSignals.some((s) => s.type === 'gps_issue')) {
        contributingSignals.push({
          type: 'gps_issue',
          severity: ALERT_SEVERITIES.CRITICAL,
          description: `Critical telemetry loss (no GPS updates for ${gpsEvaluation.ageSeconds || 60}+ seconds)`,
        });
      }
    } else if (gpsEvaluation.isStale) {
      if (!contributingSignals.some((s) => s.type === 'gps_issue')) {
        contributingSignals.push({
          type: 'gps_issue',
          severity: ALERT_SEVERITIES.WARNING,
          description: `Stale GPS signal (last update ${gpsEvaluation.ageSeconds || 30}s ago)`,
        });
      }
    } else if (gpsEvaluation.isAging) {
      if (!contributingSignals.some((s) => s.type === 'gps_issue')) {
        contributingSignals.push({
          type: 'gps_issue',
          severity: ALERT_SEVERITIES.INFO,
          description: `GPS signal aging (${gpsEvaluation.ageSeconds || 15}s)`,
        });
      }
    }
  }

  // 4. Derive Health Status
  const criticalCount = contributingSignals.filter((s) => s.severity === ALERT_SEVERITIES.CRITICAL).length;
  const highCount = contributingSignals.filter((s) => s.severity === ALERT_SEVERITIES.HIGH).length;
  const warningCount = contributingSignals.filter((s) => s.severity === ALERT_SEVERITIES.WARNING).length;
  const infoCount = contributingSignals.filter((s) => s.severity === ALERT_SEVERITIES.INFO).length;

  let healthStatus = RIDE_HEALTH.HEALTHY;
  let score = 100;

  if (criticalCount > 0 || highCount >= 2) {
    healthStatus = RIDE_HEALTH.CRITICAL;
    score = Math.max(10, 30 - criticalCount * 15);
  } else if (highCount === 1 || warningCount >= 1) {
    healthStatus = RIDE_HEALTH.ATTENTION_REQUIRED;
    score = Math.max(35, 70 - highCount * 20 - warningCount * 10);
  } else if (infoCount > 0) {
    healthStatus = RIDE_HEALTH.MONITORING;
    score = Math.max(75, 90 - infoCount * 5);
  }

  return {
    status: healthStatus,
    score,
    signals: contributingSignals,
    summary:
      healthStatus === RIDE_HEALTH.HEALTHY
        ? 'All operations normal'
        : `${contributingSignals.length} active operational signal(s) require review`,
  };
}

module.exports = {
  computeRideHealth,
};
