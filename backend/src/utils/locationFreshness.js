/**
 * Location Freshness & Geographic Sanity Utilities
 *
 * Implements:
 * 1. Strict coordinate boundary validation (-90..90, -180..180, finite)
 * 2. GPS Freshness validation:
 *    - Fresh: <= 120s (2 minutes)
 *    - Stale: > 120s and <= 600s (2 to 10 minutes)
 *    - Very Stale: > 600s (> 10 minutes)
 * 3. Geographic sanity check:
 *    - Flags driver positions > 65km away from active ride pickup as suspicious
 */

function isValidCoordinate(lat, lng) {
  if (lat == null || lng == null || lat === '' || lng === '') return false;
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return false;
  if (numLat < -90 || numLat > 90) return false;
  if (numLng < -180 || numLng > 180) return false;
  return true;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const FRESHNESS_THRESHOLDS = {
  FRESH_MAX_SECONDS: 120, // 2 minutes
  STALE_MAX_SECONDS: 600, // 10 minutes
  MAX_RIDE_PROXIMITY_KM: 65, // Maximum distance driver can be from ride pickup to be sane
};

/**
 * Evaluate a driver's GPS location against freshness and active ride context
 *
 * @param {Object} rawLoc - Driver location record { lat/latitude, lng/longitude, recordedAt/updated_at/timestamp }
 * @param {number|string} originLat - Active ride pickup latitude
 * @param {number|string} originLng - Active ride pickup longitude
 * @param {number|string} destLat - Active ride drop latitude
 * @param {number|string} destLng - Active ride drop longitude
 * @returns {Object} Comprehensive evaluation result
 */
function evaluateDriverLocation(rawLoc, originLat = null, originLng = null, destLat = null, destLng = null) {
  if (!rawLoc) {
    return {
      isValid: false,
      isStale: true,
      isVeryStale: true,
      isSuspicious: false,
      suspiciousReason: null,
      locationStatus: 'unavailable',
      ageSeconds: null,
      distanceToPickupKm: null,
      liveLocation: null,
      lastLocation: null,
      message: 'Driver location is unavailable',
    };
  }

  const lat = Number(rawLoc.lat ?? rawLoc.latitude);
  const lng = Number(rawLoc.lng ?? rawLoc.longitude);
  const rawTs = rawLoc.recordedAt ?? rawLoc.updatedAt ?? rawLoc.updated_at ?? rawLoc.timestamp;

  if (!isValidCoordinate(lat, lng)) {
    return {
      isValid: false,
      isStale: true,
      isVeryStale: true,
      isSuspicious: false,
      suspiciousReason: null,
      locationStatus: 'unavailable',
      ageSeconds: null,
      distanceToPickupKm: null,
      liveLocation: null,
      lastLocation: null,
      message: 'Driver location coordinates are invalid',
    };
  }

  const recordedTime = rawTs ? new Date(rawTs).getTime() : NaN;
  const ageSeconds = Number.isFinite(recordedTime)
    ? Math.max(0, Math.round((Date.now() - recordedTime) / 1000))
    : Infinity;

  const isFresh = ageSeconds <= FRESHNESS_THRESHOLDS.FRESH_MAX_SECONDS;
  const isStale = ageSeconds > FRESHNESS_THRESHOLDS.FRESH_MAX_SECONDS;
  const isVeryStale = ageSeconds > FRESHNESS_THRESHOLDS.STALE_MAX_SECONDS;

  // Geographic sanity check against active ride pickup
  let distanceToPickupKm = null;
  let isSuspicious = false;
  let suspiciousReason = null;

  if (isValidCoordinate(originLat, originLng)) {
    distanceToPickupKm = +(haversineKm(Number(originLat), Number(originLng), lat, lng)).toFixed(1);
    if (distanceToPickupKm > FRESHNESS_THRESHOLDS.MAX_RIDE_PROXIMITY_KM) {
      isSuspicious = true;
      suspiciousReason = `Driver location is geographically inconsistent with active ride (${distanceToPickupKm} km away from pickup)`;
    }
  }

  let locationStatus = 'fresh';
  if (isSuspicious) {
    locationStatus = 'suspicious';
  } else if (isVeryStale) {
    locationStatus = 'very_stale';
  } else if (isStale) {
    locationStatus = 'stale';
  }

  const lastLocation = {
    lat,
    lng,
    latitude: lat,
    longitude: lng,
    timestamp: rawTs ? new Date(rawTs).toISOString() : null,
    ageSeconds: Number.isFinite(ageSeconds) ? ageSeconds : null,
    distanceToPickupKm,
    heading: rawLoc.heading ?? null,
    speed: rawLoc.speed ?? null,
  };

  // Only consider valid live position if fresh AND not geographically suspicious
  const isValidLive = isFresh && !isSuspicious;

  const liveLocation = isValidLive
    ? {
        ...lastLocation,
        isStale: false,
      }
    : null;

  return {
    isValid: isValidLive,
    isStale: !isValidLive,
    isVeryStale,
    isSuspicious,
    suspiciousReason,
    locationStatus,
    ageSeconds: Number.isFinite(ageSeconds) ? ageSeconds : null,
    distanceToPickupKm,
    liveLocation,
    lastLocation,
    message: isValidLive
      ? 'Driver location is live and active'
      : isSuspicious
      ? suspiciousReason
      : isVeryStale
      ? `Driver location is very stale (${Math.round(ageSeconds / 3600)}h ago)`
      : `Driver location is stale (${Math.round(ageSeconds / 60)}m ago)`,
  };
}

module.exports = {
  isValidCoordinate,
  haversineKm,
  evaluateDriverLocation,
  FRESHNESS_THRESHOLDS,
};
