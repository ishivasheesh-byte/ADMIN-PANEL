/**
 * AI Live Ride Tracking & Operations Constants & Thresholds
 */

module.exports = {
  // GPS Freshness thresholds (deterministic)
  GPS_FRESH_THRESHOLD_SECONDS: 15,
  GPS_AGING_THRESHOLD_SECONDS: 30,
  GPS_STALE_THRESHOLD_SECONDS: 30,
  GPS_CRITICAL_THRESHOLD_SECONDS: 60,

  // Route deviation thresholds
  ROUTE_DEVIATION_METERS: 350,
  ROUTE_DEVIATION_SEVERE_METERS: 800,
  ROUTE_DEVIATION_CONSECUTIVE_POINTS: 3,

  // Long stop thresholds
  STOP_MAX_SPEED_KMH: 2,
  STOP_MAX_SECONDS: 300, // 5 minutes
  STOP_DESTINATION_MIN_DISTANCE_METERS: 200,

  // ETA delay thresholds
  ETA_DELAY_PERCENTAGE_THRESHOLD: 30, // 30% delay
  ETA_DELAY_MINUTES_THRESHOLD: 15,

  // Speed anomaly thresholds
  SPEED_LIMIT_KMH: 80,
  SPEED_CRITICAL_KMH: 105,

  // GPS quality thresholds
  GPS_MAX_ACCURACY_METERS: 100,
  TELEPORT_MAX_SPEED_KMH: 160,

  // Alert deduplication / cooldown (milliseconds)
  ALERT_COOLDOWN_MS: 120000, // 2 minutes

  // Alert types
  ALERT_TYPES: {
    ROUTE_DEVIATION: 'route_deviation',
    LONG_STOP: 'long_stop',
    ETA_DELAY: 'eta_delay',
    DESTINATION_DEVIATION: 'destination_deviation',
    GPS_ISSUE: 'gps_issue',
    SPEED_ANOMALY: 'speed_anomaly',
    SOS: 'sos',
  },

  // Alert severities
  ALERT_SEVERITIES: {
    INFO: 'info',
    WARNING: 'warning',
    HIGH: 'high',
    CRITICAL: 'critical',
  },

  // Alert statuses
  ALERT_STATUSES: {
    ACTIVE: 'active',
    ACKNOWLEDGED: 'acknowledged',
    ASSIGNED: 'assigned',
    RESOLVED: 'resolved',
    ESCALATED: 'escalated',
  },

  // Ride Health states
  RIDE_HEALTH: {
    HEALTHY: 'Healthy',
    MONITORING: 'Monitoring',
    ATTENTION_REQUIRED: 'Attention Required',
    CRITICAL: 'Critical',
  },
};
