const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');

const RATING_SELECT = `
  r.id,
  r.driver_id AS "driverId",
  r.customer_id AS "customerId",
  r.ride_id AS "rideId",
  r.rating,
  r.feedback,
  r.created_at AS "createdAt",
  d.full_name AS "driverName",
  c.full_name AS "customerName",
  CONCAT('RK-', LPAD(rd.id::text, 4, '0')) AS "rideNumber"
`;

function buildRatingRows(rows) {
  return rows.map((row) => {
    const rating = {
      id: row.id,
      driverId: row.driverId,
      customerId: row.customerId,
      rideId: row.rideId,
      rating: row.rating,
      feedback: row.feedback,
      createdAt: row.createdAt,
      driver: row.driverId ? { id: row.driverId, name: row.driverName } : null,
      customer: row.customerId ? { id: row.customerId, name: row.customerName } : null,
      ride: row.rideId ? { id: row.rideId, rideNumber: row.rideNumber } : null,
    };
    return rating;
  });
}

exports.getRatings = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { driverId } = req.query;

    const where = ['1=1'];
    const params = [];
    if (driverId) { params.push(String(driverId)); where.push(`r.driver_id = $${params.length}`); }

    const base = `
      FROM driver_ratings r
      LEFT JOIN drivers d ON d.id::text = r.driver_id
      LEFT JOIN users c ON c.id::text = r.customer_id
      LEFT JOIN rides rd ON rd.id::text = r.ride_id
      WHERE ${where.join(' AND ')}
    `;

    const [data, countRes] = await Promise.all([
      query(`SELECT ${RATING_SELECT} ${base} ORDER BY r.created_at DESC LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${base}`, params),
    ]);

    res.json({ success: true, data: buildRatingRows(data.rows), pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getByDriver = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { driverId } = req.params;

    const [data, countRes, stats] = await Promise.all([
      query(`SELECT ${RATING_SELECT}
        FROM driver_ratings r
        LEFT JOIN drivers d ON d.id::text = r.driver_id
        LEFT JOIN users c ON c.id::text = r.customer_id
        LEFT JOIN rides rd ON rd.id::text = r.ride_id
        WHERE r.driver_id = $1
        ORDER BY r.created_at DESC LIMIT ${limit} OFFSET ${skip}`, [String(driverId)]),
      query(`SELECT count(*)::int AS total FROM driver_ratings WHERE driver_id = $1`, [String(driverId)]),
      q1(`SELECT COALESCE(AVG(rating), 0)::float8 AS average, count(*)::int AS "total" FROM driver_ratings WHERE driver_id = $1`, [String(driverId)]),
    ]);

    res.json({
      success: true,
      data: {
        ratings: buildRatingRows(data.rows),
        stats: { average: stats.average, total: stats.total },
      },
      pagination: formatPaginationResponse(countRes.rows[0].total, page, limit),
    });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { driverId, customerId, rideId, rating, feedback } = req.body;

    const driver = await q1(`SELECT id FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const existing = rideId ? await q1(`SELECT id FROM driver_ratings WHERE ride_id = $1`, [String(rideId)]) : null;
    if (existing) throw new AppError('This ride has already been rated.', 400);

    const ratingRecord = await prisma.driverRating.create({
      data: {
        driverId: String(driverId),
        customerId: customerId ? String(customerId) : null,
        rideId: rideId ? String(rideId) : null,
        rating,
        feedback,
      },
    });

    const avg = await q1(`SELECT COALESCE(AVG(rating), 0)::float8 AS average FROM driver_ratings WHERE driver_id = $1`, [String(driverId)]);
    await query(`UPDATE drivers SET rating = $1 WHERE id = $2`, [Math.round(avg.average * 10) / 10, driverId]);

    res.status(201).json({ success: true, message: 'Rating submitted', data: ratingRecord });
  } catch (error) {
    next(error);
  }
};
