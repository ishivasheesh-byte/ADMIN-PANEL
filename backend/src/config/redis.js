const Redis = require('ioredis');
let redis = null;
let fallbackStore = new Map();

function isRemoteRedisUrl(url) {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return !['localhost', '127.0.0.1', '::1', 'db', 'redis'].includes(hostname);
  } catch {
    return false;
  }
}

function resolveRedisUrl() {
  const isCloudOrProd =
    process.env.NODE_ENV === 'production' ||
    process.env.RENDER === 'true' ||
    process.env.REDIS_ALLOW_REMOTE !== 'false';

  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const host = new URL(process.env.UPSTASH_REDIS_REST_URL).hostname;
    const url = `rediss://default:${process.env.UPSTASH_REDIS_REST_TOKEN}@${host}:6379`;
    if (!isCloudOrProd) {
      return null;
    }
    return url;
  }
  if (process.env.REDIS_URL) {
    let url = process.env.REDIS_URL.replace(/[\r\n\t]+/g, '').trim();
    if (url.startsWith('"') && url.endsWith('"')) {
      url = url.slice(1, -1).trim();
    }
    if (process.env.NODE_ENV !== 'production' && process.env.RENDER !== 'true') {
      try {
        const parsed = new URL(url);
        if (parsed.hostname === 'db' || parsed.hostname === 'redis') {
          parsed.hostname = '127.0.0.1';
          url = parsed.toString();
        }
      } catch {}
    }
    if (!isCloudOrProd && isRemoteRedisUrl(url)) {
      return null;
    }
    // Upstash and managed cloud Redis require TLS (rediss://). Auto-upgrade if user provided redis://
    if (url.startsWith('redis://') && (url.includes('upstash.io') || url.includes('render.com') || url.includes('cache.amazonaws.com'))) {
      url = 'rediss://' + url.slice('redis://'.length);
    }
    return url;
  }
  return null;
}

function getRedisConnectionOptions(url) {
  const redisUrl = url || resolveRedisUrl();
  if (!redisUrl) return null;
  const isTls = redisUrl.startsWith('rediss://');
  try {
    const parsed = new URL(redisUrl);
    return {
      host: parsed.hostname || '127.0.0.1',
      port: parseInt(parsed.port, 10) || 6379,
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      maxRetriesPerRequest: 2,
      enableReadyCheck: false,
      connectTimeout: 3000,
      commandTimeout: 2000,
      enableOfflineQueue: false,
      ...(isTls ? { tls: { rejectUnauthorized: process.env.REDIS_REJECT_UNAUTHORIZED === 'true' } } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Dedicated Redis connection options for BullMQ (Queues and Workers).
 * BullMQ requires `maxRetriesPerRequest: null` and MUST NOT have `commandTimeout` set,
 * because workers use blocking commands (e.g. bzpopmin, blmove) that wait up to 5s for jobs.
 */
function getBullMQConnectionOptions(url) {
  const redisUrl = url || resolveRedisUrl();
  if (!redisUrl) return null;
  const isTls = redisUrl.startsWith('rediss://');
  try {
    const parsed = new URL(redisUrl);
    return {
      host: parsed.hostname || '127.0.0.1',
      port: parseInt(parsed.port, 10) || 6379,
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      maxRetriesPerRequest: null, // REQUIRED by BullMQ
      enableReadyCheck: false,
      connectTimeout: 5000,
      enableOfflineQueue: true,
      // NOTE: commandTimeout is intentionally omitted so blocking commands don't time out
      ...(isTls ? { tls: { rejectUnauthorized: process.env.REDIS_REJECT_UNAUTHORIZED === 'true' } } : {}),
    };
  } catch {
    return null;
  }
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

async function probeRedis(url, timeoutMs = 2500) {
  if (!url) return false;
  let probeClient = null;
  let timer = null;

  try {
    const isTls = url.startsWith('rediss://');
    probeClient = new Redis(url, {
      connectTimeout: Math.min(timeoutMs, 2000),
      commandTimeout: Math.min(timeoutMs, 2000),
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      enableReadyCheck: true,
      retryStrategy: () => null,
      showFriendlyErrorStack: false,
      ...(isTls ? { tls: { rejectUnauthorized: process.env.REDIS_REJECT_UNAUTHORIZED === 'true' } } : {}),
    });
    probeClient.on('error', () => {});

    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Probe timeout')), timeoutMs);
    });

    const probePromise = (async () => {
      await probeClient.connect();
      const reply = await probeClient.ping();
      return reply === 'PONG';
    })();

    const result = await Promise.race([probePromise, timeoutPromise]);
    return result === true;
  } catch (err) {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
    if (probeClient) {
      try {
        probeClient.disconnect();
      } catch {}
    }
  }
}

async function connectRedis() {
  try {
    const url = resolveRedisUrl();
    if (!url) {
      console.log('No Redis configured, using in-memory location store');
      return null;
    }

    const reachable = await probeRedis(url, 2500);
    if (!reachable) {
      const sanitizedUrl = url.replace(/:[^:@]+@/, ':***@');
      console.warn(`[Redis] Server at ${sanitizedUrl} unreachable, using in-memory store`);
      return null;
    }

    const isTls = url.startsWith('rediss://');
    redis = new Redis(url, {
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      connectTimeout: 3000,
      commandTimeout: 2000,
      retryStrategy(times) {
        if (times > 2) return null;
        return Math.min(times * 200, 1000);
      },
      lazyConnect: true,
      showFriendlyErrorStack: false,
      ...(isTls ? { tls: { rejectUnauthorized: process.env.REDIS_REJECT_UNAUTHORIZED === 'true' } } : {}),
    });

    redis.on('connect', () => {
      console.log('Redis connected');
    });
    redis.on('error', (err) => {
      console.warn('[Redis] Connection error, using in-memory store:', err.message);
    });

    await Promise.race([
      redis.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Redis connection handshake timeout')), 3500)),
    ]);

    await Promise.race([
      redis.ping(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Redis ping timeout')), 1500)),
    ]);

    return redis;
  } catch (err) {
    console.warn('[Redis] Initialization failed, using in-memory store:', err.message);
    try {
      if (redis) redis.disconnect();
    } catch {}
    redis = null;
    return null;
  }
}

function isRedisConnected() {
  return redis && redis.status === 'ready';
}

function allowInMemoryFallback(error) {
  if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_REDIS === 'true') {
    throw error || new Error('Redis is unavailable; in-memory fallback is disabled in production.');
  }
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
    allowInMemoryFallback();
    fallbackStore.set(REDIS_KEYS.DRIVER_LOCATION(driverId), payload);
    fallbackStore.set(REDIS_KEYS.DRIVER_HEARTBEAT(driverId), Date.now().toString());
  }
}

async function getDriverLocation(driverId) {
  if (isRedisConnected()) {
    try {
      const data = await redis.get(REDIS_KEYS.DRIVER_LOCATION(driverId));
      return data ? JSON.parse(data) : null;
    } catch (err) {
      allowInMemoryFallback(err);
      const data = fallbackStore.get(REDIS_KEYS.DRIVER_LOCATION(driverId));
      return data ? JSON.parse(data) : null;
    }
  } else {
    allowInMemoryFallback();
    const data = fallbackStore.get(REDIS_KEYS.DRIVER_LOCATION(driverId));
    return data ? JSON.parse(data) : null;
  }
}

async function getAllOnlineDriverLocations() {
  if (isRedisConnected()) {
    try {
      const driverIds = await redis.smembers(REDIS_KEYS.ALL_DRIVERS);
      if (!driverIds || !driverIds.length) return [];

      const pipeline = redis.pipeline();
      driverIds.forEach((id) => pipeline.get(REDIS_KEYS.DRIVER_LOCATION(id)));
      const results = await pipeline.exec();

      return driverIds
        .map((id, i) => {
          const data = results[i] && results[i][1] ? JSON.parse(results[i][1]) : null;
          return data ? { driverId: id, ...data } : null;
        })
        .filter(Boolean);
    } catch (err) {
      allowInMemoryFallback(err);
      console.warn('[Redis] getAllOnlineDriverLocations fallback:', err.message);
    }
  }
  allowInMemoryFallback();
  const locations = [];
  for (const [key, value] of fallbackStore.entries()) {
    if (key.startsWith('driver:location:')) {
      const driverId = key.replace('driver:location:', '');
      try {
        const data = JSON.parse(value);
        locations.push({ driverId, ...data });
      } catch {}
    }
  }
  return locations;
}

// ─── Driver Online Set ──────────────────────────────────────────
async function setDriverOnline(driverId) {
  if (isRedisConnected()) {
    try {
      await redis.sadd(REDIS_KEYS.ALL_DRIVERS, driverId);
    } catch {
      allowInMemoryFallback();
      fallbackStore.set(`driver:online:${driverId}`, 'true');
    }
  } else {
    allowInMemoryFallback();
    fallbackStore.set(`driver:online:${driverId}`, 'true');
  }
}

async function setDriverOffline(driverId) {
  if (isRedisConnected()) {
    try {
      const pipeline = redis.pipeline();
      pipeline.srem(REDIS_KEYS.ALL_DRIVERS, driverId);
      pipeline.del(REDIS_KEYS.DRIVER_LOCATION(driverId));
      pipeline.del(REDIS_KEYS.DRIVER_HEARTBEAT(driverId));
      pipeline.zrem(REDIS_KEYS.GEO_DRIVERS, driverId);
      await pipeline.exec();
    } catch (err) { allowInMemoryFallback(err); }
    fallbackStore.delete(`driver:online:${driverId}`);
    fallbackStore.delete(REDIS_KEYS.DRIVER_LOCATION(driverId));
    fallbackStore.delete(REDIS_KEYS.DRIVER_HEARTBEAT(driverId));
  } else {
    allowInMemoryFallback();
    fallbackStore.delete(`driver:online:${driverId}`);
    fallbackStore.delete(REDIS_KEYS.DRIVER_LOCATION(driverId));
    fallbackStore.delete(REDIS_KEYS.DRIVER_HEARTBEAT(driverId));
  }
}

async function getOnlineDriverIds() {
  if (isRedisConnected()) {
    try {
      return await redis.smembers(REDIS_KEYS.ALL_DRIVERS);
    } catch (err) {
      allowInMemoryFallback(err);
      console.warn('[Redis] getOnlineDriverIds fallback:', err.message);
      return Array.from(fallbackStore.keys())
        .filter((k) => k.startsWith('driver:online:'))
        .map((k) => k.replace('driver:online:', ''));
    }
  } else {
    allowInMemoryFallback();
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
    try {
      await redis.set(REDIS_KEYS.RIDE_TRACKING(rideId), payload, 'EX', 7200);
    } catch {
      allowInMemoryFallback();
      fallbackStore.set(REDIS_KEYS.RIDE_TRACKING(rideId), payload);
    }
  } else {
    allowInMemoryFallback();
    fallbackStore.set(REDIS_KEYS.RIDE_TRACKING(rideId), payload);
  }
}

async function getRideTracking(rideId) {
  if (isRedisConnected()) {
    try {
      const data = await redis.get(REDIS_KEYS.RIDE_TRACKING(rideId));
      return data ? JSON.parse(data) : null;
    } catch {
      allowInMemoryFallback();
      const data = fallbackStore.get(REDIS_KEYS.RIDE_TRACKING(rideId));
      return data ? JSON.parse(data) : null;
    }
  } else {
    allowInMemoryFallback();
    const data = fallbackStore.get(REDIS_KEYS.RIDE_TRACKING(rideId));
    return data ? JSON.parse(data) : null;
  }
}

async function removeRideTracking(rideId) {
  if (isRedisConnected()) {
    try {
      await redis.del(REDIS_KEYS.RIDE_TRACKING(rideId));
    } catch (err) { allowInMemoryFallback(err); }
    fallbackStore.delete(REDIS_KEYS.RIDE_TRACKING(rideId));
  } else {
    allowInMemoryFallback();
    fallbackStore.delete(REDIS_KEYS.RIDE_TRACKING(rideId));
  }
}

// ─── Geospatial: Find drivers near a point ──────────────────────
async function findDriversNearby(lng, lat, radiusKm = 10) {
  if (isRedisConnected()) {
    try {
      const geoResults = await redis.geosearch(
        REDIS_KEYS.GEO_DRIVERS,
        'FROMLONLAT', lng, lat,
        'BYRADIUS', radiusKm,
        'km',
        'ASC',
        'COUNT', 50,
        'WITHCOORD'
      );

      if (!geoResults || !geoResults.length) return [];

      const nearbyItems = [];
      const pipeline = redis.pipeline();
      for (const item of geoResults) {
        let driverId;
        let dLng = null;
        let dLat = null;
        if (Array.isArray(item)) {
          driverId = item[0];
          if (Array.isArray(item[1])) {
            dLng = parseFloat(item[1][0]);
            dLat = parseFloat(item[1][1]);
          }
        } else {
          driverId = item;
        }
        nearbyItems.push({ driverId, lat: dLat, lng: dLng });
        pipeline.get(REDIS_KEYS.DRIVER_LOCATION(driverId));
      }

      const locResults = await pipeline.exec();

      return nearbyItems.map((item, i) => {
        let loc = null;
        try {
          if (locResults[i] && locResults[i][1]) {
            loc = JSON.parse(locResults[i][1]);
          }
        } catch {}
        if (!loc) {
          const fallbackData = fallbackStore.get(REDIS_KEYS.DRIVER_LOCATION(item.driverId));
          if (fallbackData) {
            try { loc = JSON.parse(fallbackData); } catch {}
          }
        }
        return { driverId: item.driverId, lat: item.lat, lng: item.lng, ...(loc || {}) };
      });
    } catch (err) {
      allowInMemoryFallback(err);
      console.warn('[Redis] findDriversNearby fallback:', err.message);
    }
  }
  const all = await getAllOnlineDriverLocations();
  return all.filter((d) => {
    const dist = haversineDistance(lat, lng, d.lat, d.lng);
    return dist <= radiusKm;
  });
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
    try {
      await redis.set(key, '1', 'EX', expiresInSec);
      return;
    } catch (err) {
      allowInMemoryFallback(err);
      console.warn('[Redis] blacklistToken fallback:', err.message);
    }
  }
  allowInMemoryFallback();
  fallbackStore.set(key, '1');
  setTimeout(() => fallbackStore.delete(key), expiresInSec * 1000);
}

async function isTokenBlacklisted(jti) {
  const key = TOKEN_BLOCKLIST_PREFIX + jti;
  if (isRedisConnected()) {
    try {
      const exists = await redis.exists(key);
      return exists === 1;
    } catch (err) {
      allowInMemoryFallback(err);
      console.warn('[Redis] isTokenBlacklisted fallback:', err.message);
      return fallbackStore.has(key);
    }
  }
  allowInMemoryFallback();
  return fallbackStore.has(key);
}

async function incrementRateLimit(key, windowMs) {
  if (!isRedisConnected()) throw new Error('Shared Redis is required for production rate limiting.');
  const result = await redis.eval(
    `local hits = redis.call('INCR', KEYS[1])
     local ttl = redis.call('PTTL', KEYS[1])
     if hits == 1 or ttl < 0 then
       redis.call('PEXPIRE', KEYS[1], ARGV[1])
       ttl = ARGV[1]
     end
     return { hits, ttl }`,
    1,
    key,
    String(windowMs),
  );
  return { totalHits: Number(result[0]), resetTime: new Date(Date.now() + Number(result[1])) };
}

async function getRateLimit(key) {
  if (!isRedisConnected()) throw new Error('Shared Redis is required for production rate limiting.');
  const [hits, ttl] = await Promise.all([redis.get(key), redis.pttl(key)]);
  if (hits == null || ttl < 0) return undefined;
  return { totalHits: Number(hits), resetTime: new Date(Date.now() + ttl) };
}

async function decrementRateLimit(key) {
  if (!isRedisConnected()) throw new Error('Shared Redis is required for production rate limiting.');
  await redis.eval(
    `local hits = tonumber(redis.call('GET', KEYS[1]) or '0')
     if hits <= 1 then return redis.call('DEL', KEYS[1]) end
     return redis.call('DECR', KEYS[1])`,
    1,
    key,
  );
}

async function resetRateLimit(key) {
  if (!isRedisConnected()) throw new Error('Shared Redis is required for production rate limiting.');
  await redis.del(key);
}

async function storeRefreshToken(jti, adminId, expiresInSec) {
  const key = REFRESH_TOKEN_PREFIX + jti;
  const payload = JSON.stringify({ adminId, createdAt: Date.now() });
  if (isRedisConnected()) {
    try {
      await redis.set(key, payload, 'EX', expiresInSec);
      return;
    } catch (err) {
      allowInMemoryFallback(err);
      console.warn('[Redis] storeRefreshToken fallback:', err.message);
    }
  }
  allowInMemoryFallback();
  fallbackStore.set(key, payload);
  setTimeout(() => fallbackStore.delete(key), expiresInSec * 1000);
}

async function revokeRefreshToken(jti) {
  const key = REFRESH_TOKEN_PREFIX + jti;
  if (isRedisConnected()) {
    try {
      await redis.del(key);
      return;
    } catch (err) { allowInMemoryFallback(err); }
  }
  allowInMemoryFallback();
  fallbackStore.delete(key);
}

async function isRefreshTokenValid(jti) {
  const key = REFRESH_TOKEN_PREFIX + jti;
  if (isRedisConnected()) {
    try {
      const data = await redis.get(key);
      return data !== null;
    } catch (err) {
      allowInMemoryFallback(err);
      return fallbackStore.has(key);
    }
  }
  allowInMemoryFallback();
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
  getRedisConnectionOptions,
  getBullMQConnectionOptions,
  probeRedis,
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
  incrementRateLimit,
  getRateLimit,
  decrementRateLimit,
  resetRateLimit,
  storeRefreshToken,
  revokeRefreshToken,
  isRefreshTokenValid,
};
