const prisma = require('../config/database');
const { query } = require('../config/pg');

exports.globalSearch = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res.json({ success: true, data: { rides: [], drivers: [], customers: [], tickets: [] }, meta: { totalResults: 0 } });
    }
    const s = `%${q.trim()}%`;

    const [rides, drivers, customers, tickets] = await Promise.all([
      query(`
        SELECT r.id, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
          r.pickup_address AS "originAddress", r.drop_address AS "destAddress", r.status,
          r.created_at AS "createdAt",
          c.id AS "customerId", c.full_name AS "customerName",
          d.id AS "driverId", d.full_name AS "driverName"
        FROM rides r
        LEFT JOIN users c ON c.phone = r.customer_phone
        LEFT JOIN drivers d ON d.id = r.driver_id
        WHERE r.pickup_address ILIKE $1 OR r.drop_address ILIKE $1 OR r.id::text = $1
        ORDER BY r.created_at DESC LIMIT 10
      `, [s]),
      query(`
        SELECT d.id, d.full_name AS "name", d.phone, d.email,
          v.plate_number AS "plateNumber", v.model AS "model", v.vehicle_type AS "vehicleType"
        FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
        WHERE d.full_name ILIKE $1 OR d.phone ILIKE $1 OR d.email ILIKE $1 OR v.plate_number ILIKE $1
        LIMIT 10
      `, [s]),
      query(`
        SELECT u.id, u.full_name AS "name", u.phone, u.email
        FROM users u
        WHERE u.full_name ILIKE $1 OR u.phone ILIKE $1 OR u.email ILIKE $1
        LIMIT 10
      `, [s]),
      prisma.supportTicket.findMany({
        where: {
          OR: [
            { ticketNumber: { contains: q.trim(), mode: 'insensitive' } },
            { subject: { contains: q.trim(), mode: 'insensitive' } },
            { description: { contains: q.trim(), mode: 'insensitive' } },
          ],
        },
        take: 10,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const ridesFmt = rides.rows.map((r) => ({
      id: String(r.id),
      rideNumber: r.rideNumber,
      status: r.status,
      originAddress: r.originAddress,
      destAddress: r.destAddress,
      createdAt: r.createdAt,
      customer: { id: r.customerId, name: r.customerName },
      driver: r.driverId ? { id: r.driverId, name: r.driverName } : null,
    }));
    const driversFmt = drivers.rows.map((d) => ({ ...d, vehicle: { plateNumber: d.plateNumber, make: null, model: d.model, vehicleType: d.vehicleType } }));

    const totalResults = ridesFmt.length + driversFmt.length + customers.rows.length + tickets.length;

    res.json({
      success: true,
      data: { rides: ridesFmt, drivers: driversFmt, customers: customers.rows, tickets },
      meta: { totalResults },
    });
  } catch (error) {
    next(error);
  }
};
