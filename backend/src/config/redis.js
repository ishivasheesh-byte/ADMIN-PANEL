const Redis = require('ioredis');
const net = require('net');

let redis = null;
let fallbackStore = new Map();

function resolveRedisUrl() {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const host = new URL(process.env.UPSTASH_REDIS_REST_URL).hostname;
    return `rediss://default:${process.env.UPSTASH_REDIS_REST_TOKEN}@${host}:6379`;
  }
  if (process.env.REDIS_URL) return process.env.REDIS_URL;
  return null;
}

const REDIS_KEYS = {
  DRIVER_LOCATION: (id) => `driver:location:${id}`,
  DRIVER_STATUS: (id) => `driver:status:${id}`,
  RIDE_TRACKING: (id) => `ride:tracking:${id}`,
  ALL_DRIVERS: 'drivers:online',
  GEO_DRIVERS: 'drivers:geo',
  DRIVER_HEARTBEAT: (id) => `driver:heartbeat:${id}`,
};

const LOCATION_TTL = parseInt(process.env.DRIVER_LOCATION_TTL_SECONDS || '300', 10);

function probeRedis(url, timeoutMs = 2000) {
  if (url.startsWith('rediss://')) return Promise.resolve(true);
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname || '127.0.0.1';
      const port = parseInt(parsed.port, 10) || 6379;
      const socket = new net.Socket();
      let done = false;
      socket.setTimeout(timeoutMs);
      socket.on('connect', () => { done = true; socket.destroy(); resolve(true); });
      socket.on('timeout', () => { if (!done) { done = true; socket.destroy(); resolve(false); } });
      socket.on('error', () => { if (!done) { done = true; socket.destroy(); resolve(false); } });
      socket.connect(port, host);
    } catch {
      resolve(false);
    }
  });
}

async function connectRedis() {
  try {
    const url = resolveRedisUrl();
    if (!url) {
      console.log('No Redis configured, using in-memory location store');
      return null;
    }

    const reachable = await probeRedis(url);
    if (!reachable) {
      console.log('Redis unreachable, using in-memory location store');
      return null;
    }

    const isTls = url.startsWith('rediss://');
    redis = new Redis(url, {
      maxRetriesPerRequest: 3,
      enableOfflineQueue: false,
      retryStrategy(times) {
        if (times > 1) return null;
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
      showFriendlyErrorStack: false,
      ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
    });

    redis.on('connect', () => {
      console.log('Redis connected');
    });
    redis.on('error', () => {
      console.log('Redis disconnected, using in-memory location store');
      redis = null;
    });

    await redis.connect();
    return redis;
  } catch {
    console.log('Redis not available, using in-memory location store');
    redis = null;
    return null;
  }
}

function isRedisConnected() {
  return redis && redis.status === 'ready';
}

// ─── Driver Location ────────────────────────────────────────────
async function setDriverLocation(driverId, data) {
  const payload = JSON.stringify({
    lat: data.lat,
    lng: data.lng,
    speed: data.speed ?? 0,
    heading: data.heading ?? 0,
    accuracy: data.accuracy ?? 0,
    timestamp: Date.now(),
  });

  if (isRedisConnected()) {
    const pipeline = redis.pipeline();
    pipeline.set(REDIS_KEYS.DRIVER_LOCATION(driverId), payload, 'EX', LOCATION_TTL);
    pipeline.zadd(REDIS_KEYS.GEO_DRIVERS, `${data.lng} ${data.lat}`, driverId);
    pipeline.set(REDIS_KEYS.DRIVER_HEARTBEAT(driverId), Date.now().toString(), 'EX', LOCATION_TTL);
    await pipeline.exec();
  } else {
    fallbackStore.set(REDIS_KEYS.DRIVER_LOCATION(driverId), payload);
    fallbackStore.set(REDIS_KEYS.DRIVER_HEARTBEAT(driverId), Date.now().toString());
  }
}

async function getDriverLocation(driverId) {
  if (isRedisConnected()) {
    const data = await redis.get(REDIS_KEYS.DRIVER_LOCATION(driverId));
    return data ? JSON.parse(data) : null;
  } else {
    const data = fallbackStore.get(REDIS_KEYS.DRIVER_LOCATION(driverId));
    return data ? JSON.parse(data) : null;
  }
}

async function getAllOnlineDriverLocations() {
  if (isRedisConnected()) {
    const driverIds = await redis.smembers(REDIS_KEYS.ALL_DRIVERS);
    if (!driverIds.length) return [];

    const pipeline = redis.pipeline();
    driverIds.forEach((id) => pipeline.get(REDIS_KEYS.DRIVER_LOCATION(id)));
    const results = await pipeline.exec();

    return driverIds
      .map((id, i) => {
        const data = results[i][1] ? JSON.parse(results[i][1]) : null;
        return data ? { driverId: id, ...data } : null;
      })
      .filter(Boolean);
  } else {
    const locations = [];
    for (const [key, value] of fallbackStore.entries()) {
      if (key.startsWith('driver:location:')) {
        const driverId = key.replace('driver:location:', '');
        const data = JSON.parse(value);
        locations.push({ driverId, ...data });
      }
    }
    return locations;
  }
}

// ─── Driver Online Set ──────────────────────────────────────────
async function setDriverOnline(driverId) {
  if (isRedisConnected()) {
    await redis.sadd(REDIS_KEYS.ALL_DRIVERS, driverId);
  } else {
    fallbackStore.set(`driver:online:${driverId}`, 'true');
  }
}

async function setDriverOffline(driverId) {
  if (isRedisConnected()) {
    const pipeline = redis.pipeline();
    pipeline.srem(REDIS_KEYS.ALL_DRIVERS, driverId);
    pipeline.del(REDIS_KEYS.DRIVER_LOCATION(driverId));
    pipeline.del(REDIS_KEYS.DRIVER_HEARTBEAT(driverId));
    pipeline.zrem(REDIS_KEYS.GEO_DRIVERS, driverId);
    await pipeline.exec();
  } else {
    fallbackStore.delete(`driver:online:${driverId}`);
    fallbackStore.delete(REDIS_KEYS.DRIVER_LOCATION(driverId));
    fallbackStore.delete(REDIS_KEYS.DRIVER_HEARTBEAT(driverId));
  }
}

async function getOnlineDriverIds() {
  if (isRedisConnected()) {
    return redis.smembers(REDIS_KEYS.ALL_DRIVERS);
  } else {
    return Array.from(fallbackStore.keys())
      .filter((k) => k.startsWith('driver:online:'))
      .map((k) => k.replace('driver:online:', ''));
  }
}

// ─── Ride Tracking ──────────────────────────────────────────────
async function setRideTracking(rideId, data) {
  const payload = JSON.stringify({
    rideId,
    driverId: data.driverId,
    customerId: data.customerId,
    origin: data.origin,
    destination: data.destination,
    status: data.status,
    startedAt: data.startedAt || Date.now(),
  });

  if (isRedisConnected()) {
    await redis.set(REDIS_KEYS.RIDE_TRACKING(rideId), payload, 'EX', 7200);
  } else {
    fallbackStore.set(REDIS_KEYS.RIDE_TRACKING(rideId), payload);
  }
}

async function getRideTracking(rideId) {
  if (isRedisConnected()) {
    const data = await redis.get(REDIS_KEYS.RIDE_TRACKING(rideId));
    return data ? JSON.parse(data) : null;
  } else {
    const data = fallbackStore.get(REDIS_KEYS.RIDE_TRACKING(rideId));
    return data ? JSON.parse(data) : null;
  }
}

async function removeRideTracking(rideId) {
  if (isRedisConnected()) {
    await redis.del(REDIS_KEYS.RIDE_TRACKING(rideId));
  } else {
    fallbackStore.delete(REDIS_KEYS.RIDE_TRACKING(rideId));
  }
}

// ─── Geospatial: Find drivers near a point ──────────────────────
async function findDriversNearby(lng, lat, radiusKm = 10) {
  if (isRedisConnected()) {
    const results = await redis.geosearch(
      REDIS_KEYS.GEO_DRIVERS,
      'FROMLONLAT', lng, lat,
      'BYRADIUS', radiusKm,
      'km',
      'ASC',
      'COUNT', 50,
      'WITHCOORD'
    );

    const drivers = [];
    for (let i = 0; i < results.length; i += 2) {
      const driverId = results[i];
      const [dLng, dLat] = results[i + 1];
      const loc = await getDriverLocation(driverId);
      drivers.push({ driverId, lat: dLat, lng: dLng, ...(loc || {}) });
    }
    return drivers;
  } else {
    const all = await getAllOnlineDriverLocations();
    return all.filter((d) => {
      const dist = haversineDistance(lat, lng, d.lat, d.lng);
      return dist <= radiusKm;
    });
  }
}

function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Token Blocklist (for logout/revocation) ─────────────────────
const TOKEN_BLOCKLIST_PREFIX = 'token:blocklist:';
const REFRESH_TOKEN_PREFIX = 'token:refresh:';

async function blacklistToken(jti, expiresInSec) {
  const key = TOKEN_BLOCKLIST_PREFIX + jti;
  if (isRedisConnected()) {
    await redis.set(key, '1', 'EX', expiresInSec);
  } else {
    fallbackStore.set(key, '1');
    setTimeout(() => fallbackStore.delete(key), expiresInSec * 1000);
  }
}

async function isTokenBlacklisted(jti) {
  const key = TOKEN_BLOCKLIST_PREFIX + jti;
  if (isRedisConnected()) {
    const exists = await redis.exists(key);
    return exists === 1;
  }
  return fallbackStore.has(key);
}

async function storeRefreshToken(jti, adminId, expiresInSec) {
  const key = REFRESH_TOKEN_PREFIX + jti;
  const payload = JSON.stringify({ adminId, createdAt: Date.now() });
  if (isRedisConnected()) {
    await redis.set(key, payload, 'EX', expiresInSec);
  } else {
    fallbackStore.set(key, payload);
    setTimeout(() => fallbackStore.delete(key), expiresInSec * 1000);
  }
}

async function revokeRefreshToken(jti) {
  const key = REFRESH_TOKEN_PREFIX + jti;
  if (isRedisConnected()) {
    await redis.del(key);
  } else {
    fallbackStore.delete(key);
  }
}

async function isRefreshTokenValid(jti) {
  const key = REFRESH_TOKEN_PREFIX + jti;
  if (isRedisConnected()) {
    const data = await redis.get(key);
    return data !== null;
  }
  return fallbackStore.has(key);
}

// ─── Cleanup ────────────────────────────────────────────────────
async function disconnect() {
  if (redis) {
    await redis.quit();
  }
  fallbackStore.clear();
}

module.exports = {
  resolveRedisUrl,
  connectRedis,
  isRedisConnected,
  disconnect,
  setDriverLocation,
  getDriverLocation,
  getAllOnlineDriverLocations,
  setDriverOnline,
  setDriverOffline,
  getOnlineDriverIds,
  setRideTracking,
  getRideTracking,
  removeRideTracking,
  findDriversNearby,
  haversineDistance,
  blacklistToken,
  isTokenBlacklisted,
  storeRefreshToken,
  revokeRefreshToken,
  isRefreshTokenValid,
};
