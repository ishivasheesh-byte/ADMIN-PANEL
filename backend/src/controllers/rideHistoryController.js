const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { escapeCsvField } = require('../utils/csv');

const ARCHIVED_STATUSES = ['completed', 'cancelled', 'expired'];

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
  r.estimated_fare::float8 AS "fareFinal",
  r.estimated_fare::float8 AS "fareEstimate",
  COALESCE(r.driver_earnings, 0)::float8 AS "driverEarnings",
  r.payment_method AS "paymentMethod",
  COALESCE(dr.rating, 0)::float8 AS "rating",
  r.pickup_otp AS "otp",
  r.transaction_id AS "transactionId",
  r.upi_id AS "upiId",
  dr.feedback AS "rideFeedback",
  r.created_at AS "createdAt",
  r.created_at AS "requestedAt",
  r.updated_at AS "completedAt",
  r.updated_at AS "updatedAt",
  (SELECT e.metadata FROM ride_events e WHERE e.ride_id = r.id::text AND e.to_status = 'cancelled' ORDER BY e.created_at DESC LIMIT 1) AS "cancelEventMeta",
  c.id AS "customerId", c.full_name AS "customerName", c.phone AS "customerPhone", c.email AS "customerEmail", c.gender AS "customerGender",
  d.id AS "driverId", d.full_name AS "driverName", d.phone AS "driverPhone", d.email AS "driverEmail",
  COALESCE(d.rating, 0) AS "driverAvgRating",
  v.plate_number AS "plateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleVehicleType"
`;

const RIDE_FROM = `
  FROM rides r
  LEFT JOIN users c ON c.phone = r.customer_phone
  LEFT JOIN drivers d ON d.id = r.driver_id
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
  ride.customer = { id: row.customerId, name: row.customerName, phone: row.customerPhone, email: row.customerEmail, gender: row.customerGender, avgRating: 0, totalRides: 0, status: 'active', createdAt: row.createdAt };
  ride.driver = row.driverId ? {
    id: row.driverId, name: row.driverName, phone: row.driverPhone, email: row.driverEmail,
    avgRating: row.driverAvgRating, city: null, totalRides: 0, totalEarnings: 0,
    vehicle: { make: null, model: row.vehicleModel || null, plateNumber: row.plateNumber || null, color: null, vehicleType: row.vehicleVehicleType || row.vehicleType || null },
  } : null;
  return ride;
}

function buildWhere(req) {
  const { search, status, city, dateFrom, dateTo, customerRating } = req.query;
  const where = [`r.status IN ('${ARCHIVED_STATUSES.join("', '")}')`];
  const params = [];
  if (status && ARCHIVED_STATUSES.includes(status)) { params.push(status); where.push(`r.status = $${params.length}`); }
  if (search) {
    params.push(`%${search}%`);
    const i = params.length;
    where.push(`(r.pickup_address ILIKE $${i} OR r.drop_address ILIKE $${i} OR c.full_name ILIKE $${i} OR c.phone ILIKE $${i} OR d.full_name ILIKE $${i} OR r.id::text = $${i} OR CONCAT('RK-', LPAD(r.id::text, 4, '0')) ILIKE $${i})`);
  }
  if (city) { params.push(`%${city}%`); where.push(`(r.pickup_address ILIKE $${params.length} OR r.drop_address ILIKE $${params.length})`); }
  if (customerRating) {
    const range = customerRating === '5' ? [5, 6] : customerRating === '4+' ? [4, 6] : customerRating === '3+' ? [3, 6] : customerRating === 'below3' ? [0, 3] : null;
    if (range) {
      params.push(range[0], range[1]);
      where.push(`dr.rating >= $${params.length - 1} AND dr.rating < $${params.length}`);
    }
  }
  if (dateFrom) { params.push(dateFrom); where.push(`r.created_at >= $${params.length}::timestamp`); }
  if (dateTo) { params.push(`${dateTo}T23:59:59.000Z`); where.push(`r.created_at <= $${params.length}::timestamp`); }
  return { cond: where.join(' AND '), params };
}

// ─── GET /ride-history/stats ──────────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM rides WHERE status = 'completed') AS "totalCompleted",
        (SELECT COALESCE(SUM(estimated_fare), 0)::float8 FROM rides WHERE status = 'completed') AS "totalRevenue",
        (SELECT COALESCE(AVG(distance_km), 0)::float8 FROM rides WHERE status = 'completed' AND distance_km IS NOT NULL) AS "avgDistance"
    `);
    const avgFare = stats.totalCompleted > 0 ? stats.totalRevenue / stats.totalCompleted : 0;
    res.json({
      success: true,
      data: {
        totalCompleted: stats.totalCompleted,
        totalRevenue: Math.round(stats.totalRevenue * 100) / 100,
        avgFare: Math.round(avgFare * 100) / 100,
        avgDistance: Math.round(stats.avgDistance * 10) / 10,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /ride-history ────────────────────────────────────────
exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { sortBy = 'completedAt', sortOrder = 'desc' } = req.query;
    const { cond, params } = buildWhere(req);

    const sortCol = sortBy === 'date' ? 'r.created_at' : sortBy === 'fare' ? 'r.estimated_fare' : sortBy === 'distance' ? 'r.distance_km' : sortBy === 'rating' ? 'dr.rating' : 'r.created_at';
    const dir = String(sortOrder).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const [data, countRes] = await Promise.all([
      query(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE ${cond} ORDER BY ${sortCol} ${dir} LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${RIDE_FROM} WHERE ${cond}`, params),
    ]);

    const rows = data.rows.map((r) => {
      const ride = buildRideRow(r);
      ride.payments = [{ amount: r.fareFinal, method: r.paymentMethod, status: 'completed', transactionId: r.transactionId || null }];
      return ride;
    });

    res.json({ success: true, data: rows, pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /ride-history/:id ────────────────────────────────────
exports.getById = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const row = await q1(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE r.id = $1`, [id]);
    if (!row) throw new AppError('Ride not found.', 404);

    const ride = buildRideRow(row);
    const [payments, rideEvents, driverRating] = await Promise.all([
      query(`SELECT id, transaction_id AS "transactionId", type, amount, fee, net_amount AS "netAmount", method, status, description, created_at AS "createdAt" FROM payments WHERE ride_id = $1 ORDER BY created_at DESC`, [String(id)]),
      query(`SELECT from_status AS "fromStatus", to_status AS "toStatus", triggered_by AS "triggeredBy", metadata, created_at AS "createdAt" FROM ride_events WHERE ride_id = $1 ORDER BY created_at ASC`, [String(id)]),
      q1(`SELECT id, rating, feedback, created_at AS "createdAt" FROM driver_ratings WHERE ride_id = $1 LIMIT 1`, [String(id)]),
    ]);

    ride.payments = payments.rows.length ? payments.rows : [{ amount: row.fareFinal, method: row.paymentMethod, status: 'completed', transactionId: row.transactionId || null }];
    ride.rideEvents = rideEvents.rows;
    ride.driverRating = driverRating || null;

    res.json({ success: true, data: ride });
  } catch (error) {
    next(error);
  }
};

// ─── GET /ride-history/export ─────────────────────────────────
exports.exportCsv = async (req, res, next) => {
  try {
    const { cond, params } = buildWhere(req);
    const { rows } = await query(`SELECT ${RIDE_SELECT} ${RIDE_FROM} WHERE ${cond} ORDER BY r.created_at DESC`, params);

    const esc = escapeCsvField;
    const header = 'Ride ID,Customer,Driver,Pickup,Destination,Distance,Duration,Fare,Payment Method,Payment Status,Rating,Ride Status,Completed Time\n';
    const body = rows.map((r) => {
      const completed = r.completedAt ? new Date(r.completedAt).toLocaleString('en-IN') : '';
      return [
        esc(r.rideNumber), esc(r.customerName), esc(r.driverName),
        esc(r.originAddress), esc(r.dropAddress),
        esc(r.distance ? `${r.distance} km` : ''), '',
        esc(r.fareFinal || 0), esc(r.paymentMethod), esc('completed'),
        '', esc(r.status), esc(completed),
      ].join(',');
    }).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="ride-history.csv"');
    res.send(header + body);
  } catch (error) {
    next(error);
  }
};

// ─── POST /ride-history/manual-entry ──────────────────────────
exports.manualEntry = async (req, res, next) => {
  try {
    const {
      customerId, driverId, originAddress, destAddress,
      originLat, originLng, destLat, destLng,
      distance, fareFinal, paymentMethod, status, notes,
    } = req.body;

    if (!customerId) throw new AppError('Customer ID is required.', 400);
    if (!originAddress) throw new AppError('Pickup address is required.', 400);
    if (!destAddress) throw new AppError('Destination address is required.', 400);

    const customer = await q1(`SELECT phone FROM users WHERE id = $1`, [customerId]);
    if (!customer) throw new AppError('Customer not found.', 404);

    const fare = parseFloat(fareFinal || 0);
    const ride = await q1(`
      INSERT INTO rides (customer_phone, driver_id, pickup_address, drop_address, pickup_lat, pickup_lng, drop_lat, drop_lng, distance_km, estimated_fare, driver_earnings, payment_method, status, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW())
      RETURNING id, CONCAT('RK-', LPAD(id::text, 4, '0')) AS "rideNumber", status
    `, [customer.phone, driverId || null, originAddress, destAddress, originLat || null, originLng || null, destLat || null, destLng || null, distance ? parseFloat(distance) : null, fare, Math.round(fare * 0.8 * 100) / 100, paymentMethod || 'cash', status || 'completed']);

    await prisma.rideEvent.create({
      data: { rideId: String(ride.id), fromStatus: null, toStatus: ride.status, triggeredBy: 'admin', triggeredById: req.admin?.id || null, metadata: notes ? { note: notes } : null },
    });

    res.status(201).json({ success: true, message: 'Manual ride entry created', data: ride });
  } catch (error) {
    next(error);
  }
};
