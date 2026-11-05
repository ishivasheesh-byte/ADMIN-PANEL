const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const redis = require('../config/redis');
const { broadcastDriverLocation, broadcastRideUpdate } = require('../config/socket');
const { haversineDistance } = require('../config/redis');
const { enqueueGpsBulkWrite } = require('../services/queueService');
const { DEFAULT_OPERATIONAL_REGION } = require('../config/constants');

const gpsBuffer = new Map();
const FLUSH_INTERVAL_MS = 30000;
const FLUSH_THRESHOLD = 50;

setInterval(async () => {
  if (gpsBuffer.size === 0) return;
  const locations = Array.from(gpsBuffer.values());
  gpsBuffer.clear();
  try {
    await enqueueGpsBulkWrite({ locations });
  } catch {}
}, FLUSH_INTERVAL_MS);

// ─── Driver Location Update (REST endpoint for driver apps) ─────
exports.updateDriverLocation = async (req, res, next) => {
  try {
    const { driverId, lat, lng, speed, heading, accuracy } = req.body;
    if (lat == null || lng == null) return res.status(400).json({ success: false, message: 'lat and lng are required' });

    await redis.setDriverLocation(driverId, { lat, lng, speed, heading, accuracy });

    const shouldPersist = req.body.persist === true;
    if (shouldPersist) {
      const activeRide = await q1(`SELECT id FROM rides WHERE driver_id = $1 AND status = 'in_progress' LIMIT 1`, [driverId]);
      if (activeRide) {
        const rideLoc = { rideId: activeRide.id, lat, lng, speed: speed || null, heading: heading || null };
        gpsBuffer.set(`${driverId}:${Date.now()}`, rideLoc);
        if (gpsBuffer.size >= FLUSH_THRESHOLD) {
          const locations = Array.from(gpsBuffer.values());
          gpsBuffer.clear();
          try { await enqueueGpsBulkWrite({ locations }); } catch {}
        }
      }
    }

    broadcastDriverLocation(driverId, { lat, lng, speed, heading, accuracy });
    try {
      const { broadcastDriverLocationUpdated } = require('../config/socket');
      broadcastDriverLocationUpdated(driverId, { lat, lng, speed, heading, accuracy });
      const { processLocationUpdate } = require('../services/aiMonitoring/anomalyEngine');
      setImmediate(async () => {
        try {
          const active = await q1(`SELECT id FROM rides WHERE driver_id = $1 AND status IN ('accepted', 'driver_arriving', 'in_progress') LIMIT 1`, [driverId]);
          await processLocationUpdate({
            rideId: active ? active.id : null,
            driverId,
            location: { lat, lng, speed, heading, accuracy, timestamp: Date.now() },
          });
        } catch {}
      });
    } catch {}

    res.json({ success: true, message: 'Location updated' });
  } catch (error) {
    next(error);
  }
};

// ─── Driver Telemetry Update ────────────────────────────────────
exports.updateTelemetry = async (req, res, next) => {
  try {
    const { driverId, rideId, battery, speed, accuracy, heading, network, signalStrength, lat, lng } = req.body;
    if (!driverId) return res.status(400).json({ success: false, message: 'driverId required' });

    try {
      await prisma.driverTelemetry.create({
        data: {
          driverId: String(driverId),
          rideId: rideId ? String(rideId) : null,
          battery: battery != null ? Number(battery) : null,
          speed: speed != null ? Number(speed) : null,
          gpsAccuracy: accuracy != null ? Number(accuracy) : null,
          heading: heading != null ? Number(heading) : null,
          networkType: network ? String(network) : null,
          signalStrength: signalStrength != null ? Number(signalStrength) : null,
          lat: lat != null ? Number(lat) : null,
          lng: lng != null ? Number(lng) : null,
        },
      });
    } catch (err) {
      console.error('Telemetry write failed:', err.message);
    }

    if (lat != null && lng != null) {
      await redis.setDriverLocation(driverId, { lat, lng, speed, heading, accuracy });
      broadcastDriverLocation(driverId, { lat, lng, speed, heading, accuracy, battery, network, signalStrength });
    }

    res.json({ success: true, message: 'Telemetry recorded' });
  } catch (error) {
    next(error);
  }
};

// ─── Get single driver's live location ──────────────────────────
exports.getDriverLocation = async (req, res, next) => {
  try {
    let location = await redis.getDriverLocation(req.params.driverId);
    if (!location) {
      const dbLoc = await q1(
        `SELECT latitude AS lat, longitude AS lng, EXTRACT(EPOCH FROM updated_at) * 1000 AS timestamp FROM driver_locations WHERE driver_id = $1`,
        [req.params.driverId]
      );
      if (dbLoc && dbLoc.lat != null && dbLoc.lng != null) {
        location = {
          lat: parseFloat(dbLoc.lat),
          lng: parseFloat(dbLoc.lng),
          speed: 0,
          heading: 0,
          accuracy: 10,
          timestamp: Number(dbLoc.timestamp) || Date.now(),
        };
      }
    }
    if (!location) return res.json({ success: true, data: null, message: 'Driver location not available' });

    const driver = await q1(`
      SELECT d.id, d.full_name AS "name", d.phone,
        CASE WHEN NOT COALESCE(d.is_active, TRUE) THEN 'suspended'
             WHEN COALESCE(d.is_online, FALSE) THEN 'online' ELSE 'offline' END AS status,
        COALESCE(d.rating, 0)::float8 AS "avgRating",
        v.plate_number AS "vehiclePlateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType"
      FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE d.id = $1
    `, [req.params.driverId]);
    if (driver) {
      driver.vehicle = {
        make: null,
        model: driver.vehicleModel || null,
        plateNumber: driver.vehiclePlateNumber || null,
        color: null,
        vehicleType: driver.vehicleType || null,
      };
      delete driver.vehiclePlateNumber;
      delete driver.vehicleModel;
      delete driver.vehicleType;
    }

    res.json({
      success: true,
      data: {
        ...driver,
        location,
        lastUpdate: location.timestamp,
        isStale: Date.now() - location.timestamp > 30000,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get all online driver locations ────────────────────────────
exports.getAllOnlineLocations = async (req, res, next) => {
  try {
    let locations = await redis.getAllOnlineDriverLocations();
    const redisDriverIds = new Set(locations.map((l) => String(l.driverId)));

    // Fallback/enrich with PostgreSQL driver_locations for drivers online in core backend
    try {
      const dbOnlineDrivers = await query(`
        SELECT dl.driver_id AS "driverId", dl.latitude AS lat, dl.longitude AS lng,
               EXTRACT(EPOCH FROM dl.updated_at) * 1000 AS timestamp
        FROM driver_locations dl
        JOIN drivers d ON d.id = dl.driver_id
        WHERE COALESCE(d.is_online, FALSE) = TRUE AND COALESCE(d.is_active, TRUE) = TRUE
      `);
      for (const row of dbOnlineDrivers.rows) {
        if (!redisDriverIds.has(String(row.driverId)) && row.lat != null && row.lng != null) {
          locations.push({
            driverId: row.driverId,
            lat: parseFloat(row.lat),
            lng: parseFloat(row.lng),
            speed: 0,
            heading: 0,
            accuracy: 10,
            timestamp: Number(row.timestamp) || Date.now(),
          });
          redisDriverIds.add(String(row.driverId));
        }
      }
    } catch (dbErr) {
      console.warn('[getAllOnlineLocations] DB fallback warning:', dbErr.message);
    }

    if (req.query.all !== 'true') {
      const centerLat = req.query.lat != null ? parseFloat(req.query.lat) : DEFAULT_OPERATIONAL_REGION.latitude;
      const centerLng = req.query.lng != null ? parseFloat(req.query.lng) : DEFAULT_OPERATIONAL_REGION.longitude;
      const maxRadius = req.query.radiusKm != null ? parseFloat(req.query.radiusKm) : DEFAULT_OPERATIONAL_REGION.radiusKm;
      locations = locations.filter((loc) => {
        if (loc.lat == null || loc.lng == null) return false;
        return haversineDistance(centerLat, centerLng, parseFloat(loc.lat), parseFloat(loc.lng)) <= maxRadius;
      });
    }
    const driverIds = locations.map((l) => l.driverId);
    if (!driverIds.length) return res.json({ success: true, data: [], meta: { total: 0, active: 0, stale: 0 } });

    const drivers = await query(`
      SELECT d.id, d.full_name AS "name", d.phone, COALESCE(d.rating, 0)::float8 AS "avgRating", d.gender,
        v.plate_number AS "vehiclePlateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType"
      FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE d.id = ANY($1::int[])
    `, [driverIds]);

    const driverMap = new Map(drivers.rows.map((d) => {
      d.vehicle = {
        make: null,
        model: d.vehicleModel || null,
        plateNumber: d.vehiclePlateNumber || null,
        color: null,
        vehicleType: d.vehicleType || null,
      };
      delete d.vehiclePlateNumber;
      delete d.vehicleModel;
      delete d.vehicleType;
      return [d.id, d];
    }));
    const enriched = locations.map((loc) => ({
      ...driverMap.get(loc.driverId),
      location: { lat: loc.lat, lng: loc.lng, speed: loc.speed, heading: loc.heading, accuracy: loc.accuracy, timestamp: loc.timestamp },
      isStale: Date.now() - loc.timestamp > 30000,
    }));

    res.json({
      success: true,
      data: enriched,
      meta: { total: enriched.length, active: enriched.filter((d) => !d.isStale).length, stale: enriched.filter((d) => d.isStale).length },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Find nearby drivers ────────────────────────────────────────
exports.findNearbyDrivers = async (req, res, next) => {
  try {
    const { lat, lng, radiusKm, radius, customerId } = req.query;
    if (lat == null || lng == null) return res.status(400).json({ success: false, message: 'lat and lng are required' });

    const effectiveRadius = parseFloat(radiusKm) || parseFloat(radius) || DEFAULT_OPERATIONAL_REGION.radiusKm;
    let nearby = await redis.findDriversNearby(parseFloat(lng), parseFloat(lat), effectiveRadius);

    // Fallback to PostgreSQL driver_locations if Redis returns no nearby drivers
    if (!nearby || nearby.length === 0) {
      try {
        const dbNearby = await query(`
          SELECT dl.driver_id AS "driverId", dl.latitude AS lat, dl.longitude AS lng
          FROM driver_locations dl
          JOIN drivers d ON d.id = dl.driver_id
          WHERE COALESCE(d.is_online, FALSE) = TRUE
            AND COALESCE(d.is_active, TRUE) = TRUE
            AND COALESCE(d.is_verified, FALSE) = TRUE
        `);
        const pLat = parseFloat(lat);
        const pLng = parseFloat(lng);
        nearby = dbNearby.rows
          .map((r) => ({
            driverId: r.driverId,
            lat: parseFloat(r.lat),
            lng: parseFloat(r.lng),
            speed: 0,
            heading: 0,
          }))
          .filter((r) => haversineDistance(pLat, pLng, r.lat, r.lng) <= effectiveRadius);
      } catch (dbErr) {
        console.warn('[findNearbyDrivers] DB fallback warning:', dbErr.message);
      }
    }

    const driverIds = (nearby || []).map((d) => d.driverId);
    if (!driverIds.length) {
      return res.json({ success: true, data: [] });
    }

    let drivers = await query(`
      SELECT d.id, d.full_name AS "name", d.phone, COALESCE(d.rating, 0)::float8 AS "avgRating", d.gender,
        v.plate_number AS "vehiclePlateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType"
      FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE d.id = ANY($1::int[]) AND COALESCE(d.is_verified, FALSE) = TRUE AND COALESCE(d.is_online, FALSE) = TRUE
    `, [driverIds]);

    drivers.rows.forEach((d) => {
      d.vehicle = {
        make: null,
        model: d.vehicleModel || null,
        plateNumber: d.vehiclePlateNumber || null,
        color: null,
        vehicleType: d.vehicleType || null,
      };
      delete d.vehiclePlateNumber;
      delete d.vehicleModel;
      delete d.vehicleType;
    });
    drivers = drivers.rows;

    if (customerId) {
      const customer = await q1(`SELECT gender FROM users WHERE id::text = $1 OR phone = $1`, [customerId]);
      if (customer) {
        const customerGender = (customer.gender || '').toLowerCase();
        drivers = drivers.filter((d) => {
          const driverGender = (d.gender || '').toLowerCase();
          if (driverGender === 'female' && customerGender !== 'female') return false;
          return true;
        });
      }
    }

    if (drivers.length > 0) {
      const activeDriverIds = drivers.map((d) => d.id);
      const busyRides = await query(`
        SELECT DISTINCT driver_id AS "driverId" FROM rides
        WHERE driver_id = ANY($1::int[]) AND status IN ('accepted', 'in_progress')
      `, [activeDriverIds]);
      const busySet = new Set(busyRides.rows.map((r) => r.driverId));
      drivers = drivers.filter((d) => !busySet.has(d.id));
    }

    const driverMap = new Map(drivers.map((d) => [d.id, d]));
    const enriched = nearby.map((n) => ({
      ...driverMap.get(n.driverId),
      location: { lat: n.lat, lng: n.lng, speed: n.speed, heading: n.heading },
      distanceKm: parseFloat(haversineDistance(parseFloat(lat), parseFloat(lng), n.lat, n.lng).toFixed(2)),
    }));
    enriched.sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({ success: true, data: enriched });
  } catch (error) {
    next(error);
  }
};

// ─── Start ride tracking ────────────────────────────────────────
exports.startTracking = async (req, res, next) => {
  try {
    const { rideId } = req.params;
    const ride = await q1(`
      SELECT r.id, r.driver_id AS "driverId", r.customer_phone AS "customerId",
        r.pickup_lat AS "originLat", r.pickup_lng AS "originLng", r.pickup_address AS "originAddress",
        r.drop_lat AS "destLat", r.drop_lng AS "destLng", r.drop_address AS "destAddress",
        r.status, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber"
      FROM rides r WHERE r.id = $1
    `, [rideId]);
    if (!ride) return res.status(404).json({ success: false, message: 'Ride not found' });

    await redis.setRideTracking(rideId, {
      driverId: ride.driverId,
      customerId: ride.customerId,
      origin: { lat: ride.originLat, lng: ride.originLng, address: ride.originAddress },
      destination: { lat: ride.destLat, lng: ride.destLng, address: ride.destAddress },
      status: ride.status,
      startedAt: Date.now(),
    });

    broadcastRideUpdate(rideId, { event: 'tracking_started', ride: { rideNumber: ride.rideNumber, status: ride.status } });

    res.json({ success: true, message: 'Tracking started', data: { rideId } });
  } catch (error) {
    next(error);
  }
};

// ─── Stop ride tracking ─────────────────────────────────────────
exports.stopTracking = async (req, res, next) => {
  try {
    const { rideId } = req.params;
    await redis.removeRideTracking(rideId);
    broadcastRideUpdate(rideId, { event: 'tracking_stopped' });
    res.json({ success: true, message: 'Tracking stopped' });
  } catch (error) {
    next(error);
  }
};

// ─── Get ride tracking state ────────────────────────────────────
exports.getTrackingState = async (req, res, next) => {
  try {
    const tracking = await redis.getRideTracking(req.params.rideId);
    if (!tracking) return res.json({ success: true, data: null, message: 'No active tracking for this ride' });

    const driverLocation = tracking.driverId ? await redis.getDriverLocation(tracking.driverId) : null;

    res.json({
      success: true,
      data: { ...tracking, driverLocation, durationMs: Date.now() - tracking.startedAt },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Simulate driver location (for testing) ─────────────────────
exports.simulateDriverLocation = async (req, res, next) => {
  try {
    const { driverId, originLat, originLng, destLat, destLng } = req.body;
    if (!driverId || !originLat || !originLng || !destLat || !destLng) {
      return res.status(400).json({ success: false, message: 'driverId, origin/dest coordinates required' });
    }

    const steps = 20;
    const locations = [];
    for (let i = 0; i <= steps; i++) {
      const progress = i / steps;
      const lat = originLat + (destLat - originLat) * progress + (Math.random() - 0.5) * 0.001;
      const lng = originLng + (destLng - originLng) * progress + (Math.random() - 0.5) * 0.001;
      const speed = 15 + Math.random() * 25;
      const heading = Math.atan2(destLng - originLng, destLat - originLat) * (180 / Math.PI);
      locations.push({ lat, lng, speed, heading, accuracy: 5 + Math.random() * 10 });
    }

    for (const loc of locations) {
      await redis.setDriverLocation(driverId, loc);
      broadcastDriverLocation(driverId, loc);
    }

    res.json({ success: true, message: `${locations.length} simulated locations broadcast`, data: { driverId, steps: locations.length } });
  } catch (error) {
    next(error);
  }
};

// ─── Get driver's latest telemetry ────────────────────────────
exports.getLatestTelemetry = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const latest = await prisma.driverTelemetry.findFirst({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
      select: {
        battery: true,
        speed: true,
        gpsAccuracy: true,
        heading: true,
        networkType: true,
        signalStrength: true,
        lat: true,
        lng: true,
        rideId: true,
        createdAt: true,
      },
    });

    if (!latest) {
      return res.json({ success: true, data: null, message: 'No telemetry data available' });
    }

    const ageMs = Date.now() - new Date(latest.createdAt).getTime();
    const isStale = ageMs > 60000;

    res.json({
      success: true,
      data: {
        ...latest,
        ageMs,
        isStale,
        lastUpdate: latest.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Geocoding proxy ────────────────────────────────────────────
exports.geocode = async (req, res, next) => {
  try {
    const mapsService = require('../services/mapsService');
    const result = await mapsService.geocodeAddress(req.query.address);
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message.includes('API key')) return res.status(503).json({ success: false, message: error.message });
    next(error);
  }
};

exports.reverseGeocode = async (req, res, next) => {
  try {
    const mapsService = require('../services/mapsService');
    const result = await mapsService.reverseGeocode(parseFloat(req.query.lat), parseFloat(req.query.lng));
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message.includes('API key')) return res.status(503).json({ success: false, message: error.message });
    next(error);
  }
};

exports.placesSearch = async (req, res, next) => {
  try {
    const mapsService = require('../services/mapsService');
    const result = await mapsService.placesAutocomplete(req.query.input, {
      location: req.query.lat ? { lat: parseFloat(req.query.lat), lng: parseFloat(req.query.lng) } : undefined,
      radius: req.query.radius ? parseInt(req.query.radius) : undefined,
      country: req.query.country,
    });
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message.includes('API key')) return res.status(503).json({ success: false, message: error.message });
    next(error);
  }
};

exports.route = async (req, res, next) => {
  try {
    const mapsService = require('../services/mapsService');
    const { originLat, originLng, destLat, destLng } = req.query;
    const result = await mapsService.getRoute(
      { lat: parseFloat(originLat), lng: parseFloat(originLng) },
      { lat: parseFloat(destLat), lng: parseFloat(destLng) }
    );
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message.includes('API key')) return res.status(503).json({ success: false, message: error.message });
    next(error);
  }
};

exports.registerDeviceToken = async (req, res, next) => {
  try {
    const { token, userType, userId, platform } = req.body;

    if (!token || !userType || !userId) {
      return res.status(400).json({ success: false, message: 'token, userType, and userId are required' });
    }

    if (!['customer', 'driver'].includes(userType)) {
      return res.status(400).json({ success: false, message: 'userType must be customer or driver' });
    }

    const existing = await prisma.deviceToken.findUnique({ where: { token } });
    if (existing) {
      await prisma.deviceToken.update({
        where: { token },
        data: { isActive: true, lastUsedAt: new Date() },
      });
      return res.json({ success: true, message: 'Device token updated' });
    }

    // Deactivate old tokens for this user (device reinstall / new token)
    await prisma.deviceToken.updateMany({
      where: { userType, userId, isActive: true },
      data: { isActive: false },
    });

    await prisma.deviceToken.create({
      data: {
        token,
        userType,
        userId,
        platform: platform || 'android',
        lastUsedAt: new Date(),
      },
    });

    // Synchronize to mobile fcm_tokens and drivers table for push delivery compatibility
    if (userType === 'driver') {
      try {
        const driver = await q1(`SELECT phone FROM drivers WHERE id = $1`, [userId]);
        if (driver?.phone) {
          await query(`
            INSERT INTO fcm_tokens (phone, user_type, fcm_token, updated_at)
            VALUES ($1, 'driver', $2, NOW())
            ON CONFLICT (phone, user_type) DO UPDATE SET fcm_token = EXCLUDED.fcm_token, updated_at = NOW()
          `, [driver.phone, token]);
          await query(`UPDATE drivers SET fcm_token = $1 WHERE id = $2`, [token, userId]);
        }
      } catch (syncErr) {
        console.warn('Failed to sync fcm_tokens for driver:', syncErr.message);
      }
    }

    res.status(201).json({ success: true, message: 'Device token registered' });
  } catch (error) {
    next(error);
  }
};

// ─── Operational Location (From Platform Settings) ─────────────
exports.getOperationalLocation = async (req, res, next) => {
  try {
    const settings = await prisma.platformSetting.findMany({
      where: {
        key: { in: ['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'] },
      },
    });

    const map = {};
    for (const s of settings) {
      if (s && s.key) map[s.key] = s.value;
    }

    const CITY_COORDS = {
      'delhi ncr': { lat: 28.6139, lng: 77.2090, label: 'Delhi NCR' },
      'delhi': { lat: 28.6139, lng: 77.2090, label: 'Delhi' },
      'new delhi': { lat: 28.6139, lng: 77.2090, label: 'New Delhi' },
      'bengaluru': { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
      'bangalore': { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
      'mumbai': { lat: 19.0760, lng: 72.8777, label: 'Mumbai' },
      'hyderabad': { lat: 17.3850, lng: 78.4867, label: 'Hyderabad' },
      'pune': { lat: 18.5204, lng: 73.8567, label: 'Pune' },
      'chennai': { lat: 13.0827, lng: 80.2707, label: 'Chennai' },
      'kolkata': { lat: 22.5726, lng: 88.3639, label: 'Kolkata' },
      'jaipur': { lat: 26.9124, lng: 75.7873, label: 'Jaipur' },
      'lucknow': { lat: 26.8467, lng: 80.9462, label: 'Lucknow' },
      'kochi': { lat: 9.9312, lng: 76.2673, label: 'Kochi' },
      'davangere': { lat: 14.4644, lng: 75.9218, label: 'Davangere' },
      'ahmedabad': { lat: 23.0225, lng: 72.5714, label: 'Ahmedabad' },
      'chandigarh': { lat: 30.7333, lng: 76.7794, label: 'Chandigarh' },
    };

    let city = (map.platform_city || '').trim();
    let address = (map.platform_address || '').trim();
    let lat = parseFloat(map.platform_latitude);
    let lng = parseFloat(map.platform_longitude);

    if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) {
      const cityKey = city.toLowerCase();
      const matched = CITY_COORDS[cityKey];
      if (matched) {
        lat = matched.lat;
        lng = matched.lng;
      }
    }

    // Auto-reconcile coordinate/city mismatches: if coordinates are around Delhi NCR (28.614, 77.209)
    if (!isNaN(lat) && !isNaN(lng)) {
      const distFromDelhi = Math.sqrt((lat - 28.6139) ** 2 + (lng - 77.2090) ** 2);
      if (distFromDelhi < 0.6 && (!city || city.toLowerCase().includes('bengaluru') || city.toLowerCase().includes('bangalore'))) {
        city = 'Delhi NCR';
        if (!address || address.toLowerCase().includes('bengaluru') || address.toLowerCase().includes('karnataka')) {
          address = 'Connaught Place, New Delhi, Delhi NCR, India';
        }
      }
    }

    const isConfigured = Boolean(city || (!isNaN(lat) && !isNaN(lng)));

    res.json({
      success: true,
      data: {
        city: city || DEFAULT_OPERATIONAL_REGION.city,
        address: address || (city ? `${city}, India` : DEFAULT_OPERATIONAL_REGION.address),
        lat: !isNaN(lat) ? lat : DEFAULT_OPERATIONAL_REGION.latitude,
        lng: !isNaN(lng) ? lng : DEFAULT_OPERATIONAL_REGION.longitude,
        // Keep this endpoint compatible with every map consumer. Some use the
        // short map names while Settings and status views use the full names.
        latitude: !isNaN(lat) ? lat : DEFAULT_OPERATIONAL_REGION.latitude,
        longitude: !isNaN(lng) ? lng : DEFAULT_OPERATIONAL_REGION.longitude,
        radiusKm: DEFAULT_OPERATIONAL_REGION.radiusKm,
        isConfigured,
      },
    });
  } catch (error) {
    next(error);
  }
};
