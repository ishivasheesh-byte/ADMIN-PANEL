/**
 * Geometry & Spatial Calculation Utilities
 */

const EARTH_RADIUS_METERS = 6371000;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return Infinity;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const rLat1 = toRadians(lat1);
  const rLat2 = toRadians(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Decodes an encoded Google Maps Polyline string into an array of { lat, lng }
 */
function decodePolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return [];
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return points;
}

/**
 * Calculates perpendicular / minimum distance from a point P to a line segment AB in meters
 */
function distanceToSegmentMeters(pLat, pLng, aLat, aLng, bLat, bLng) {
  const dAB = haversineDistanceMeters(aLat, aLng, bLat, bLng);
  if (dAB === 0) return haversineDistanceMeters(pLat, pLng, aLat, aLng);

  // Approximate projection in Cartesian coordinates using local meters
  const midLat = toRadians((aLat + bLat) / 2);
  const xA = toRadians(aLng) * EARTH_RADIUS_METERS * Math.cos(midLat);
  const yA = toRadians(aLat) * EARTH_RADIUS_METERS;
  const xB = toRadians(bLng) * EARTH_RADIUS_METERS * Math.cos(midLat);
  const yB = toRadians(bLat) * EARTH_RADIUS_METERS;
  const xP = toRadians(pLng) * EARTH_RADIUS_METERS * Math.cos(midLat);
  const yP = toRadians(pLat) * EARTH_RADIUS_METERS;

  const dx = xB - xA;
  const dy = yB - yA;
  const t = Math.max(0, Math.min(1, ((xP - xA) * dx + (yP - yA) * dy) / (dx * dx + dy * dy)));

  const projX = xA + t * dx;
  const projY = yA + t * dy;

  return Math.hypot(xP - projX, yP - projY);
}

/**
 * Calculates shortest distance in meters from a coordinate point to a polyline (array of {lat, lng})
 */
function distanceFromRouteMeters(point, routePoints) {
  if (!point || !routePoints || routePoints.length < 2) return 0;
  let minDistance = Infinity;

  for (let i = 0; i < routePoints.length - 1; i++) {
    const a = routePoints[i];
    const b = routePoints[i + 1];
    const dist = distanceToSegmentMeters(point.lat, point.lng, a.lat, a.lng, b.lat, b.lng);
    if (dist < minDistance) {
      minDistance = dist;
    }
  }

  return minDistance;
}

module.exports = {
  haversineDistanceMeters,
  decodePolyline,
  distanceToSegmentMeters,
  distanceFromRouteMeters,
};
