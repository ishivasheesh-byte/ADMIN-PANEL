export const DEFAULT_OPERATIONAL_REGION = {
  city: 'Delhi NCR',
  address: 'Connaught Place, New Delhi, Delhi NCR, India',
  latitude: 28.6139,
  longitude: 77.2090,
  radiusKm: 65,
};

/**
 * Calculate great-circle distance between two points in kilometers using Haversine formula.
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return Infinity;
  const numLat1 = Number(lat1);
  const numLon1 = Number(lon1);
  const numLat2 = Number(lat2);
  const numLon2 = Number(lon2);
  if (isNaN(numLat1) || isNaN(numLon1) || isNaN(numLat2) || isNaN(numLon2)) return Infinity;

  const R = 6371;
  const dLat = ((numLat2 - numLat1) * Math.PI) / 180;
  const dLon = ((numLon2 - numLon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((numLat1 * Math.PI) / 180) *
      Math.cos((numLat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Check if given coordinates are within the operational region.
 */
export function isWithinOperationalRegion(
  lat,
  lng,
  centerLat = DEFAULT_OPERATIONAL_REGION.latitude,
  centerLng = DEFAULT_OPERATIONAL_REGION.longitude,
  radiusKm = DEFAULT_OPERATIONAL_REGION.radiusKm
) {
  if (lat == null || lng == null) return false;
  return haversineDistanceKm(centerLat, centerLng, lat, lng) <= radiusKm;
}
