const axios = require('axios');

const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map();

function getRainLevel(rainMm, probability) {
  if (rainMm >= 3 || (rainMm >= 1.5 && probability >= 85)) return 'heavy';
  if (rainMm >= 1 || probability >= 75) return 'moderate';
  if (rainMm >= 0.1 || probability >= 55) return 'light';
  return 'none';
}

async function getWeather(latitude, longitude) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    const error = new Error('Valid latitude and longitude are required.');
    error.statusCode = 400;
    throw error;
  }

  const roundedLat = Math.round(lat * 20) / 20;
  const roundedLng = Math.round(lng * 20) / 20;
  const key = `${roundedLat},${roundedLng}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const { data } = await axios.get(OPEN_METEO_URL, {
    timeout: 5000,
    params: {
      latitude: roundedLat,
      longitude: roundedLng,
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation',
      hourly: 'rain,precipitation_probability',
      forecast_hours: 6,
      timezone: 'auto',
    },
  });

  const current = data.current || {};
  const hourly = data.hourly || {};
  const now = Date.now();
  const currentLocalHour = String(current.time || new Date(now).toISOString()).slice(0, 13);
  let nextIndex = Array.isArray(hourly.time)
    ? hourly.time.findIndex((time) => String(time).slice(0, 13) >= currentLocalHour)
    : -1;
  if (nextIndex < 0) nextIndex = 0;

  const rainValues = (hourly.rain || []).slice(nextIndex, nextIndex + 3);
  const probabilityValues = (hourly.precipitation_probability || []).slice(nextIndex, nextIndex + 3);
  const forecastRainMm = Math.max(0, ...rainValues.map(Number).filter(Number.isFinite));
  const precipitationProbability = Math.max(0, ...probabilityValues.map(Number).filter(Number.isFinite));
  const currentRainMm = Number(current.precipitation || 0);
  const rainMmPerHour = Math.max(currentRainMm, forecastRainMm);
  const rainLevel = getRainLevel(rainMmPerHour, precipitationProbability);
  const result = {
    provider: 'Open-Meteo',
    location: { latitude: roundedLat, longitude: roundedLng, timezone: data.timezone || null },
    observedAt: current.time || new Date().toISOString(),
    temperatureC: current.temperature_2m ?? null,
    humidityPercent: current.relative_humidity_2m ?? null,
    windSpeedKmh: current.wind_speed_10m ?? null,
    currentRainMm: currentRainMm,
    nextForecastAt: hourly.time?.[nextIndex] || null,
    rainMmPerHour,
    precipitationProbability,
    condition: rainLevel === 'none' ? 'clear' : 'rain_expected',
    rainLevel,
    impact: rainLevel === 'none'
      ? { carFare: 'standard', bikeFare: 'standard', recommendation: 'Choose by comfort and price.' }
      : { carFare: 'rain_surcharge', bikeFare: 'rain_discount', recommendation: 'Recommend a car for better weather protection; bikes remain the lower-cost option.' },
  };

  cache.set(key, { data: result, expiresAt: Date.now() + CACHE_MS });
  return result;
}

async function geocodeArea(name) {
  const search = String(name || '').trim();
  if (search.length < 2) {
    const error = new Error('Enter at least two characters to search for a place.');
    error.statusCode = 400;
    throw error;
  }
  let results = [];
  try {
    const maps = require('./mapsService');
    const places = await maps.geocodeAddress(search);
    results = (places.results || []).map((place) => ({
      name: place.formattedAddress,
      latitude: place.lat,
      longitude: place.lng,
      placeId: place.placeId,
    }));
  } catch (_error) {}
  if (!results.length) {
    const { data } = await axios.get(GEOCODING_URL, {
      timeout: 5000,
      params: { name: search, count: 5, language: 'en', format: 'json' },
    });
    results = (data.results || []).map((place) => ({
    name: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
    latitude: place.latitude,
    longitude: place.longitude,
    country: place.country || null,
    admin1: place.admin1 || null,
    }));
  }
  return results;
}

module.exports = { getWeather, geocodeArea };
