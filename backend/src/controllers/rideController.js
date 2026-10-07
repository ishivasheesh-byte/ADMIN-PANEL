const prisma = require('../config/database');
const pg = require('../config/pg');
const { query, q1, tx } = pg;
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { validateTransition } = require('../services/rideStateMachine');
const { calculateFare } = require('../services/fareCalculator');
const { setRideTracking, removeRideTracking, getDriverLocation, getRideTracking, haversineDistance } = require('../config/redis');
const { broadcastRideUpdate, broadcastToAdmins, broadcastPaymentCompleted } = require('../config/socket');
const { logActivity } = require('../middleware/auth');
const { sendToCustomer, sendToDriver } = require('../services/pushService');
const { sendEmail } = require('../services/emailService');
const { createAdminNotification, createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');
const { buildEmailTemplate } = require('../templates/emailBuilder');
const { DEFAULT_OPERATIONAL_REGION } = require('../config/constants');
const { evaluateDriverLocation, isValidCoordinate } = require('../utils/locationFreshness');
const crypto = require('crypto');
const { goBackendClient, GoBackendError } = require('../services/goBackend/client');

const OPERATIONAL_ACTIVE_STATUSES = ['driver_assigned', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp', 'accepted', 'in_progress'];
const REQUEST_STATUSES = ['requested', 'searching'];
const ACTIVE_STATUSES = ['requested', 'searching', ...OPERATIONAL_ACTIVE_STATUSES];
const ARCHIVED_STATUSES = ['completed', 'cancelled', 'expired'];

async function recordRideEvent(rideId, fromStatus, toStatus, req, metadata = null) {
  await prisma.rideEvent.create({
    data: {
      rideId: String(rideId),
      fromStatus,
      toStatus,
      triggeredBy: 'admin',
      triggeredById: req?.admin?.id || null,
      metadata,
    },
  });
}

const RIDE_SELECT = `
  r.id,
  CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
  r.status,
  r.pickup_address AS "originAddress",
  r.drop_address AS "destAddress",
  r.pickup_lat AS "originLat",
  r.pickup_lng AS "originLng",
  r.drop_lat AS "destLat",
  r.drop_lng AS "destLng",
  r.vehicle_type AS "vehicleType",
  CASE WHEN c.gender ILIKE 'female' THEN 'female_safe' ELSE 'standard' END AS "rideType",
  r.distance_km::float8 AS "distance",
  r.estimated_fare::float8 AS "fareEstimate",
  r.estimated_fare::float8 AS "fareFinal",
  COALESCE(r.driver_earnings, 0)::float8 AS "driverEarnings",
  r.payment_method AS "paymentMethod",
  r.transaction_id AS "transactionId",
  r.upi_id AS "upiId",
  r.pickup_otp AS "otp",
  r.is_picked_up AS "isPickedUp",
  r.is_dropped AS "isDropped",
  r.male_passengers AS "malePassengers",
  r.female_passengers AS "femalePassengers",
  COALESCE(dr.rating, 0)::float8 AS "rating",
  (SELECT e.metadata FROM ride_events e WHERE e.ride_id = r.id::text AND e.to_status = 'cancelled' ORDER BY e.created_at DESC LIMIT 1) AS "cancelEventMeta",
  r.created_at AS "requestedAt",
  r.created_at AS "createdAt",
  r.updated_at AS "updatedAt",
  r.updated_at AS "completedAt",
  c.id AS "customerId",
  c.full_name AS "customerName",
  c.phone AS "customerPhone",
  c.email AS "customerEmail",
  c.gender AS "customerGender",
  COALESCE(c.is_active, TRUE) AS "customerStatus",
  (SELECT count(*)::int FROM rides rc WHERE rc.customer_phone = c.phone) AS "customerTotalRides",
  d.id AS "driverId",
  d.full_name AS "driverName",
  d.phone AS "driverPhone",
  d.email AS "driverEmail",
  COALESCE(d.rating, 0) AS "driverAvgRating",
  CASE WHEN NOT COALESCE(d.is_active, TRUE) THEN 'suspended'
       WHEN COALESCE(d.is_online, FALSE) THEN 'online' ELSE 'offline' END AS "driverStatus",
  (SELECT count(*)::int FROM rides rd WHERE rd.driver_id = d.id AND rd.status = 'completed') AS "driverTotalRides",
  COALESCE(dw.total_earnings, 0)::float8 AS "driverTotalEarnings",
  v.plate_number AS "vehiclePlate",
  v.model AS "vehicleModel",
  v.vehicle_type AS "vehicleVehicleType"
`;

const RIDE_FROM = `
  FROM rides r
  LEFT JOIN users c ON c.phone = r.customer_phone
  LEFT JOIN drivers d ON d.id = r.driver_id
  LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
  LEFT JOIN vehicles v ON v.driver_id = d.id
  LEFT JOIN driver_ratings dr ON dr.ride_id = r.id::text
`;

function buildRideRow(row) {
  if (!row) return row;
  const ride = { ...row };
  const cancelMeta = row.cancelEventMeta;
  if (cancelMeta) {
    ride.cancelledBy = cancelMeta.cancelledBy || null;
    ride.cancelReason = cancelMeta.reason || null;
  }
  delete ride.cancelEventMeta;
  ride.customer = { id: row.customerId, name: row.customerName, phone: row.customerPhone, email: row.customerEmail, gender: row.customerGender, status: row.customerStatus, totalRides: row.customerTotalRides, avgRating: 0, isVerified: true, createdAt: row.requestedAt };
  ride.driver = row.driverId ? {
    id: row.driverId,
    name: row.driverName,
    phone: row.driverPhone,
    email: row.driverEmail,
    avgRating: row.driverAvgRating,
    status: row.driverStatus,
    totalRides: row.driverTotalRides,
    totalEarnings: row.driverTotalEarnings,
    city: null,
    vehicle: { make: null, model: row.vehicleModel || null, plateNumber: row.vehiclePlate || null, color: null, vehicleType: row.vehicleVehicleType || row.vehicleType || null },
  } : null;
  return ride;
}

function buildSearchConditions(search, alias, params) {
  if (!search) return null;
  params.push(`%${search}%`);
  const i = params.length;
  return `(r.pickup_address ILIKE $${i} OR r.drop_address ILIKE $${i} OR r.id::text = $${i}
    OR c.full_name ILIKE $${i} OR c.phone ILIKE $${i}
    OR d.full_name ILIKE $${i} OR d.phone ILIKE $${i} OR CONCAT('RK-', LPAD(r.id::text, 4, '0')) ILIKE $${i})`;
}

// ─── GET /rides ────────────────────────────────────────────────
exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { search, status, city, driverId, customerId, paymentMethod, dateFrom, dateTo, minFare, maxFare, sortBy, sortOrder } = req.query;

    const where = ['1=1'];
    const params = [];
    if (status) { params.push(status); where.push(`r.status = $${params.length}`); }
    if (driverId) { params.push(driverId); where.push(`r.driver_id = $${params.length}`); }
    if (customerId) { params.push(customerId); where.push(`c.id = $${params.length}`); }
    if (paymentMethod) { params.push(paymentMethod); where.push(`r.payment_method = $${params.length}`); }
    if (dateFrom || dateTo) {
      if (dateFrom) { params.push(dateFrom); where.push(`r.created_at >= $${params.length}::timestamp`); }
      if (dateTo) { params.push(`${dateTo}T23:59:59.000Z`); where.push(`r.created_at <= $${params.length}::timestamp`); }
    }
    if (minFare) { params.push(parseFloat(minFare)); where.push(`r.estimated_fare >= $${params.length}`); }
    if (maxFare) { params.push(parseFloat(maxFare)); where.push(`r.estimated_fare <= $${params.length}`); }
    if (city) {
      params.push(`%${city}%`);
      const i = params.length;
      where.push(`(r.pickup_address ILIKE $${i} OR r.drop_address ILIKE $${i})`);
    }
    const searchCond = buildSearchConditions(search, null, params);
    if (searchCond) where.push(searchCond);

    const sortCol = sortBy === 'date' ? 'r.created_at' : sortBy === 'fare' ? 'r.estimated_fare' : 'r.created_at';
    const dir = String(sortOrder || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const cond = where.join(' AND ');

    const countFrom = (searchCond || customerId)
      ? 'FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone LEFT JOIN drivers d ON d.id = r.driver_id'
      : 'FROM rides r';

    const [data, countRes] = await Promise.all([
      query(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE ${cond} ORDER BY ${sortCol} ${dir} LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${countFrom} WHERE ${cond}`, params),
    ]);

    res.json({ success: true, data: data.rows.map(buildRideRow), pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/stats ─────────────────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM rides WHERE created_at >= date_trunc('day', NOW())) AS "totalToday",
        (SELECT count(*)::int FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "completed",
        (SELECT count(*)::int FROM rides WHERE status = 'cancelled' AND created_at >= date_trunc('day', NOW())) AS "cancelled",
        (SELECT count(*)::int FROM rides WHERE status IN ('requested','accepted','in_progress')) AS "ongoing",
        (SELECT count(*)::int FROM rides) AS "totalAll",
        (SELECT COALESCE(AVG(estimated_fare), 0)::float8 FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "avgFare"
    `);
    stats.completionRate = stats.totalToday > 0 ? Math.round((stats.completed / stats.totalToday) * 100) : 0;
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/live ──────────────────────────────────────────
exports.getLive = async (req, res, next) => {
  try {
    const { city, paymentMethod, status, search, vehicleType, includePreDispatch } = req.query;

    const baseStatuses = includePreDispatch === 'true' ? ACTIVE_STATUSES : OPERATIONAL_ACTIVE_STATUSES;
    const where = [`r.status IN (${baseStatuses.map((_, i) => `$${i + 1}`).join(', ')})`];
    const params = [...baseStatuses];
    const normalizedStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
    if (normalizedStatus && normalizedStatus !== 'all') {
      const matchStatus = ACTIVE_STATUSES.find((s) => s.toLowerCase() === normalizedStatus);
      if (matchStatus) {
        where.length = 1;
        params.length = 0;
        params.push(matchStatus);
        where[0] = `r.status = $1`;
      } else {
        return res.json({ success: true, data: [] });
      }
    }
    if (city) { params.push(`%${city}%`); where.push(`(r.pickup_address ILIKE $${params.length} OR r.drop_address ILIKE $${params.length})`); }
    if (paymentMethod) { params.push(paymentMethod); where.push(`r.payment_method = $${params.length}`); }
    if (vehicleType) { params.push(vehicleType.trim()); where.push(`LOWER(COALESCE(v.vehicle_type, r.vehicle_type)) = LOWER($${params.length})`); }
    const searchCond = buildSearchConditions(search, null, params);
    if (searchCond) where.push(searchCond);

    const { rows } = await query(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE ${where.join(' AND ')} ORDER BY r.created_at DESC`, params);

    const sosRows = await query(`
      SELECT ride_id AS "rideId", id, status, created_at AS "createdAt"
      FROM sos_events WHERE status IN ('active') AND ride_id IN (${rows.map((_, i) => `$${i + 1}`).join(', ') || 'NULL'})
    `, rows.map((r) => r.id));
    const sosByRide = {};
    sosRows.rows.forEach((s) => {
      sosByRide[s.rideId] = [...(sosByRide[s.rideId] || []), s];
    });

    const locRows = rows.filter((r) => r.driverId).length
      ? await query(`
          SELECT driver_id AS "driverId", latitude AS "lat", longitude AS "lng", updated_at AS "recordedAt"
          FROM driver_locations WHERE driver_id IN (${rows.filter((r) => r.driverId).map((_, i) => `$${i + 1}`).join(', ')})
        `, rows.filter((r) => r.driverId).map((r) => r.driverId))
      : { rows: [] };
    const locByDriver = {};
    locRows.rows.forEach((l) => (locByDriver[l.driverId] = l));

    const enriched = rows.map((r) => {
      const ride = buildRideRow(r);
      const rawLoc = locByDriver[r.driverId] || null;
      const locEval = evaluateDriverLocation(rawLoc, r.originLat, r.originLng, r.destLat, r.destLng);

      const distCovered = locEval.isValid && rawLoc && r.originLat && r.originLng
        ? haversineDistance(r.originLat, r.originLng, Number(rawLoc.lat), Number(rawLoc.lng))
        : null;
      const distRemaining = locEval.isValid && rawLoc && r.destLat && r.destLng
        ? haversineDistance(Number(rawLoc.lat), Number(rawLoc.lng), r.destLat, r.destLng)
        : null;
      const sosList = sosByRide[r.id] || [];

      // Enrich driver object with explicit location status
      const enrichedDriver = ride.driver ? {
        ...ride.driver,
        vehicleNumber: r.vehiclePlate || null,
        location: locEval.liveLocation,
        locationStatus: locEval.locationStatus,
        isStale: locEval.isStale,
        isSuspicious: locEval.isSuspicious,
        suspiciousReason: locEval.suspiciousReason,
        lastLocation: locEval.lastLocation,
      } : null;

      return {
        ...ride,
        driver: enrichedDriver,
        // Only return locations if valid, fresh, and not suspicious
        locations: locEval.liveLocation ? [{ ...locEval.liveLocation }] : [],
        lastLocation: locEval.lastLocation,
        isLocationStale: locEval.isStale,
        locationStatus: locEval.locationStatus,
        sosEvents: sosList,
        hasActiveSos: sosList.length > 0,
        distanceCovered: distCovered,
        distanceRemaining: distRemaining,
        latestSpeed: locEval.liveLocation?.speed || 0,
        latestHeading: locEval.liveLocation?.heading || null,
        lastLocationAt: locEval.lastLocation?.timestamp || null,
        etaMinutes: null,
        latestPayment: null,
        payments: [],
        route: {
          distanceKm: r.distance != null ? Number(r.distance) : null,
          durationMinutes: null,
        },
      };
    });

    let finalData = enriched;
    if (req.query.all !== 'true' && !city) {
      const centerLat = req.query.lat != null && !isNaN(parseFloat(req.query.lat)) ? parseFloat(req.query.lat) : DEFAULT_OPERATIONAL_REGION.latitude;
      const centerLng = req.query.lng != null && !isNaN(parseFloat(req.query.lng)) ? parseFloat(req.query.lng) : DEFAULT_OPERATIONAL_REGION.longitude;
      const maxRadius = req.query.radiusKm != null && !isNaN(parseFloat(req.query.radiusKm)) ? parseFloat(req.query.radiusKm) : DEFAULT_OPERATIONAL_REGION.radiusKm;

      finalData = enriched.filter((ride) => {
        // 1. Check driver's latest live GPS coordinate ONLY if fresh and valid live position
        if (ride.driver?.location?.lat != null && ride.driver?.location?.lng != null) {
          const dist = haversineDistance(centerLat, centerLng, Number(ride.driver.location.lat), Number(ride.driver.location.lng));
          if (dist <= maxRadius) return true;
        }
        // 2. Check ride pickup origin coordinates
        if (ride.originLat != null && ride.originLng != null) {
          const dist = haversineDistance(centerLat, centerLng, Number(ride.originLat), Number(ride.originLng));
          if (dist <= maxRadius) return true;
        }
        // 3. Check ride drop destination coordinates
        if (ride.destLat != null && ride.destLng != null) {
          const dist = haversineDistance(centerLat, centerLng, Number(ride.destLat), Number(ride.destLng));
          if (dist <= maxRadius) return true;
        }
        return false;
      });
    }

    res.json({ success: true, data: finalData });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/requests/stats ────────────────────────────────
exports.getRequestsStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM rides WHERE status IN ('requested','accepted','in_progress')) AS "pendingCount",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE) AS "onlineDrivers",
        (SELECT COALESCE(SUM(estimated_fare), 0)::float8 FROM rides WHERE status IN ('requested','accepted','in_progress')) AS "estimatedRevenue",
        (SELECT count(*)::int FROM rides WHERE status IN ('requested','accepted') AND created_at >= date_trunc('day', NOW())) AS "acceptedToday"
    `);
    stats.avgAcceptanceTime = null;
    let peakDemand = 'Low';
    if (stats.pendingCount > 0 && stats.onlineDrivers > 0) {
      const ratio = stats.pendingCount / stats.onlineDrivers;
      if (ratio > 3) peakDemand = 'Very High';
      else if (ratio > 2) peakDemand = 'High';
      else if (ratio > 1) peakDemand = 'Medium';
      else peakDemand = 'Low';
    } else if (stats.pendingCount > 0 && stats.onlineDrivers === 0) {
      peakDemand = 'Very High';
    }
    stats.peakDemand = peakDemand;
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/requests ──────────────────────────────────────
exports.getRequests = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { tab, search, dateFrom, dateTo, city, customerId, driverId, minFare, maxFare, rideNumber, sortBy = 'requestedAt', sortOrder = 'desc' } = req.query;

    const where = [];
    const params = [];

    if (tab === 'cancelled') {
      where.push(`r.status IN ('cancelled', 'expired')`);
    } else if (tab === 'scheduled') {
      where.push(`r.status = 'scheduled'`);
    } else if (tab === 'operational') {
      params.push(...OPERATIONAL_ACTIVE_STATUSES);
      where.push(`r.status IN (${OPERATIONAL_ACTIVE_STATUSES.map((_, i) => `$${i + 1}`).join(', ')})`);
    } else {
      // By default, Ride Requests focuses on pre-dispatch requests ('requested', 'searching')
      const reqStatuses = req.query.allActive === 'true' ? ACTIVE_STATUSES : REQUEST_STATUSES;
      params.push(...reqStatuses);
      where.push(`r.status IN (${reqStatuses.map((_, i) => `$${i + 1}`).join(', ')})`);
    }

    const searchCond = buildSearchConditions(search, null, params);
    if (searchCond) where.push(searchCond);
    if (dateFrom) { params.push(dateFrom); where.push(`r.created_at >= $${params.length}::timestamp`); }
    if (dateTo) { params.push(`${dateTo}T23:59:59.000Z`); where.push(`r.created_at <= $${params.length}::timestamp`); }
    if (city) { params.push(`%${city}%`); where.push(`(r.pickup_address ILIKE $${params.length} OR r.drop_address ILIKE $${params.length})`); }
    if (customerId) { params.push(customerId); where.push(`c.id::text = $${params.length}`); }
    if (driverId) { params.push(driverId); where.push(`r.driver_id::text = $${params.length}`); }
    if (minFare) { params.push(parseFloat(minFare)); where.push(`r.estimated_fare >= $${params.length}`); }
    if (maxFare) { params.push(parseFloat(maxFare)); where.push(`r.estimated_fare <= $${params.length}`); }
    if (rideNumber) { params.push(`%${rideNumber}%`); where.push(`CONCAT('RK-', LPAD(r.id::text, 4, '0')) ILIKE $${params.length}`); }

    const sortCol =
      sortBy === 'fare' || sortBy === 'fareEstimate' ? 'r.estimated_fare' :
      sortBy === 'distance' ? 'r.distance_km' :
      'r.created_at';
    const dir = String(sortOrder || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const cond = where.length ? where.join(' AND ') : '1=1';

    const [data, countRes] = await Promise.all([
      query(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE ${cond} ORDER BY ${sortCol} ${dir} LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${RIDE_FROM} WHERE ${cond}`, params),
    ]);

    res.json({ success: true, data: data.rows.map(buildRideRow), pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/:id ───────────────────────────────────────────
exports.getById = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const row = await q1(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE r.id = $1`, [id]);
    if (!row) throw new AppError('Ride not found.', 404);

    const ride = buildRideRow(row);
    const [payments, rideEvents, sosEvents, driverRating] = await Promise.all([
      query(`SELECT id, transaction_id AS "transactionId", type, amount, fee, net_amount AS "netAmount", method, status, description, created_at AS "createdAt" FROM payments WHERE ride_id = $1 ORDER BY created_at DESC`, [String(id)]),
      query(`SELECT from_status AS "fromStatus", to_status AS "toStatus", triggered_by AS "triggeredBy", metadata, created_at AS "createdAt" FROM ride_events WHERE ride_id = $1 ORDER BY created_at ASC`, [String(id)]),
      query(`SELECT id, status, lat, lng, created_at AS "createdAt" FROM sos_events WHERE ride_id = $1 ORDER BY created_at DESC`, [id]),
      q1(`SELECT id, rating, feedback, created_at AS "createdAt" FROM driver_ratings WHERE ride_id = $1 LIMIT 1`, [String(id)]),
    ]);

    const rawLoc = row.driverId ? await q1(`SELECT latitude AS "lat", longitude AS "lng", updated_at AS "recordedAt" FROM driver_locations WHERE driver_id = $1`, [row.driverId]) : null;
    const locEval = evaluateDriverLocation(rawLoc, row.originLat, row.originLng, row.dropLat, row.dropLng);

    const driverLocation = locEval.liveLocation;
    ride.payments = payments.rows;
    ride.rideEvents = rideEvents.rows;
    ride.sosEvents = sosEvents.rows;
    ride.driverRating = driverRating || null;
    ride.locations = locEval.liveLocation ? [{ ...locEval.liveLocation }] : [];
    ride.lastLocation = locEval.lastLocation;
    ride.locationStatus = locEval.locationStatus;
    ride.isLocationStale = locEval.isStale;
    if (ride.driver) {
      ride.driver = {
        ...ride.driver,
        vehicleNumber: row.vehiclePlate || null,
        location: locEval.liveLocation,
        locationStatus: locEval.locationStatus,
        isStale: locEval.isStale,
        isSuspicious: locEval.isSuspicious,
        suspiciousReason: locEval.suspiciousReason,
        lastLocation: locEval.lastLocation,
      };
    }

    await logActivity(req.admin.id, 'view', 'rides', String(id), req);
    res.json({ success: true, data: { ...ride, driverLocation } });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/:id/live ──────────────────────────────────────
exports.getLiveById = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const row = await q1(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE r.id = $1`, [id]);
    if (!row) throw new AppError('Ride not found.', 404);

    const tracking = await getRideTracking(String(id));
    const rawLoc = row.driverId ? await q1(`SELECT latitude AS "lat", longitude AS "lng", updated_at AS "recordedAt" FROM driver_locations WHERE driver_id = $1`, [row.driverId]) : null;
    const pickupLat = row.originLat ?? row.pickupLat;
    const pickupLng = row.originLng ?? row.pickupLng;
    const pickupAddress = row.originAddress ?? row.pickupAddress;
    const destLat = row.destLat ?? row.dropLat;
    const destLng = row.destLng ?? row.dropLng;
    const destAddress = row.destAddress ?? row.dropAddress;

    const locEval = evaluateDriverLocation(rawLoc, pickupLat, pickupLng, destLat, destLng);

    // Compute route between pickup and destination using mapsService
    let routeInfo = null;
    if (pickupLat && pickupLng && destLat && destLng) {
      try {
        const mapsService = require('../services/mapsService');
        const routeRes = await mapsService.getRoute(
          { lat: Number(pickupLat), lng: Number(pickupLng) },
          { lat: Number(destLat), lng: Number(destLng) }
        );
        if (routeRes?.status === 'OK') {
          routeInfo = {
            distanceKm: routeRes.distanceKm,
            durationMinutes: routeRes.durationMinutes,
            durationText: routeRes.durationText,
            polyline: routeRes.polyline,
            source: routeRes.source,
          };
        }
      } catch (rErr) {
        console.warn('Could not compute route in getLiveById:', rErr.message);
      }
    }

    if (!routeInfo && row.distance != null) {
      routeInfo = {
        distanceKm: Number(row.distance),
        durationMinutes: null,
        durationText: 'Duration unavailable',
        source: 'database',
      };
    }

    res.json({
      success: true,
      data: {
        ride: {
          id: row.id,
          rideNumber: row.rideNumber,
          status: row.status,
          fare: row.fareFinal || row.fareEstimate,
          paymentMethod: row.paymentMethod,
        },
        rideId: row.rideNumber,
        status: row.status,
        customer: { id: row.customerId, name: row.customerName, phone: row.customerPhone },
        driver: row.driverId ? {
          id: row.driverId,
          name: row.driverName,
          phone: row.driverPhone,
          avgRating: row.driverAvgRating,
          vehicleNumber: row.vehiclePlate,
          vehicle: { make: null, model: row.vehicleModel, plateNumber: row.vehiclePlate },
          location: locEval.liveLocation,
          locationStatus: locEval.locationStatus,
          isStale: locEval.isStale,
          isSuspicious: locEval.isSuspicious,
          suspiciousReason: locEval.suspiciousReason,
          lastLocation: locEval.lastLocation,
        } : null,
        pickup: {
          lat: pickupLat,
          lng: pickupLng,
          latitude: pickupLat,
          longitude: pickupLng,
          address: pickupAddress,
        },
        destination: {
          lat: destLat,
          lng: destLng,
          latitude: destLat,
          longitude: destLng,
          address: destAddress,
        },
        drop: {
          lat: destLat,
          lng: destLng,
          latitude: destLat,
          longitude: destLng,
          address: destAddress,
        },
        fare: row.fareFinal || row.fareEstimate,
        paymentMethod: row.paymentMethod,
        distance: routeInfo?.distanceKm ?? row.distance,
        duration: routeInfo?.durationMinutes ? routeInfo.durationMinutes * 60 : null,
        route: routeInfo,
        startedAt: row.requestedAt,
        completedAt: row.completedAt,
        driverLocation: locEval.liveLocation,
        tracking,
        lastLocationUpdate: locEval.lastLocation,
        driverEta: locEval.isValid ? null : { status: 'unavailable', reason: 'Driver location is stale or unavailable' },
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /rides ──────────────────────────────────────────────
exports.create = async (req, res, next) => {
  try {
    const { customerId, driverId, originAddress, destAddress, originLat, originLng, destLat, destLng, fareEstimate, paymentMethod, vehicleType } = req.body;

    const customer = await q1(`SELECT id, phone, full_name AS "name", gender FROM users WHERE id = $1`, [customerId]);
    if (!customer) throw new AppError('Customer not found.', 404);

    let driver = null;
    if (driverId) {
      driver = await q1(`SELECT id, full_name AS "name", gender FROM drivers WHERE id = $1`, [driverId]);
      if (!driver) throw new AppError('Driver not found.', 404);
      const driverGender = (driver.gender || '').toLowerCase();
      const customerGender = (customer.gender || '').toLowerCase();
      if (driverGender === 'female' && customerGender !== 'female') {
        throw new AppError(`Female driver "${driver.name}" cannot be assigned to a ${customerGender} customer. Female drivers are exclusively for female customers.`, 400);
      }
    }

    let finalFareEstimate = fareEstimate !== undefined ? parseFloat(fareEstimate) : 0;

    const ride = await q1(`
      INSERT INTO rides (customer_phone, driver_id, pickup_address, drop_address, pickup_lat, pickup_lng, drop_lat, drop_lng, estimated_fare, payment_method, vehicle_type, status, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
      RETURNING id, CONCAT('RK-', LPAD(id::text, 4, '0')) AS "rideNumber", status
    `, [customer.phone, driverId || null, originAddress, destAddress, originLat || null, originLng || null, destLat || null, destLng || null, finalFareEstimate, paymentMethod || 'cash', vehicleType || null, driverId ? 'accepted' : 'requested']);

    await recordRideEvent(ride.id, null, ride.status, req);
    broadcastRideUpdate(ride.id, { event: 'ride_created', status: ride.status });

    createNotificationForAllAdmins({
      type: 'new_ride',
      title: 'New Ride Created',
      message: `Ride ${ride.rideNumber} created for ₹${finalFareEstimate || 0}`,
      rideId: String(ride.id),
      metadata: { targetId: String(ride.id) },
    });

    res.status(201).json({ success: true, message: 'Ride created', data: ride });
  } catch (error) {
    next(error);
  }
};

// ─── POST /rides/:id/assign-driver ────────────────────────────
exports.assignDriver = async (req, res, next) => {
  try {
    const { driverId } = req.body;
    const ride = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    validateTransition(ride.status, 'accepted');

    const [driver, customer] = await Promise.all([
      pg.q1(`SELECT id, full_name AS "name", gender FROM drivers WHERE id = $1`, [driverId]),
      pg.q1(`SELECT id, phone, gender, full_name AS "name" FROM users WHERE phone = $1`, [ride.customerPhone]),
    ]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const driverGender = (driver.gender || '').toLowerCase();
    const customerGender = (customer?.gender || '').toLowerCase();
    if (driverGender === 'female' && customerGender !== 'female') {
      throw new AppError(`Female driver "${driver.name}" cannot be assigned to a ${customerGender} customer. Female drivers are exclusively for female customers.`, 400);
    }

    const previousStatus = ride.status;

    // Delegate lifecycle mutation to Go core backend
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    await goBackendClient.assignRide(
      req.params.id,
      { driverId: parseInt(driverId, 10) },
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    const updated = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);

    await recordRideEvent(ride.id, previousStatus, 'accepted', req, { driverId });

    broadcastRideUpdate(ride.id, { event: 'driver_assigned', driverId, status: 'accepted' });

    if (ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'Driver Assigned', `Your ride ${ride.rideNumber} has been assigned to ${driver.name}.`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber, driverName: driver.name,
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Driver assigned', data: updated });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

// ─── POST /rides/:id/start ────────────────────────────────────
exports.startRide = async (req, res, next) => {
  try {
    const ride = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    validateTransition(ride.status, 'in_progress');

    const previousStatus = ride.status;

    // Delegate lifecycle mutation to Go core backend
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    await goBackendClient.startRide(
      req.params.id,
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    const updated = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);

    await recordRideEvent(ride.id, previousStatus, 'in_progress', req);

    if (ride.driverId) {
      await setRideTracking(String(ride.id), {
        driverId: ride.driverId,
        customerId: ride.customerPhone,
        origin: { lat: ride.pickupLat, lng: ride.pickupLng, address: ride.pickupAddress },
        destination: { lat: ride.dropLat, lng: ride.dropLng, address: ride.dropAddress },
        status: 'in_progress',
        startedAt: Date.now(),
      });
    }

    await pg.query(`UPDATE rides SET started_at = NOW(), updated_at = NOW() WHERE id = $1`, [ride.id]);
    broadcastRideUpdate(ride.id, { event: 'ride_started', status: 'in_progress' });
    try {
      const { broadcastRideStatusChanged } = require('../config/socket');
      broadcastRideStatusChanged(ride.id, 'in_progress', { startedAt: new Date().toISOString() });
    } catch {}

    if (ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'Ride Started', `Your ride ${ride.rideNumber} to ${ride.dropAddress} has started.`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber,
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Ride started', data: updated });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

// ─── POST /rides/:id/complete ─────────────────────────────────
exports.completeRide = async (req, res, next) => {
  try {
    const ride = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    validateTransition(ride.status, 'completed');

    const previousStatus = ride.status;
    const fareFinal = req.body.fareFinal !== undefined ? parseFloat(req.body.fareFinal) : undefined;

    // Delegate atomic ride completion and wallet crediting to Go core backend
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    const goRes = await goBackendClient.completeRide(
      req.params.id,
      { fareFinal },
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    const fare = goRes?.data?.fareFinal ?? (fareFinal !== undefined ? fareFinal : parseFloat(ride.estimatedFare || 0));
    const driverEarnings = goRes?.data?.driverEarnings ?? (Math.round(fare * 0.8 * 100) / 100);
    const platformFee = goRes?.data?.platformFee ?? (Math.round(fare * 0.2 * 100) / 100);

    // Preserve Prisma payment ledger side effect
    if (ride.driverId) {
      await prisma.payment.create({
        data: {
          transactionId: `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
          rideId: String(ride.id),
          customerId: null,
          driverId: String(ride.driverId),
          type: 'ride_payment',
          amount: fare,
          fee: platformFee,
          netAmount: driverEarnings,
          method: ride.paymentMethod || 'cash',
          status: 'completed',
        },
      });
    }

    await recordRideEvent(ride.id, previousStatus, 'completed', req, { fareFinal: fare, platformFee });

    if (ride.driverId) await removeRideTracking(String(ride.id));

    await pg.query(`UPDATE rides SET completed_at = NOW(), updated_at = NOW() WHERE id = $1`, [ride.id]);
    broadcastRideUpdate(ride.id, { event: 'ride_completed', status: 'completed', fareFinal: fare });
    try {
      const { broadcastRideStatusChanged } = require('../config/socket');
      broadcastRideStatusChanged(ride.id, 'completed', { fareFinal: fare });
    } catch {}
    broadcastPaymentCompleted(ride.id, { rideNumber: ride.rideNumber, amount: fare, method: ride.paymentMethod, status: 'completed' });

    if (ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'Ride Completed', `Your ride ${ride.rideNumber} is complete. Total: ₹${fare.toFixed(2)}`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber, fare: String(fare),
      }).catch(() => {});
    }
    if (ride.driverId) {
      sendToDriver(ride.driverId, 'Ride Completed', `Ride ${ride.rideNumber} is complete. Earning: ₹${driverEarnings.toFixed(2)}`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber, earning: String(driverEarnings),
      }).catch(() => {});
    }

    (async () => {
      try {
        const customerData = await pg.q1(`SELECT full_name AS "name", email FROM users WHERE phone = $1`, [ride.customerPhone]);
        if (customerData?.email) {
          await sendEmail({
            to: customerData.email,
            subject: `Torkk Ride Receipt - ${ride.rideNumber}`,
            html: buildEmailTemplate('ride_receipt', {
              name: customerData.name,
              rideNumber: ride.rideNumber,
              pickup: ride.pickupAddress,
              dropoff: ride.dropAddress,
              amount: fare.toFixed(2),
            }),
          });
        }
      } catch {}
    })();

    res.json({ success: true, message: 'Ride completed', data: { id: ride.id, fareFinal: fare, platformFee } });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

// ─── POST /rides/:id/cancel ───────────────────────────────────
exports.cancelRide = async (req, res, next) => {
  try {
    const { reason, cancelledBy } = req.body;
    const ride = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    validateTransition(ride.status, 'cancelled', { cancelledBy });

    const previousStatus = ride.status;

    // Delegate lifecycle mutation to Go core backend
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    await goBackendClient.cancelRide(
      req.params.id,
      { reason, cancelledBy },
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    const updated = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);

    await recordRideEvent(ride.id, previousStatus, 'cancelled', req, { reason, cancelledBy });

    if (ride.driverId) await removeRideTracking(String(ride.id));

    await pg.query(`UPDATE rides SET cancelled_at = NOW(), updated_at = NOW() WHERE id = $1`, [ride.id]);
    broadcastRideUpdate(ride.id, { event: 'ride_cancelled', status: 'cancelled', cancelledBy });
    try {
      const { broadcastRideStatusChanged } = require('../config/socket');
      broadcastRideStatusChanged(ride.id, 'cancelled', { cancelledBy, reason });
    } catch {}

    if (cancelledBy === 'driver' && ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'Ride Cancelled', `Your ride ${ride.rideNumber} has been cancelled by the driver.${reason ? ' Reason: ' + reason : ''}`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber,
      }).catch(() => {});
    } else if (cancelledBy === 'customer' && ride.driverId) {
      sendToDriver(ride.driverId, 'Ride Cancelled', `Ride ${ride.rideNumber} has been cancelled by the customer.${reason ? ' Reason: ' + reason : ''}`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber,
      }).catch(() => {});
    } else if (cancelledBy === 'admin') {
      if (ride.customerPhone) {
        sendToCustomer(ride.customerPhone, 'Ride Cancelled', `Your ride ${ride.rideNumber} has been cancelled by admin.${reason ? ' Reason: ' + reason : ''}`, {
          rideId: String(ride.id), rideNumber: ride.rideNumber,
        }).catch(() => {});
      }
      if (ride.driverId) {
        sendToDriver(ride.driverId, 'Ride Cancelled', `Ride ${ride.rideNumber} has been cancelled by admin.${reason ? ' Reason: ' + reason : ''}`, {
          rideId: String(ride.id), rideNumber: ride.rideNumber,
        }).catch(() => {});
      }
    }

    createNotificationForAllAdmins({
      type: 'ride_cancelled',
      title: 'Ride Cancelled',
      message: `Ride ${ride.rideNumber} cancelled${reason ? ': ' + reason : ''}`,
      rideId: String(ride.id),
      metadata: { targetId: String(ride.id) },
    });

    res.json({ success: true, message: 'Ride cancelled', data: updated });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

// ─── POST /rides/:id/reassign ─────────────────────────────────
exports.reassignRide = async (req, res, next) => {
  try {
    const { driverId } = req.body;
    const ride = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    const [newDriver, customer] = await Promise.all([
      pg.q1(`SELECT id, full_name AS "name", gender FROM drivers WHERE id = $1`, [driverId]),
      pg.q1(`SELECT gender, full_name AS "name" FROM users WHERE phone = $1`, [ride.customerPhone]),
    ]);
    if (!newDriver) throw new AppError('Driver not found.', 404);

    const driverGender = (newDriver.gender || '').toLowerCase();
    const customerGender = (customer?.gender || '').toLowerCase();
    if (driverGender === 'female' && customerGender !== 'female') {
      throw new AppError(`Female driver "${newDriver.name}" cannot be assigned to a ${customerGender} customer. Female drivers are exclusively for female customers.`, 400);
    }

    validateTransition(ride.status, 'driver_assigned');

    const previousStatus = ride.status;

    // Delegate lifecycle mutation to Go core backend
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    await goBackendClient.reassignRide(
      req.params.id,
      { driverId: parseInt(driverId, 10) },
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    const updated = await pg.q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);

    await recordRideEvent(ride.id, previousStatus, 'accepted', req, { driverId, reassign: true, previousDriverId: ride.driverId });

    broadcastRideUpdate(ride.id, { event: 'ride_reassigned', driverId, status: 'accepted' });

    if (ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'New Driver Assigned', `Your ride ${ride.rideNumber} has been reassigned to ${newDriver.name}.`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber, driverName: newDriver.name,
      }).catch(() => {});
    }
    if (ride.driverId) {
      sendToDriver(ride.driverId, 'Ride Reassigned', `Ride ${ride.rideNumber} has been reassigned to another driver.`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber,
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Ride reassigned', data: updated });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};



// ─── GET /rides/:id/timeline ──────────────────────────────────
exports.getTimeline = async (req, res, next) => {
  try {
    const ride = await q1(`SELECT id, CONCAT('RK-', LPAD(id::text, 4, '0')) AS "rideNumber", status FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    const { rows } = await query(`SELECT from_status AS "fromStatus", to_status AS "toStatus", triggered_by AS "triggeredBy", metadata, created_at AS "createdAt" FROM ride_events WHERE ride_id = $1 ORDER BY created_at ASC`, [String(req.params.id)]);

    const statusIcons = {
      requested: 'schedule', searching: 'search', driver_assigned: 'person', accepted: 'check_circle',
      arrived_pickup: 'location_on', in_progress: 'play_circle', completed: 'check_circle', cancelled: 'cancel',
    };

    const timeline = rows.map((e) => ({
      status: e.toStatus,
      icon: statusIcons[e.toStatus] || 'circle',
      triggeredBy: e.triggeredBy,
      metadata: e.metadata,
      timestamp: e.createdAt,
    }));

    res.json({ success: true, data: { ride, timeline } });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/search ────────────────────────────────────────
exports.search = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res.json({ success: true, data: { rides: [], drivers: [], customers: [] }, meta: { totalResults: 0 } });
    }
    const s = `%${q.trim()}%`;

    const [rides, drivers, customers] = await Promise.all([
      query(`
        SELECT ${RIDE_SELECT} ${RIDE_FROM}
        WHERE r.pickup_address ILIKE $1 OR r.drop_address ILIKE $1 OR r.id::text = $1
        ORDER BY r.created_at DESC LIMIT 20
      `, [s]),
      query(`
        SELECT d.id, d.full_name AS "name", d.phone, d.email, COALESCE(d.rating, 0) AS "avgRating",
          v.plate_number AS "plateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType",
          CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode"
        FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
        WHERE d.full_name ILIKE $1 OR d.phone ILIKE $1 OR d.email ILIKE $1 OR v.plate_number ILIKE $1
        LIMIT 10
      `, [s]),
      query(`
        SELECT u.id, u.full_name AS "name", u.phone, u.email, COALESCE(cw.balance, 0)::float8 AS "walletBalance"
        FROM users u LEFT JOIN customer_wallets cw ON cw.customer_phone = u.phone
        WHERE u.full_name ILIKE $1 OR u.phone ILIKE $1 OR u.email ILIKE $1
        LIMIT 10
      `, [s]),
    ]);

    const ridesFmt = rides.rows.map((r) => {
      const ride = buildRideRow(r);
      ride.customer = { id: r.customerId, name: r.customerName };
      ride.driver = r.driverId ? { id: r.driverId, name: r.driverName } : null;
      return ride;
    });
    const driversFmt = drivers.rows.map((d) => ({ ...d, vehicle: { plateNumber: d.plateNumber, make: null, model: d.vehicleModel, vehicleType: d.vehicleType } }));

    res.json({
      success: true,
      data: { rides: ridesFmt, drivers: driversFmt, customers: customers.rows },
      meta: { totalResults: rides.rows.length + drivers.rows.length + customers.rows.length },
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /rides/:id/driver-arriving ─────────────────────────
exports.driverArriving = async (req, res, next) => {
  try {
    const ride = await q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);
    validateTransition(ride.status, 'driver_arriving');

    const previousStatus = ride.status;
    const updated = await q1(`UPDATE rides SET status = 'in_progress', updated_at = NOW() WHERE id = $1 RETURNING *`, [req.params.id]);
    await recordRideEvent(ride.id, previousStatus, 'driver_arriving', req);
    broadcastRideUpdate(ride.id, { event: 'driver_arriving', status: 'in_progress' });

    if (ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'Driver Arriving', `Your driver is on the way to pick you up.`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber,
      }).catch(() => {});
    }
    res.json({ success: true, message: 'Driver is arriving', data: updated });
  } catch (error) {
    next(error);
  }
};

// ─── POST /rides/:id/arrived-pickup ──────────────────────────
exports.arrivedPickup = async (req, res, next) => {
  try {
    const ride = await q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);
    validateTransition(ride.status, 'arrived_pickup');

    const previousStatus = ride.status;
    const updated = await q1(`UPDATE rides SET status = 'in_progress', updated_at = NOW() WHERE id = $1 RETURNING *`, [req.params.id]);
    await recordRideEvent(ride.id, previousStatus, 'arrived_pickup', req);
    broadcastRideUpdate(ride.id, { event: 'arrived_pickup', status: 'in_progress' });

    if (ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'Driver Arrived', `Your driver has arrived at the pickup location.`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber,
      }).catch(() => {});
    }
    res.json({ success: true, message: 'Driver arrived at pickup', data: updated });
  } catch (error) {
    next(error);
  }
};

// ─── POST /rides/:id/generate-otp ────────────────────────────
exports.generateOtp = async (req, res, next) => {
  try {
    const ride = await q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    const otp = String(crypto.randomInt(100000, 999999));
    await q1(`UPDATE rides SET pickup_otp = $1, updated_at = NOW() WHERE id = $2`, [otp, req.params.id]);

    if (ride.driverId) {
      sendToDriver(ride.driverId, 'Ride OTP', `OTP for ride ${ride.rideNumber}: ${otp}`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber, otp,
      }).catch(() => {});
    }
    res.json({ success: true, message: 'OTP generated', data: { rideId: ride.id, otpSent: true } });
  } catch (error) {
    next(error);
  }
};

// ─── POST /rides/:id/verify-otp ──────────────────────────────
exports.verifyOtp = async (req, res, next) => {
  try {
    const { otp } = req.body;
    const ride = await q1(`SELECT * FROM rides WHERE id = $1`, [req.params.id]);
    if (!ride) throw new AppError('Ride not found.', 404);

    if (ride.pickupOtp && ride.pickupOtp !== otp) {
      throw new AppError('Invalid OTP.', 400);
    }

    validateTransition(ride.status, 'in_progress');

    const previousStatus = ride.status;
    const updated = await q1(`UPDATE rides SET status = 'in_progress', pickup_otp = NULL, is_picked_up = 1, updated_at = NOW() WHERE id = $1 RETURNING *`, [req.params.id]);
    await recordRideEvent(ride.id, previousStatus, 'in_progress', req, { verifiedOtp: true });

    if (ride.driverId) {
      await setRideTracking(String(ride.id), {
        driverId: ride.driverId,
        customerId: ride.customerPhone,
        origin: { lat: ride.pickupLat, lng: ride.pickupLng, address: ride.pickupAddress },
        destination: { lat: ride.dropLat, lng: ride.dropLng, address: ride.dropAddress },
        status: 'in_progress',
        startedAt: Date.now(),
      });
    }

    broadcastRideUpdate(ride.id, { event: 'ride_started', status: 'in_progress' });

    if (ride.customerPhone) {
      sendToCustomer(ride.customerPhone, 'Ride Started', `Your ride ${ride.rideNumber} has started.`, {
        rideId: String(ride.id), rideNumber: ride.rideNumber,
      }).catch(() => {});
    }
    res.json({ success: true, message: 'OTP verified, ride started', data: updated });
  } catch (error) {
    next(error);
  }
};

// ─── GET /rides/offline-drivers ──────────────────────────────
exports.getOfflineDrivers = async (req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT d.id, d.full_name AS "name", d.phone, d.email, COALESCE(d.rating, 0) AS "avgRating",
        CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode",
        (SELECT count(*)::int FROM rides rd WHERE rd.driver_id = d.id AND rd.status = 'completed') AS "totalRides",
        COALESCE(dw.total_earnings, 0) AS "totalEarnings",
        v.plate_number AS "plateNumber", v.model AS "model", v.vehicle_type AS "vehicleType"
      FROM drivers d
      LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE COALESCE(d.is_online, FALSE) = FALSE
      ORDER BY d.full_name ASC
    `);
    const drivers = rows.map((d) => ({ ...d, city: null, vehicle: { make: null, model: d.model, plateNumber: d.plateNumber, color: null, vehicleType: d.vehicleType } }));
    res.json({ success: true, data: drivers });
  } catch (error) {
    next(error);
  }
};
