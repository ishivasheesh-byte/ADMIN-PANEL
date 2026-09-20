const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { broadcastToAdmins } = require('../config/socket');
const { logActivity } = require('../middleware/auth');
const { enqueueSosProcessing, enqueueNotification } = require('../services/queueService');

const SOS_SELECT = `
  s.id,
  s.ride_id AS "rideId",
  s.customer_phone AS "customerPhone",
  s.lat,
  s.lng,
  s.status,
  s.created_at AS "createdAt",
  CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
  r.status AS "rideStatus",
  r.pickup_address AS "address",
  r.pickup_lat AS "originLat",
  r.pickup_lng AS "originLng",
  c.id AS "customerUserId",
  c.full_name AS "customerName",
  c.phone AS "customerPhoneNo",
  d.id AS "driverId",
  d.full_name AS "driverName",
  d.phone AS "driverPhoneNo"
`;

const SOS_FROM = `
  FROM sos_events s
  LEFT JOIN rides r ON r.id = s.ride_id
  LEFT JOIN users c ON c.phone = s.customer_phone
  LEFT JOIN drivers d ON d.id = r.driver_id
`;

function buildSosRow(row) {
  if (!row) return row;
  return {
    ...row,
    ride: {
      id: row.rideId,
      rideNumber: row.rideNumber,
      status: row.rideStatus,
      customer: { id: row.customerUserId, name: row.customerName, phone: row.customerPhoneNo },
      driver: row.driverId ? { id: row.driverId, name: row.driverName, phone: row.driverPhoneNo } : null,
    },
    acknowledgedBy: null,
    resolvedBy: null,
  };
}

// ─── POST /rides/:id/sos ──────────────────────────────────────
exports.triggerSos = async (req, res, next) => {
  try {
    const { id: rideId } = req.params;
    const { reason, lat, lng, address } = req.body;

    const ride = await q1(`
      SELECT r.*, c.full_name AS "customerName", c.phone AS "customerPhone",
        d.full_name AS "driverName", d.phone AS "driverPhoneNo"
      FROM rides r
      LEFT JOIN users c ON c.phone = r.customer_phone
      LEFT JOIN drivers d ON d.id = r.driver_id
      WHERE r.id = $1
    `, [rideId]);
    if (!ride) throw new AppError('Ride not found.', 404);

    const sosEvent = await q1(`
      INSERT INTO sos_events (ride_id, customer_phone, lat, lng, status, created_at)
      VALUES ($1, $2, $3, $4, 'active', NOW())
      RETURNING id, ride_id AS "rideId", customer_phone AS "customerPhone", lat, lng, status, created_at AS "createdAt"
    `, [rideId, ride.customerPhone, lat || ride.pickupLat, lng || ride.pickupLng]);

    await logActivity(req.admin.id, 'sos_trigger', 'rides', String(rideId), req);

    broadcastToAdmins('sos:alert', {
      sosId: sosEvent.id,
      rideId: ride.rideNumber,
      rideIdRaw: String(rideId),
      triggeredBy: 'admin',
      reason: reason || 'Emergency triggered by admin',
      location: { lat: sosEvent.lat, lng: sosEvent.lng, address: address || ride.pickupAddress },
      driver: ride.driverId ? { id: ride.driverId, name: ride.driverName, phone: ride.driverPhoneNo } : null,
      customer: { id: ride.customerPhone, name: ride.customerName, phone: ride.customerPhone },
      priority: 'critical',
    });

    broadcastToAdmins('notification', {
      type: 'sos',
      title: 'SOS Emergency Triggered',
      message: `Emergency on ride ${ride.rideNumber} - ${reason || 'Emergency triggered by admin'}`,
      priority: 'critical',
    });

    try {
      await enqueueSosProcessing({ sosEventId: sosEvent.id });
    } catch {}

    res.status(201).json({
      success: true,
      message: 'SOS emergency triggered. All admins have been notified.',
      data: { ...sosEvent, reason: reason || null },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /sos ─────────────────────────────────────────────────
exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { status, priority } = req.query;

    const where = ['1=1'];
    const params = [];
    if (status) { params.push(status); where.push(`s.status = $${params.length}`); }

    const [data, countRes] = await Promise.all([
      query(`SELECT ${SOS_SELECT} ${SOS_FROM} WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total FROM sos_events s WHERE ${where.join(' AND ')}`, params),
    ]);

    res.json({ success: true, data: data.rows.map(buildSosRow), pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /sos/stats ───────────────────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM sos_events WHERE created_at >= date_trunc('day', NOW())) AS "totalToday",
        (SELECT count(*)::int FROM sos_events WHERE status = 'active') AS "active",
        (SELECT count(*)::int FROM sos_events WHERE status = 'resolved' AND created_at >= date_trunc('day', NOW())) AS "resolved",
        (SELECT count(*)::int FROM sos_events) AS "totalAll"
    `);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

// ─── POST /sos/:id/acknowledge ────────────────────────────────
exports.acknowledge = async (req, res, next) => {
  try {
    const { id } = req.params;
    const event = await q1(`SELECT * FROM sos_events WHERE id = $1`, [id]);
    if (!event) throw new AppError('SOS event not found.', 404);
    if (event.status !== 'active') throw new AppError('SOS event is not active.', 400);

    const updated = await q1(`UPDATE sos_events SET status = 'acknowledged' WHERE id = $1 RETURNING id, ride_id AS "rideId", status`, [id]);

    await logActivity(req.admin.id, 'sos_acknowledge', 'sos_events', String(id), req);

    broadcastToAdmins('sos:acknowledged', {
      sosId: id,
      rideId: String(event.rideId),
      acknowledgedBy: req.admin.name,
    });

    res.json({ success: true, message: 'SOS acknowledged', data: updated });
  } catch (error) {
    next(error);
  }
};

// ─── POST /sos/:id/resolve ────────────────────────────────────
exports.resolve = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { resolution, notes } = req.body;

    const event = await q1(`SELECT * FROM sos_events WHERE id = $1`, [id]);
    if (!event) throw new AppError('SOS event not found.', 404);
    if (event.status === 'resolved') throw new AppError('SOS event already resolved.', 400);

    const updated = await q1(`UPDATE sos_events SET status = 'resolved' WHERE id = $1 RETURNING id, ride_id AS "rideId", status`, [id]);

    await logActivity(req.admin.id, 'sos_resolve', 'sos_events', String(id), req);

    broadcastToAdmins('sos:resolved', {
      sosId: id,
      rideId: String(event.rideId),
      resolvedBy: req.admin.name,
    });

    res.json({ success: true, message: 'SOS resolved', data: { ...updated, resolution: resolution || 'Resolved by admin', notes } });
  } catch (error) {
    next(error);
  }
};

// ─── POST /sos/:id/respond ────────────────────────────────────
exports.respond = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { action, message, assignToId, notes } = req.body;

    const event = await q1(`
      SELECT s.*, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
        c.full_name AS "customerName", c.phone AS "customerPhoneNo",
        d.full_name AS "driverName", d.phone AS "driverPhoneNo"
      FROM sos_events s
      LEFT JOIN rides r ON r.id = s.ride_id
      LEFT JOIN users c ON c.phone = s.customer_phone
      LEFT JOIN drivers d ON d.id = r.driver_id
      WHERE s.id = $1
    `, [id]);
    if (!event) throw new AppError('SOS event not found.', 404);

    const validActions = ['call_customer', 'call_driver', 'send_notification', 'assign_officer', 'notify_emergency_contacts', 'record_incident', 'end_incident'];
    if (!validActions.includes(action)) {
      throw new AppError(`Invalid action. Valid: ${validActions.join(', ')}`, 400);
    }

    let newStatus = event.status;
    if (action === 'assign_officer' && assignToId) newStatus = 'acknowledged';
    else if (action === 'end_incident') newStatus = 'resolved';

    await q1(`UPDATE sos_events SET status = $1 WHERE id = $2`, [newStatus, id]);

    await logActivity(req.admin.id, `sos_${action}`, 'sos_events', String(id), req);

    broadcastToAdmins('sos:response', {
      sosId: id,
      rideId: String(event.rideId),
      rideNumber: event.rideNumber,
      action,
      message,
      respondedBy: req.admin.name,
      driver: event.driverId ? { id: event.driverId, name: event.driverName, phone: event.driverPhoneNo } : null,
      customer: { id: event.customerPhone, name: event.customerName, phone: event.customerPhoneNo },
    });

    res.json({
      success: true,
      message: `SOS response action '${action}' recorded`,
      data: { action, sosId: id, status: newStatus },
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /sos/:id/false-alarm ────────────────────────────────
exports.falseAlarm = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    const event = await q1(`SELECT * FROM sos_events WHERE id = $1`, [id]);
    if (!event) throw new AppError('SOS event not found.', 404);

    const updated = await q1(`UPDATE sos_events SET status = 'false_alarm' WHERE id = $1 RETURNING id, ride_id AS "rideId", status`, [id]);

    await logActivity(req.admin.id, 'sos_false_alarm', 'sos_events', String(id), req);

    res.json({ success: true, message: 'Marked as false alarm', data: { ...updated, resolution: 'False alarm', notes } });
  } catch (error) {
    next(error);
  }
};
