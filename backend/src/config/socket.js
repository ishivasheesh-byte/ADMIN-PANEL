const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const jwt = require('jsonwebtoken');
const prisma = require('./database');
const { q1 } = require('./pg');
const redis = require('./redis');
const { JWT_ISSUER, JWT_AUDIENCE } = require('../middleware/auth');

let io = null;
let socketRedisClients = [];

const { getCorsOrigins, isAllowedOrigin } = require('./corsHelper');

const adminPermissionRoom = (permission) => `admin:permission:${permission}`;
const ADMIN_EVENT_PERMISSIONS = [
  'notifications.read', 'rides.read', 'sos.manage', 'parcels.read', 'parcels.disputes',
  'drivers.read', 'kyc.read', 'wallet.read', 'customers.read', 'coupons.read', 'subscriptions.read',
];

function hasAdminPermission(socket, ...permissions) {
  if (socket.authType !== 'admin') return false;
  if (socket.admin.role === 'super_admin' || socket.admin.permissions?.includes('*')) return true;
  return permissions.some((permission) => socket.admin.permissions?.includes(permission));
}

function canReadRide(socket, rideId) {
  if (hasAdminPermission(socket, 'rides.read')) return Promise.resolve(true);
  if (socket.authType !== 'driver' || rideId == null) return Promise.resolve(false);
  return q1(`SELECT id FROM rides
    WHERE id = $1 AND driver_id = $2
      AND status IN ('accepted', 'in_progress', 'driver_assigned', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp')`, [rideId, socket.driver.id])
    .then(Boolean)
    .catch((error) => {
      console.error('Socket ride ownership check failed:', error.message);
      return false;
    });
}

function adminPermissionForEvent(event, data = {}) {
  if (event === 'notification' || event.startsWith('notification:')) return 'notifications.read';
  if (event.startsWith('ride:') || event.startsWith('ride.')) return 'rides.read';
  if (event.startsWith('sos:')) return 'sos.manage';
  if (event.startsWith('parcel:dispute')) return 'parcels.disputes';
  if (event.startsWith('parcel:')) return 'parcels.read';
  if (event === 'coupon:update') return 'coupons.read';
  if (event === 'subscription:activated') return 'subscriptions.read';
  if (event === 'db:change') {
    const tablePermissions = {
      rides: 'rides.read',
      drivers: 'drivers.read',
      driver_documents: 'kyc.read',
      vehicles: 'drivers.read',
      driver_wallets: 'wallet.read',
      customers: 'customers.read',
      parcels: 'parcels.read',
      notifications: 'notifications.read',
      sos_events: 'sos.manage',
    };
    return tablePermissions[data.table] || null;
  }
  return null;
}

function broadcastToAdminPermission(permission, event, data) {
  if (!io || !permission) return;
  io.to(adminPermissionRoom(permission)).emit(event, { ...data, timestamp: Date.now() });
}

function initSocketIO(server) {
  const corsOrigins = getCorsOrigins();

  io = new Server(server, {
    cors: {
      origin(origin, callback) {
        callback(null, isAllowedOrigin(origin, corsOrigins));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 30000,
    pingInterval: 10000,
    // Render does not provide sticky sessions for polling. WebSocket uses one
    // upgraded connection per client and works with the Redis adapter at scale.
    transports: ['websocket'],
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!Number.isFinite(decoded.exp) || decoded.exp * 1000 <= Date.now()) {
        return next(new Error('Access token has expired'));
      }
      socket.data.authExpiresAt = decoded.exp * 1000;

      const candidateId = decoded.id ?? decoded.user_id ?? decoded.driverId ?? decoded.driver_id ?? decoded.userId ?? decoded.sub;
      if (candidateId === undefined || candidateId === null) {
        return next(new Error('Invalid token: missing subject identity'));
      }

      let admin = null;
      if (typeof candidateId === 'string' && candidateId.length > 5) {
        try {
          admin = await prisma.admin.findUnique({
            where: { id: candidateId },
            include: {
              role: {
                select: {
                  name: true,
                  rolePermissions: { select: { permission: { select: { name: true } } } },
                },
              },
            },
          });
        } catch {}
      }

      if (admin && admin.isActive) {
        const audience = Array.isArray(decoded.aud) ? decoded.aud : [decoded.aud];
        if (decoded.iss !== JWT_ISSUER || !audience.includes(JWT_AUDIENCE)
          || (decoded.authVersion ?? 0) !== (admin.authVersion ?? 0)) {
          return next(new Error('Session has been revoked or is invalid'));
        }
        if (!decoded.jti || await redis.isTokenBlacklisted(decoded.jti)) {
          return next(new Error('Session has been revoked or is invalid'));
        }
        socket.authType = 'admin';
        const permissions = admin.role?.rolePermissions?.map((item) => item.permission.name) || [];
        socket.admin = { id: admin.id, name: admin.name, role: admin.role?.name || null, permissions, tokenJti: decoded.jti };
        return next();
      }

      const parsedDriverId = Number(candidateId);
      if (!isNaN(parsedDriverId) && Number.isInteger(parsedDriverId)) {
        const driver = await q1(`SELECT id, full_name AS "name", phone, COALESCE(is_active, TRUE) AS "isActive" FROM drivers WHERE id = $1`, [parsedDriverId]);
        if (driver && driver.isActive) {
          socket.authType = 'driver';
          socket.driver = { id: driver.id, name: driver.name, phone: driver.phone, city: null };
          return next();
        }
      }

      next(new Error('Invalid token'));
    } catch (err) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', async (socket) => {
    const clientName = socket.authType === 'driver' ? socket.driver.name : socket.admin.name;
    console.log(`${socket.authType} connected: ${clientName} (${socket.id})`);

    const expiryDelay = socket.data.authExpiresAt - Date.now();
    if (expiryDelay <= 0) {
      socket.disconnect(true);
      return;
    }
    const authExpiryTimer = setTimeout(() => socket.disconnect(true), expiryDelay);
    authExpiryTimer.unref?.();
    socket.once('disconnect', () => clearTimeout(authExpiryTimer));

    if (socket.authType === 'admin') {
      socket.join(`admin-session:${socket.admin.id}`);
      socket.join(`admin-token:${socket.admin.id}:${socket.admin.tokenJti}`);
      for (const permission of ADMIN_EVENT_PERMISSIONS) {
        if (hasAdminPermission(socket, permission)) socket.join(adminPermissionRoom(permission));
      }
      if (hasAdminPermission(socket, 'notifications.read')) socket.join(`admin:${socket.admin.id}`);
      socket.emit('connected', {
        message: 'Connected to Torkk real-time server',
        admin: socket.admin,
        timestamp: Date.now(),
      });
    } else {
      socket.emit('connected', {
        message: 'Connected to Torkk driver channel',
        driver: socket.driver,
        timestamp: Date.now(),
      });
      if (socket.driver.city) {
        socket.join(`city:${socket.driver.city.toLowerCase()}`);
      }
      await redis.setDriverOnline(socket.driver.id);
    }

    // ─── City-based rooms ──────────────────────────────────────
    socket.on('city:subscribe', (city) => {
      if (!city || typeof city !== 'string') return;
      const normalizedCity = city.trim().toLowerCase();
      if (!normalizedCity) return;
      if (socket.authType === 'driver' && normalizedCity !== String(socket.driver.city || '').trim().toLowerCase()) return;
      if (socket.authType === 'admin' && !hasAdminPermission(socket, 'rides.read', 'parcels.read')) return;
      socket.join(`city:${normalizedCity}`);
      console.log(`${clientName} joined city room: ${normalizedCity}`);
    });

    socket.on('city:unsubscribe', (city) => {
      if (city) socket.leave(`city:${city.toLowerCase()}`);
    });

    // ─── Ride subscriptions ────────────────────────────────────
    socket.on('ride:subscribe', async (rideId) => {
      if (!rideId || !await canReadRide(socket, rideId)) return;
      socket.join(`ride:${rideId}`);
      const tracking = await redis.getRideTracking(rideId);
      socket.emit('ride:state', tracking);
    });

    socket.on('ride:unsubscribe', (rideId) => {
      if (rideId) socket.leave(`ride:${rideId}`);
    });

    socket.on('rides:subscribe_live', () => {
      if (hasAdminPermission(socket, 'rides.read')) socket.join('live_rides');
    });

    // ─── Driver locations ──────────────────────────────────────
    socket.on('drivers:locations', async (callback) => {
      if (!hasAdminPermission(socket, 'rides.read')) {
        if (typeof callback === 'function') callback({ success: false, error: 'Insufficient permissions.' });
        return;
      }
      try {
        const locations = await redis.getAllOnlineDriverLocations();
        if (typeof callback === 'function') callback({ success: true, data: locations });
      } catch (err) {
        if (typeof callback === 'function') callback({ success: false, error: err.message });
      }
    });

    socket.on('drivers:nearby', async (data, callback) => {
      if (!hasAdminPermission(socket, 'rides.read')) {
        if (typeof callback === 'function') callback({ success: false, error: 'Insufficient permissions.' });
        return;
      }
      try {
        const { lat, lng, radiusKm } = data;
        const drivers = await redis.findDriversNearby(lng, lat, radiusKm || 10);
        if (typeof callback === 'function') callback({ success: true, data: drivers });
      } catch (err) {
        if (typeof callback === 'function') callback({ success: false, error: err.message });
      }
    });

    // ─── Driver telemetry (from driver app) ────────────────────
    socket.on('driver:telemetry', async (data) => {
      try {
        if (socket.authType !== 'driver' || !data) return;
        const { rideId, battery, speed, accuracy, heading, network, signalStrength, lat, lng } = data;
        if (data.driverId != null && String(data.driverId) !== String(socket.driver.id)) return;
        if (lat != null && (!Number.isFinite(Number(lat)) || Number(lat) < -90 || Number(lat) > 90)) return;
        if (lng != null && (!Number.isFinite(Number(lng)) || Number(lng) < -180 || Number(lng) > 180)) return;
        if (rideId != null && !await canReadRide(socket, rideId)) return;
        const driverId = socket.driver.id;

        const telemetryData = { driverId, battery, speed, gpsAccuracy: accuracy, heading, networkType: network, signalStrength, lat, lng, rideId };

        try {
          await prisma.driverTelemetry.create({ data: telemetryData });
        } catch (err) {
          console.error('Socket telemetry write failed:', err.message);
        }

        if (lat != null && lng != null) {
          await redis.setDriverLocation(driverId, { lat, lng, speed, heading, accuracy });
        }

        io.to('live_rides').emit('driver:telemetry_update', {
          driverId,
          battery,
          speed,
          accuracy,
          heading,
          network,
          signalStrength,
          lat,
          lng,
          timestamp: Date.now(),
        });
      } catch (err) {
        console.error('Socket telemetry handler error:', err.message);
      }
    });

    // ─── Emergency ─────────────────────────────────────────────
    socket.on('ride:emergency', async (data) => {
      if (!data?.rideId) return;
      const { rideId, message } = data;
      if (socket.authType === 'admin') {
        if (!hasAdminPermission(socket, 'sos.manage')) return;
        const ride = await q1('SELECT id FROM rides WHERE id = $1', [rideId]).catch((error) => {
          console.error('Socket emergency ride lookup failed:', error.message);
          return null;
        });
        if (!ride) return;
      } else if (!await canReadRide(socket, rideId)) {
        return;
      }
      const triggeredBy = socket.authType === 'driver'
        ? { type: 'driver', name: socket.driver.name, id: socket.driver.id }
        : { type: 'admin', name: socket.admin.name, id: socket.admin.id };

      io.to(`ride:${rideId}`).emit('ride:emergency_alert', {
        rideId,
        message: String(message || 'Emergency alert').slice(0, 500),
        triggeredBy,
        timestamp: Date.now(),
      });

      broadcastToAdminPermission('sos.manage', 'sos:alert', {
        rideId,
        triggeredBy: triggeredBy.type,
        triggererName: triggeredBy.name,
        reason: String(message || 'Driver-triggered SOS').slice(0, 500),
        priority: 'critical',
        timestamp: Date.now(),
      });
    });

    // ─── Driver location (from driver app) ────────────────────
    socket.on('driver:location_update', async (data) => {
      if (socket.authType !== 'driver') return;
      try {
        const { lat, lng, speed, heading, accuracy } = data;
        if (lat == null || lng == null) return;
        if (!Number.isFinite(Number(lat)) || Number(lat) < -90 || Number(lat) > 90) return;
        if (!Number.isFinite(Number(lng)) || Number(lng) < -180 || Number(lng) > 180) return;

        await redis.setDriverLocation(socket.driver.id, { lat, lng, speed, heading, accuracy });

        const locationData = { lat, lng, speed, heading, accuracy, timestamp: Date.now() };
        broadcastDriverLocation(socket.driver.id, locationData);
      } catch (err) {
        console.error(`Driver location update error (${socket.driver.id}):`, err.message);
      }
    });

    // ─── Disconnect ──────────────────────────────────────────
    socket.on('disconnect', async (reason) => {
      console.log(`${socket.authType} disconnected: ${clientName} (${reason})`);
      if (socket.authType === 'driver') {
        await redis.setDriverOffline(socket.driver.id);
      }
    });
  });

  console.log('Socket.IO server initialized');
  return io;
}

function getIO() {
  return io;
}

// ─── Legacy Emit helpers (backwards compatibility) ─────────────────
function broadcastDriverLocation(driverId, locationData) {
  if (!io) return;
  io.to('live_rides').emit('driver:location_update', {
    driverId,
    ...locationData,
    timestamp: Date.now(),
  });
}

function broadcastRideUpdate(rideId, rideData) {
  if (!io) return;
  io.to(`ride:${rideId}`).emit('ride:update', { rideId, ...rideData, timestamp: Date.now() });
  io.to('live_rides').emit('ride:update', { rideId, ...rideData, timestamp: Date.now() });
}

function broadcastToAdmins(event, data) {
  if (!io) return;
  const permission = adminPermissionForEvent(event, data);
  broadcastToAdminPermission(permission, event, data);
}

function broadcastToCity(city, event, data) {
  if (!io || !city) return;
  io.to(`city:${city.toLowerCase()}`).emit(event, { ...data, timestamp: Date.now() });
}

function broadcastPaymentCompleted(rideId, paymentData) {
  if (!io) return;
  io.to(`ride:${rideId}`).emit('payment:completed', { rideId, ...paymentData, timestamp: Date.now() });
  io.to('live_rides').emit('payment:completed', { rideId, ...paymentData, timestamp: Date.now() });
}

function disconnectAdminSessions(adminId) {
  if (!io || !adminId) return;
  io.in(`admin-session:${adminId}`).disconnectSockets(true);
}

function disconnectAdminSession(adminId, tokenJti) {
  if (!io || !adminId || !tokenJti) return;
  io.in(`admin-token:${adminId}:${tokenJti}`).disconnectSockets(true);
}

async function configureSocketRedisAdapter(redisClient) {
  if (!io || !redisClient) throw new Error('Socket.IO and Redis must be initialized before configuring the Redis adapter.');
  const pubClient = redisClient.duplicate();
  const subClient = redisClient.duplicate();
  pubClient.on('error', (error) => console.error('[Socket.IO Redis adapter] publisher error:', error.message));
  subClient.on('error', (error) => console.error('[Socket.IO Redis adapter] subscriber error:', error.message));
  await Promise.all([pubClient.connect(), subClient.connect()]);
  io.adapter(createAdapter(pubClient, subClient));
  socketRedisClients = [pubClient, subClient];
}

async function closeSocketRedisAdapter() {
  await Promise.all(socketRedisClients.map(async (client) => {
    try { await client.quit(); } catch { client.disconnect(); }
  }));
  socketRedisClients = [];
}

// ─── Normalized Realtime Emit Helpers ─────────────────────────
function broadcastRideCreated(rideData) {
  if (!io) return;
  const payload = { ...rideData, timestamp: Date.now() };
  io.to('live_rides').emit('ride.created', payload);
  broadcastToAdminPermission('rides.read', 'ride.created', payload);
  broadcastRideUpdate(rideData.id || rideData.rideId, { event: 'ride_created', ...rideData });
}

function broadcastRideUpdated(rideId, rideData) {
  if (!io) return;
  const payload = { rideId, ...rideData, timestamp: Date.now() };
  io.to(`ride:${rideId}`).emit('ride.updated', payload);
  io.to('live_rides').emit('ride.updated', payload);
  broadcastRideUpdate(rideId, rideData);
}

function broadcastRideStatusChanged(rideId, status, meta = {}) {
  if (!io) return;
  const payload = { rideId, status, ...meta, timestamp: Date.now() };
  io.to(`ride:${rideId}`).emit('ride.status_changed', payload);
  io.to('live_rides').emit('ride.status_changed', payload);
  broadcastToAdminPermission('rides.read', 'ride.status_changed', payload);
  broadcastRideUpdate(rideId, { event: 'status_changed', status, ...meta });
}

function broadcastDriverLocationUpdated(driverId, locationData) {
  if (!io) return;
  const payload = { driverId, ...locationData, timestamp: Date.now() };
  io.to('live_rides').emit('driver.location_updated', payload);
  broadcastDriverLocation(driverId, locationData);
}

function broadcastRideEtaUpdated(rideId, etaData) {
  if (!io) return;
  const payload = { rideId, ...etaData, timestamp: Date.now() };
  io.to(`ride:${rideId}`).emit('ride.eta_updated', payload);
  io.to('live_rides').emit('ride.eta_updated', payload);
}

function broadcastRideAlertCreated(alertData) {
  if (!io) return;
  const payload = { alert: alertData, timestamp: Date.now() };
  const rId = alertData.ride_id || alertData.rideId;
  if (rId) io.to(`ride:${rId}`).emit('ride.alert_created', payload);
  io.to('live_rides').emit('ride.alert_created', payload);
  broadcastToAdminPermission('rides.read', 'ride.alert_created', payload);
}

function broadcastRideAlertUpdated(alertData) {
  if (!io) return;
  const payload = { alert: alertData, timestamp: Date.now() };
  const rId = alertData.ride_id || alertData.rideId;
  if (rId) io.to(`ride:${rId}`).emit('ride.alert_updated', payload);
  io.to('live_rides').emit('ride.alert_updated', payload);
  broadcastToAdminPermission('rides.read', 'ride.alert_updated', payload);
}

function broadcastRideSosTriggered(sosData) {
  if (!io) return;
  const payload = { ...sosData, timestamp: Date.now() };
  const rId = sosData.rideId || sosData.ride_id;
  if (rId) io.to(`ride:${rId}`).emit('ride.sos_triggered', payload);
  io.to('live_rides').emit('ride.sos_triggered', payload);
  broadcastToAdminPermission('sos.manage', 'ride.sos_triggered', payload);
  broadcastToAdminPermission('sos.manage', 'sos:alert', payload);
}

function broadcastRideSosResolved(sosData) {
  if (!io) return;
  const payload = { ...sosData, timestamp: Date.now() };
  const rId = sosData.rideId || sosData.ride_id;
  if (rId) io.to(`ride:${rId}`).emit('ride.sos_resolved', payload);
  io.to('live_rides').emit('ride.sos_resolved', payload);
  broadcastToAdminPermission('sos.manage', 'ride.sos_resolved', payload);
  broadcastToAdminPermission('sos.manage', 'sos:resolved', payload);
}

function broadcastAiAnomalyAlert(alertData) {
  if (!io) return;
  const payload = { alert: alertData, timestamp: Date.now() };
  io.to('live_rides').emit('ai:anomaly_alert', payload);
  broadcastToAdminPermission('rides.read', 'ai:anomaly_alert', payload);
}

module.exports = {
  initSocketIO,
  getIO,
  disconnectAdminSessions,
  disconnectAdminSession,
  configureSocketRedisAdapter,
  closeSocketRedisAdapter,
  broadcastDriverLocation,
  broadcastRideUpdate,
  broadcastToAdmins,
  broadcastToCity,
  broadcastPaymentCompleted,
  broadcastRideCreated,
  broadcastRideUpdated,
  broadcastRideStatusChanged,
  broadcastDriverLocationUpdated,
  broadcastRideEtaUpdated,
  broadcastRideAlertCreated,
  broadcastRideAlertUpdated,
  broadcastRideSosTriggered,
  broadcastRideSosResolved,
  broadcastAiAnomalyAlert,
};
