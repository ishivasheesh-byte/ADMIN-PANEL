const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const prisma = require('./database');
const { q1 } = require('./pg');
const redis = require('./redis');

let io = null;

function initSocketIO(server) {
  const rawCors = (process.env.CORS_ORIGINS || '').replace(/^["']|["']$/g, '');
  const corsOrigins = rawCors
    ? rawCors.split(',').map((s) => s.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '')).filter(Boolean)
    : process.env.NODE_ENV === 'production'
      ? ['https://admin.torkk.in']
      : ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:5174'];

  if (!corsOrigins.includes('https://admin.torkk.in')) {
    corsOrigins.push('https://admin.torkk.in');
  }

  io = new Server(server, {
    cors: {
      origin: corsOrigins.includes('*') ? '*' : corsOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 30000,
    pingInterval: 10000,
    transports: ['websocket', 'polling'],
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      const admin = await prisma.admin.findUnique({
        where: { id: decoded.id },
        include: { role: { select: { name: true } } },
      });
      if (admin && admin.isActive) {
        socket.authType = 'admin';
        socket.admin = { id: admin.id, name: admin.name, role: admin.role?.name || null };
        return next();
      }

      const driver = await q1(`SELECT id, full_name AS "name", COALESCE(is_active, TRUE) AS "isActive" FROM drivers WHERE id = $1`, [decoded.id]);
      if (driver && driver.isActive) {
        socket.authType = 'driver';
        socket.driver = { id: driver.id, name: driver.name, city: null };
        return next();
      }

      next(new Error('Invalid token'));
    } catch (err) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', async (socket) => {
    const clientName = socket.authType === 'driver' ? socket.driver.name : socket.admin.name;
    console.log(`${socket.authType} connected: ${clientName} (${socket.id})`);

    if (socket.authType === 'admin') {
      socket.join('admins');
      socket.join(`admin:${socket.admin.id}`);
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
      if (city && typeof city === 'string') {
        socket.join(`city:${city.toLowerCase()}`);
        console.log(`${clientName} joined city room: ${city}`);
      }
    });

    socket.on('city:unsubscribe', (city) => {
      if (city) socket.leave(`city:${city.toLowerCase()}`);
    });

    // ─── Ride subscriptions ────────────────────────────────────
    socket.on('ride:subscribe', async (rideId) => {
      socket.join(`ride:${rideId}`);
      const tracking = await redis.getRideTracking(rideId);
      socket.emit('ride:state', tracking);
    });

    socket.on('ride:unsubscribe', (rideId) => {
      socket.leave(`ride:${rideId}`);
    });

    socket.on('rides:subscribe_live', () => {
      socket.join('live_rides');
    });

    // ─── Driver locations ──────────────────────────────────────
    socket.on('drivers:locations', async (callback) => {
      try {
        const locations = await redis.getAllOnlineDriverLocations();
        if (typeof callback === 'function') callback({ success: true, data: locations });
      } catch (err) {
        if (typeof callback === 'function') callback({ success: false, error: err.message });
      }
    });

    socket.on('drivers:nearby', async (data, callback) => {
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
        const { driverId, rideId, battery, speed, accuracy, heading, network, signalStrength, lat, lng } = data;
        if (!driverId) return;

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
      const { rideId, message } = data;
      const triggeredBy = socket.authType === 'driver'
        ? { type: 'driver', name: socket.driver.name, id: socket.driver.id }
        : { type: 'admin', name: socket.admin.name, id: socket.admin.id };

      io.to(`ride:${rideId}`).emit('ride:emergency_alert', {
        rideId,
        message: message || 'Emergency alert',
        triggeredBy,
        timestamp: Date.now(),
      });

      io.to('admins').emit('sos:alert', {
        rideId,
        triggeredBy: triggeredBy.type,
        triggererName: triggeredBy.name,
        reason: message || 'Driver-triggered SOS',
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

// ─── Emit helpers ──────────────────────────────────────────────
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
  io.to('admins').emit(event, { ...data, timestamp: Date.now() });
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

module.exports = { initSocketIO, getIO, broadcastDriverLocation, broadcastRideUpdate, broadcastToAdmins, broadcastToCity, broadcastPaymentCompleted };
