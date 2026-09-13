const axios = require('axios');

const MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
const MAPS_BASE = 'https://maps.googleapis.com/maps/api';

function ensureApiKey() {
  if (!MAPS_API_KEY || MAPS_API_KEY === 'YOUR_GOOGLE_MAPS_API_KEY_HERE') {
    throw new Error('Google Maps API key not configured. Set GOOGLE_MAPS_API_KEY in .env');
  }
}

// ─── Geocoding: Address → Lat/Lng ───────────────────────────────
async function geocodeAddress(address) {
  ensureApiKey();
  const { data } = await axios.get(`${MAPS_BASE}/geocode/json`, {
    params: { address, key: MAPS_API_KEY },
  });

  if (data.status !== 'OK' || !data.results.length) {
    return { status: data.status, results: [] };
  }

  return {
    status: 'OK',
    results: data.results.map((r) => ({
      formattedAddress: r.formatted_address,
      lat: r.geometry.location.lat,
      lng: r.geometry.location.lng,
      placeId: r.place_id,
      addressComponents: r.address_components,
      types: r.types,
    })),
  };
}

// ─── Reverse Geocoding: Lat/Lng → Address ──────────────────────
async function reverseGeocode(lat, lng) {
  ensureApiKey();
  const { data } = await axios.get(`${MAPS_BASE}/geocode/json`, {
    params: { latlng: `${lat},${lng}`, key: MAPS_API_KEY },
  });

  if (data.status !== 'OK' || !data.results.length) {
    return { status: data.status, results: [] };
  }

  return {
    status: 'OK',
    results: data.results.map((r) => ({
      formattedAddress: r.formatted_address,
      placeId: r.place_id,
      addressComponents: r.address_components,
    })),
  };
}

// ─── Places Autocomplete ────────────────────────────────────────
async function placesAutocomplete(input, options = {}) {
  ensureApiKey();
  const params = {
    input,
    key: MAPS_API_KEY,
    ...(options.location && { location: `${options.location.lat},${options.location.lng}` }),
    ...(options.radius && { radius: options.radius }),
    ...(options.country && { components: `country:${options.country}` }),
    types: options.types || 'geocode|establishment',
  };

  const { data } = await axios.get(`${MAPS_BASE}/place/autocomplete/json`, { params });

  if (data.status !== 'OK') {
    return { status: data.status, predictions: [] };
  }

  return {
    status: 'OK',
    predictions: data.predictions.map((p) => ({
      placeId: p.place_id,
      description: p.description,
      structuredFormatting: p.structured_formatted,
      types: p.types,
      terms: p.terms,
    })),
  };
}

// ─── Place Details ──────────────────────────────────────────────
async function getPlaceDetails(placeId) {
  ensureApiKey();
  const { data } = await axios.get(`${MAPS_BASE}/place/details/json`, {
    params: {
      place_id: placeId,
      key: MAPS_API_KEY,
      fields: 'formatted_address,geometry,place_id,name,types',
    },
  });

  if (data.status !== 'OK') {
    return { status: data.status, result: null };
  }

  return {
    status: 'OK',
    result: {
      name: data.result.name,
      formattedAddress: data.result.formatted_address,
      lat: data.result.geometry.location.lat,
      lng: data.result.geometry.location.lng,
      placeId: data.result.place_id,
      types: data.result.types,
    },
  };
}

// ─── Routes (Directions) ────────────────────────────────────────
function parseLatLng(loc) {
  if (!loc) return null;
  if (typeof loc === 'string') {
    const parts = loc.split(',').map((p) => parseFloat(p.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return { lat: parts[0], lng: parts[1] };
    }
  } else if (typeof loc === 'object' && loc.lat != null && loc.lng != null) {
    const lat = parseFloat(loc.lat);
    const lng = parseFloat(loc.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }
  return null;
}

function formatDurationText(minutes) {
  if (!minutes || minutes <= 0) return '1 min';
  if (minutes >= 60) {
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
  }
  return `${minutes} min`;
}

async function getRoute(origin, destination, options = {}) {
  const originCoord = parseLatLng(origin);
  const destCoord = parseLatLng(destination);

  if (!originCoord || !destCoord) {
    return { status: 'INVALID_REQUEST', routes: [], message: 'Invalid origin or destination coordinates' };
  }

  // 1. Try Google Routes API v2 (modern computeRoutes endpoint)
  if (MAPS_API_KEY && MAPS_API_KEY !== 'YOUR_GOOGLE_MAPS_API_KEY_HERE') {
    try {
      const response = await axios.post(
        'https://routes.googleapis.com/directions/v2:computeRoutes',
        {
          origin: { location: { latLng: { latitude: originCoord.lat, longitude: originCoord.lng } } },
          destination: { location: { latLng: { latitude: destCoord.lat, longitude: destCoord.lng } } },
          travelMode: 'DRIVE',
          routingPreference: options.departureTime === 'now' || !options.departureTime ? 'TRAFFIC_AWARE' : 'TRAFFIC_UNAWARE',
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': MAPS_API_KEY,
            'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.description',
          },
          timeout: 8000,
        }
      );

      const routesList = response.data?.routes || [];
      const route = routesList[0];
      if (route) {
        const distanceMeters = route.distanceMeters || 0;
        const durationSec = parseInt(route.duration || '0', 10);
        const distanceKm = +(distanceMeters / 1000).toFixed(1);
        const durationMinutes = Math.max(1, Math.round(durationSec / 60));
        const durationText = formatDurationText(durationMinutes);
        const polyline = route.polyline?.encodedPolyline || null;

        if (process.env.NODE_ENV !== 'production' || process.env.DEBUG_ROUTING) {
          console.log(`[mapsService] Route Request:
  origin: ${originCoord.lat}, ${originCoord.lng}
  destination: ${destCoord.lat}, ${destCoord.lng}
  provider: Google Routes
  returned distance: ${distanceMeters} meters
  returned duration: ${durationSec} seconds
  converted distance: ${distanceKm} km
  converted duration: ${durationMinutes} minutes`);
        }

        return {
          status: 'OK',
          source: 'google-routes',
          distanceKm,
          durationMinutes,
          durationText,
          polyline,
          routes: routesList.map((r, i) => {
            const rDistM = r.distanceMeters || 0;
            const rDurS = parseInt(r.duration || '0', 10);
            const rDistKm = +(rDistM / 1000).toFixed(1);
            const rDurMin = Math.max(1, Math.round(rDurS / 60));
            return {
              summary: r.description || (i === 0 ? 'Fastest route' : `Alternative route ${i}`),
              distance: { text: `${rDistKm} km`, value: rDistM },
              duration: { text: formatDurationText(rDurMin), value: rDurS },
              durationInTraffic: { text: formatDurationText(rDurMin), value: rDurS },
              distanceKm: rDistKm,
              durationMinutes: rDurMin,
              startLocation: originCoord,
              endLocation: destCoord,
              polyline: r.polyline?.encodedPolyline || null,
              steps: [],
            };
          }),
        };
      }
    } catch (googleErr) {
      console.warn('Google Routes API call failed, falling back to OSRM:', googleErr.response?.data || googleErr.message);
    }
  }

  // 2. Fallback to OpenStreetMap OSRM routing
  try {
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${originCoord.lng},${originCoord.lat};${destCoord.lng},${destCoord.lat}?overview=full&geometries=polyline`;
    const osrmRes = await axios.get(osrmUrl, { timeout: 8000 });
    const osrmRoutes = osrmRes.data?.routes || [];
    const route = osrmRoutes[0];
    if (route) {
      const distanceMeters = Math.round(route.distance || 0);
      const durationSec = Math.round(route.duration || 0);
      const distanceKm = +(distanceMeters / 1000).toFixed(1);
      const durationMinutes = Math.max(1, Math.round(durationSec / 60));
      const durationText = formatDurationText(durationMinutes);
      const polyline = route.geometry || null;

      if (process.env.NODE_ENV !== 'production' || process.env.DEBUG_ROUTING) {
        console.log(`[mapsService] Route Request:
  origin: ${originCoord.lat}, ${originCoord.lng}
  destination: ${destCoord.lat}, ${destCoord.lng}
  provider: OSRM
  returned distance: ${distanceMeters} meters
  returned duration: ${durationSec} seconds
  converted distance: ${distanceKm} km
  converted duration: ${durationMinutes} minutes`);
      }

      return {
        status: 'OK',
        source: 'osrm',
        distanceKm,
        durationMinutes,
        durationText,
        polyline,
        routes: osrmRoutes.map((r, i) => {
          const rDistM = Math.round(r.distance || 0);
          const rDurS = Math.round(r.duration || 0);
          const rDistKm = +(rDistM / 1000).toFixed(1);
          const rDurMin = Math.max(1, Math.round(rDurS / 60));
          return {
            summary: i === 0 ? 'Driving route via OSRM' : `OSRM Alternative ${i}`,
            distance: { text: `${rDistKm} km`, value: rDistM },
            duration: { text: formatDurationText(rDurMin), value: rDurS },
            durationInTraffic: null,
            distanceKm: rDistKm,
            durationMinutes: rDurMin,
            startLocation: originCoord,
            endLocation: destCoord,
            polyline: r.geometry || null,
            steps: [],
          };
        }),
      };
    }
  } catch (osrmErr) {
    console.error('OSRM routing fallback failed:', osrmErr.message);
  }


  return { status: 'ZERO_RESULTS', routes: [], message: 'Routing unavailable' };
}

// ─── Distance Matrix ────────────────────────────────────────────
async function getDistanceMatrix(origins, destinations, options = {}) {
  ensureApiKey();
  const originStr = origins.map((o) => typeof o === 'string' ? o : `${o.lat},${o.lng}`).join('|');
  const destStr = destinations.map((d) => typeof d === 'string' ? d : `${d.lat},${d.lng}`).join('|');

  const { data } = await axios.get(`${MAPS_BASE}/distancematrix/json`, {
    params: {
      origins: originStr,
      destinations: destStr,
      key: MAPS_API_KEY,
      mode: options.mode || 'driving',
      departure_time: options.departureTime || 'now',
    },
  });

  if (data.status !== 'OK') {
    return { status: data.status, rows: [] };
  }

  return {
    status: 'OK',
    rows: data.rows.map((row) => ({
      elements: row.elements.map((el) => ({
        status: el.status,
        distance: el.distance || null,
        duration: el.duration || null,
        durationInTraffic: el.duration_in_traffic || null,
      })),
    })),
  };
}

module.exports = {
  geocodeAddress,
  reverseGeocode,
  placesAutocomplete,
  getPlaceDetails,
  getRoute,
  getDistanceMatrix,
};
