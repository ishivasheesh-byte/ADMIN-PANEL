const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { getOnlineDriverIds } = require('../config/redis');
const { FULLY_VERIFIED_DRIVER_SQL, getDateRange, regionFilterSql } = require('../utils/analyticsUtils');

// ─── GET /analytics/regions ───────────────────────────────────
exports.getRegions = async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT DISTINCT region FROM region_fare_settings`);
    const regions = rows.map((r) => r.region).filter(Boolean);
    if (!regions.includes('Davangere')) regions.push('Davangere');
    res.json({ success: true, data: regions.sort() });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/summary ───────────────────────────────────
exports.getSummary = async (req, res, next) => {
  try {
    const { region, period = '7d' } = req.query;
    const { start } = getDateRange(period);
    const prevDays = period === '90d' ? 90 : period === '30d' ? 30 : 7;
    const prevStart = new Date(start.getTime() - prevDays * 24 * 60 * 60 * 1000);
    const summaryRegionFilter = regionFilterSql(region);
    const previousRevenueRegionFilter = regionFilterSql(region, '$3');
    const previousPeriodEnd = region ? '$3' : '$2';
    const summary = await q1(`
      SELECT
        (SELECT COALESCE(SUM(r.estimated_fare), 0)::float8 FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= $1 ${summaryRegionFilter}) AS "grossRevenue",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= $1 ${summaryRegionFilter}) AS "transactionCount",
        (SELECT COALESCE(SUM(r.estimated_fare - COALESCE(r.driver_earnings, 0)), 0)::float8 FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= $1 ${summaryRegionFilter}) AS "totalFees",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= $1 AND r.created_at < ${previousPeriodEnd} ${summaryRegionFilter}) AS "prevTransactionCount",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= $1 ${summaryRegionFilter}) AS "completedRides",
        (SELECT COALESCE(AVG(r.estimated_fare), 0)::float8 FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= $1 ${summaryRegionFilter}) AS "avgFare",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE) AS "onlineDrivers",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS "pendingVerifications"
    `, region ? [start, `%${region}%`, prevStart] : [start, prevStart]);

    const prevRevenue = await q1(`
      SELECT COALESCE(SUM(r.estimated_fare), 0)::float8 AS total FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.status = 'completed' AND r.created_at >= $1 AND r.created_at < $2 ${previousRevenueRegionFilter}
    `, region ? [prevStart, start, `%${region}%`] : [prevStart, start]);

    const [openTickets, todayStatus] = await Promise.all([
      prisma.supportTicket.count({ where: { status: { in: ['open', 'in_progress'] } } }),
      query(`SELECT status, count(*)::int AS n FROM rides WHERE created_at >= date_trunc('day', NOW()) GROUP BY status`),
    ]);

    const statusCount = {};
    (todayStatus?.rows || []).forEach((r) => { statusCount[r.status] = r.n; });

    const growthPercentage = prevRevenue.total > 0 ? Math.round(((summary.grossRevenue - prevRevenue.total) / prevRevenue.total) * 100) : 0;

    res.json({
      success: true,
      data: {
        grossRevenue: summary.grossRevenue,
        transactionCount: summary.transactionCount,
        growthPercentage,
        totalFees: summary.totalFees,
        completedRides: summary.completedRides,
        todayCompleted: statusCount.completed || 0,
        avgFare: Math.round(summary.avgFare),
        onlineDrivers: summary.onlineDrivers,
        pendingVerifications: summary.pendingVerifications,
        openTickets,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/revenue ───────────────────────────────────
exports.getRevenue = async (req, res, next) => {
  try {
    const { region, period = '7d' } = req.query;
    const { start } = getDateRange(period);

    const { rows } = await query(`
      SELECT r.created_at AS "createdAt", r.estimated_fare AS amount,
        (r.estimated_fare - COALESCE(r.driver_earnings, 0)) AS fee
      FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.status = 'completed' AND r.created_at >= $1 ${regionFilterSql(region)}
      ORDER BY r.created_at ASC
    `, region ? [start, `%${region}%`] : [start]);

    const dailyRevenue = {};
    rows.forEach((p) => {
      const day = new Date(p.createdAt).toISOString().split('T')[0];
      if (!dailyRevenue[day]) dailyRevenue[day] = { revenue: 0, fees: 0, count: 0 };
      dailyRevenue[day].revenue += p.amount;
      dailyRevenue[day].fees += p.fee;
      dailyRevenue[day].count++;
    });

    const totalRevenue = rows.reduce((s, p) => s + p.amount, 0);
    const totalFees = rows.reduce((s, p) => s + p.fee, 0);

    res.json({
      success: true,
      data: {
        totalRevenue,
        totalFees,
        totalTransactions: rows.length,
        avgTransactionValue: rows.length > 0 ? Math.round(totalRevenue / rows.length) : 0,
        daily: Object.entries(dailyRevenue).map(([date, data]) => ({ date, ...data })),
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/completed-rides ───────────────────────────
exports.getCompletedRides = async (req, res, next) => {
  try {
    const { region, period = '7d' } = req.query;
    const { start } = getDateRange(period);

    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.created_at >= $1 ${regionFilterSql(region)}) AS total,
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= $1 ${regionFilterSql(region)}) AS completed,
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'completed' AND r.created_at >= date_trunc('day', NOW()) ${regionFilterSql(region)}) AS "todayCompleted",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.status = 'cancelled' AND r.created_at >= $1 ${regionFilterSql(region)}) AS cancelled
    `, region ? [start, `%${region}%`] : [start]);

    stats.completionRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/active-users ──────────────────────────────
exports.getActiveUsers = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM users WHERE COALESCE(is_active, TRUE) = TRUE) AS "activeCustomers",
        (SELECT count(*)::int FROM drivers d WHERE ${FULLY_VERIFIED_DRIVER_SQL}) AS "activeDrivers",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE) AS "onlineDrivers"
    `);
    stats.totalActive = stats.activeCustomers + stats.activeDrivers;
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/online-drivers ────────────────────────────
exports.getOnlineDrivers = async (req, res, next) => {
  try {
    const [onlineIds, { rows }] = await Promise.all([
      getOnlineDriverIds(),
      query(`
        SELECT d.id, d.full_name AS "name", d.gender, COALESCE(d.rating, 0) AS "avgRating"
        FROM drivers d
        WHERE COALESCE(d.is_online, FALSE) = TRUE AND COALESCE(d.is_active, TRUE) = TRUE
      `),
    ]);

    const redisIds = new Set(onlineIds);
    const drivers = rows.map((d) => ({ ...d, city: null, isOnline: redisIds.size > 0 ? redisIds.has(d.id) : true }));

    res.json({ success: true, data: { count: onlineIds.length || rows.length, drivers } });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/pending-verifications ─────────────────────
exports.getPendingVerifications = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS pending,
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'REJECTED') AS rejected,
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'APPROVED' AND uploaded_at >= date_trunc('day', NOW())) AS "approvedToday"
    `);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/open-tickets ──────────────────────────────
exports.getOpenTickets = async (req, res, next) => {
  try {
    const [open, inProgress, high, medium, low, resolvedToday] = await Promise.all([
      prisma.supportTicket.count({ where: { status: 'open' } }),
      prisma.supportTicket.count({ where: { status: 'in_progress' } }),
      prisma.supportTicket.count({ where: { status: { in: ['open', 'in_progress'] }, priority: 'high' } }),
      prisma.supportTicket.count({ where: { status: { in: ['open', 'in_progress'] }, priority: 'medium' } }),
      prisma.supportTicket.count({ where: { status: { in: ['open', 'in_progress'] }, priority: 'low' } }),
      prisma.supportTicket.count({ where: { status: 'resolved', resolvedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    ]);
    res.json({ success: true, data: { open, inProgress, total: open + inProgress, high, medium, low, resolvedToday } });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/live-drivers ──────────────────────────────
exports.getLiveDrivers = async (req, res, next) => {
  try {
    const redis = require('../config/redis');
    const allLocations = await redis.getAllOnlineDriverLocations();
    if (!allLocations.length) return res.json({ success: true, data: [] });

    const ids = allLocations.map((l) => l.driverId);
    const { rows } = await query(`
      SELECT d.id, d.full_name AS "name", d.gender, COALESCE(d.rating, 0) AS "avgRating"
      FROM drivers d WHERE d.id IN (${ids.map((_, i) => `$${i + 1}`).join(', ')})
    `, ids);
    const byId = {};
    rows.forEach((d) => { byId[d.id] = d; });

    const liveDrivers = allLocations.map((loc) => {
      const driver = byId[loc.driverId];
      return driver ? {
        ...driver,
        city: null,
        lat: loc.lat,
        lng: loc.lng,
        speed: loc.speed || 0,
        heading: loc.heading || 0,
        timestamp: loc.timestamp,
      } : null;
    }).filter(Boolean);

    res.json({ success: true, data: liveDrivers });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/booking-pattern ───────────────────────────
exports.getBookingPattern = async (req, res, next) => {
  try {
    const { region, period = '7d' } = req.query;
    const { start } = getDateRange(period);
    const { rows } = await query(`
      SELECT r.created_at AS "createdAt" FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.created_at >= $1 ${regionFilterSql(region)}
    `, region ? [start, `%${region}%`] : [start]);

    const hourly = new Array(24).fill(0);
    rows.forEach((r) => { hourly[new Date(r.createdAt).getHours()]++; });
    const maxCount = Math.max(...hourly, 1);

    res.json({
      success: true,
      data: hourly.map((count, hour) => ({ hour: hour.toString().padStart(2, '0'), rides: count, intensity: Math.round((count / maxCount) * 100) })),
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/top-routes ────────────────────────────────
exports.getTopRoutes = async (req, res, next) => {
  try {
    const { region, period = '7d' } = req.query;
    const { start } = getDateRange(period);
    const { rows } = await query(`
      SELECT r.pickup_address AS "originAddress", r.drop_address AS "destAddress", count(*)::int AS rides
      FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.status = 'completed' AND r.created_at >= $1 ${regionFilterSql(region)}
      GROUP BY r.pickup_address, r.drop_address
      ORDER BY rides DESC LIMIT 10
    `, region ? [start, `%${region}%`] : [start]);

    res.json({
      success: true,
      data: rows.map((r) => ({ route: `${r.originAddress} → ${r.destAddress}`, origin: r.originAddress, destination: r.destAddress, rides: r.rides })),
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/city-breakdown ────────────────────────────
exports.getCityBreakdown = async (req, res, next) => {
  try {
    const { region } = req.query;
    const cityExpr = `COALESCE(NULLIF(trim(split_part(COALESCE(r.pickup_address, ''), ',', 2)), ''), 'Other')`;
    const { rows } = await query(`
      SELECT ${cityExpr} AS city, count(*)::int AS rides
      FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.status = 'completed' ${region ? `AND (r.pickup_address ILIKE $1 OR r.drop_address ILIKE $1)` : ''}
      GROUP BY ${cityExpr} ORDER BY rides DESC
    `, region ? [`%${region}%`] : []);

    const customerCityExpr = `COALESCE(NULLIF(trim(city), ''), NULLIF(trim(split_part(COALESCE(current_location_address, ''), ',', 2)), ''), 'Other')`;
    const customerRegionFilter = region ? `WHERE city ILIKE $1 OR current_location_address ILIKE $1` : '';
    const customersByCity = await query(`SELECT ${customerCityExpr} AS city, count(*)::int AS n FROM users ${customerRegionFilter} GROUP BY ${customerCityExpr}`, region ? [`%${region}%`] : []);
    // Driver records do not contain a city field, so keep their aggregate explicitly unassigned.
    const driversByCity = region
      ? { rows: [] }
      : await query(`SELECT 'Unspecified' AS city, count(*)::int AS n FROM drivers`);

    const cityMap = {};
    customersByCity.rows.forEach((c) => { if (!cityMap[c.city]) cityMap[c.city] = { city: c.city, customers: 0, drivers: 0, rides: 0 }; cityMap[c.city].customers = c.n; });
    driversByCity.rows.forEach((d) => { if (!cityMap[d.city]) cityMap[d.city] = { city: d.city, customers: 0, drivers: 0, rides: 0 }; cityMap[d.city].drivers = d.n; });
    rows.forEach((r) => { if (!cityMap[r.city]) cityMap[r.city] = { city: r.city, customers: 0, drivers: 0, rides: 0 }; cityMap[r.city].rides = r.rides; });

    const result = Object.values(cityMap).sort((a, b) => b.customers - a.customers || b.rides - a.rides);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/today-status ──────────────────────────────
exports.getTodayStatus = async (req, res, next) => {
  try {
    const { region } = req.query;
    const { rows } = await query(`
      SELECT r.status, count(*)::int AS n
      FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.created_at >= date_trunc('day', NOW()) ${region ? `AND (r.pickup_address ILIKE $1 OR r.drop_address ILIKE $1)` : ''}
      GROUP BY r.status
    `, region ? [`%${region}%`] : []);

    const statusCount = {};
    rows.forEach((r) => { statusCount[r.status] = r.n; });
    const total = rows.reduce((s, r) => s + r.n, 0);

    res.json({
      success: true,
      data: {
        completed: statusCount.completed || 0,
        ongoing: statusCount.in_progress || 0,
        cancelled: statusCount.cancelled || 0,
        requested: statusCount.requested || 0,
        searching: statusCount.searching || 0,
        driverAssigned: (statusCount.accepted || 0) + (statusCount.driver_assigned || 0),
        total,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/export ────────────────────────────────────
exports.exportReport = async (req, res, next) => {
  try {
    const { region, period = '7d', format = 'csv' } = req.query;
    const { start } = getDateRange(period);

    const { rows: rides } = await query(`
      SELECT r.id, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
        c.full_name AS "customerName", c.phone AS "customerPhone",
        d.full_name AS "driverName",
        r.pickup_address AS "originAddress", r.drop_address AS "destAddress",
        r.status, r.estimated_fare AS "fareFinal", r.created_at AS "createdAt"
      FROM rides r
      LEFT JOIN users c ON c.phone = r.customer_phone
      LEFT JOIN drivers d ON d.id = r.driver_id
      WHERE r.created_at >= $1 ${regionFilterSql(region)}
      ORDER BY r.created_at DESC
    `, region ? [start, `%${region}%`] : [start]);

    const summary = await q1(`
      SELECT COALESCE(SUM(r.estimated_fare), 0)::float8 AS amount,
        COALESCE(SUM(r.estimated_fare - COALESCE(r.driver_earnings, 0)), 0)::float8 AS fee,
        count(*)::int AS "txCount"
      FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.status = 'completed' AND r.created_at >= $1 ${regionFilterSql(region)}
    `, region ? [start, `%${region}%`] : [start]);

    if (format === 'csv') {
      const lines = ['Torkk Analytics Report'];
      lines.push(`Region,${region || 'All'}`);
      lines.push(`Period,${period}`);
      lines.push(`Generated,${new Date().toISOString()}`);
      lines.push('');
      lines.push('SUMMARY');
      lines.push(`Total Revenue,₹${summary.amount}`);
      lines.push(`Platform Fees,₹${summary.fee}`);
      lines.push(`Total Transactions,${summary.txCount}`);
      lines.push(`Total Rides,${rides.length}`);
      lines.push(`Completed,${rides.filter((r) => r.status === 'completed').length}`);
      lines.push(`Cancelled,${rides.filter((r) => r.status === 'cancelled').length}`);
      lines.push('');
      lines.push('RIDES');
      lines.push('Ride Number,Customer,Phone,Driver,Route,Status,Fare,Date');
      rides.forEach((r) => {
        lines.push(`${r.rideNumber},${r.customerName || ''},${r.customerPhone || ''},${r.driverName || ''},"${r.originAddress} → ${r.destAddress}",${r.status},₹${r.fareFinal || 0},${r.createdAt}`);
      });

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="torkk-report-${region || 'all'}-${period}.csv"`);
      return res.send(lines.join('\n'));
    }

    res.json({
      success: true,
      data: {
        summary: { totalRevenue: summary.amount, totalFees: summary.fee, transactions: summary.txCount, totalRides: rides.length, completed: rides.filter((r) => r.status === 'completed').length, cancelled: rides.filter((r) => r.status === 'cancelled').length },
        rides: rides.slice(0, 100),
        payments: [],
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRegions: exports.getRegions,
  getSummary: exports.getSummary,
  getRevenue: exports.getRevenue,
  getCompletedRides: exports.getCompletedRides,
  getActiveUsers: exports.getActiveUsers,
  getOnlineDrivers: exports.getOnlineDrivers,
  getPendingVerifications: exports.getPendingVerifications,
  getOpenTickets: exports.getOpenTickets,
  getLiveDrivers: exports.getLiveDrivers,
  getBookingPattern: exports.getBookingPattern,
  getTopRoutes: exports.getTopRoutes,
  getCityBreakdown: exports.getCityBreakdown,
  getTodayStatus: exports.getTodayStatus,
  exportReport: exports.exportReport,
};