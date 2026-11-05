const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { FULLY_VERIFIED_DRIVER_SQL, getDateRange, regionFilterSql, dayIndex, weeklyArrays } = require('../utils/analyticsUtils');
const { getOnlineDriverIds } = require('../config/redis');
const goBackendClient = require('../services/goBackend/client');
Object.assign(exports, require('./analyticsReportController'));


// ─── Dashboard cache ──────────────────────────────────────────
const dashboardCache = { data: null, timestamp: 0, ttl: 45000 };

exports.invalidateDashboardCache = () => {
  dashboardCache.data = null;
  dashboardCache.timestamp = 0;
};

// ─── GET /analytics/dashboard ─────────────────────────────────
exports.getDashboard = async (req, res, next) => {
  try {
    if (dashboardCache.data && Date.now() - dashboardCache.timestamp < dashboardCache.ttl) {
      return res.json({ success: true, data: dashboardCache.data });
    }

    let authoritativeKpis = null;
    try {
      const goRes = await goBackendClient.getDashboardStats();
      if (goRes?.data?.kpis) {
        authoritativeKpis = goRes.data.kpis;
      }
    } catch (e) {
      // Graceful fallback to PostgreSQL query
    }

    const kpis = await q1(`
      SELECT
        (SELECT count(*)::int FROM users) AS "totalCustomers",
        (SELECT count(*)::int FROM drivers) AS "totalDrivers",
        (SELECT count(*)::int FROM drivers d WHERE ${FULLY_VERIFIED_DRIVER_SQL}) AS "verifiedDrivers",
        (SELECT count(*)::int FROM drivers d WHERE NOT ${FULLY_VERIFIED_DRIVER_SQL}) AS "pendingDrivers",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_active, TRUE) = FALSE) AS "suspendedDrivers",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE) AS "onlineDrivers",
        (SELECT count(*)::int FROM users WHERE created_at >= date_trunc('day', NOW())) AS "newCustomersToday",
        (SELECT count(*)::int FROM users WHERE created_at >= NOW() - INTERVAL '7 days') AS "newCustomersWeek",
        (SELECT count(*)::int FROM users WHERE aadhaar_number IS NOT NULL AND aadhaar_number <> '') AS "verifiedCustomers",
        (SELECT count(*)::int FROM users WHERE COALESCE(is_active, TRUE) = FALSE) AS "blockedCustomers",
        (SELECT COALESCE(SUM(estimated_fare), 0)::float8 FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "todayRevenue",
        (SELECT COALESCE(SUM(estimated_fare), 0)::float8 FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW()) - INTERVAL '1 day' AND created_at < date_trunc('day', NOW())) AS "yesterdayRevenue",
        (SELECT COALESCE(SUM(estimated_fare - COALESCE(driver_earnings, 0)), 0)::float8 FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "commissionToday",
        (SELECT count(*)::int FROM rides WHERE created_at >= date_trunc('day', NOW())) AS "todayRides",
        (SELECT count(*)::int FROM rides WHERE status IN ('requested','accepted','in_progress')) AS "ongoingRides",
        (SELECT count(*)::int FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "todayCompleted",
        (SELECT count(*)::int FROM rides WHERE status = 'cancelled' AND created_at >= date_trunc('day', NOW())) AS "todayCancelled",
        (SELECT COALESCE(AVG(estimated_fare), 0)::float8 FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "avgFareToday",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS "docPending",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'REJECTED') AS "docRejected",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'APPROVED' AND uploaded_at >= date_trunc('day', NOW())) AS "docApprovedToday",
        (SELECT count(*)::int FROM sos_events WHERE status = 'active') AS "activeSos",
        (SELECT count(*)::int FROM sos_events WHERE created_at >= date_trunc('day', NOW())) AS "sosToday",
        (SELECT count(*)::int FROM sos_events WHERE status = 'resolved' AND created_at >= date_trunc('day', NOW())) AS "sosResolvedToday",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female') AS "femaleSafeToday",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female' AND r.status = 'completed') AS "femaleSafeCompletedToday",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female' AND r.status IN ('requested','accepted')) AS "femaleSafeWaiting",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE AND gender ILIKE 'female') AS "femaleDriversOnline",
        (SELECT count(*)::int FROM drivers WHERE gender ILIKE 'female') AS "femaleDriversTotal"
    `);

    const [weekRides, recentRidesRaw, activityLogs, ongoingRidesRaw, genderRows, femaleWeek, todayStatusRows, ticketCounts, carbonStatsRaw, actualFemaleMatchedRaw] = await Promise.all([
      query(`SELECT created_at AS "createdAt", status FROM rides WHERE created_at >= NOW() - INTERVAL '7 days'`),
      query(`
        SELECT r.id, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
          c.full_name AS "customerName", c.gender AS "customerGender",
          d.full_name AS "driverName", d.gender AS "driverGender",
          r.pickup_address AS "originAddress", r.drop_address AS "destAddress",
          r.estimated_fare::float8 AS "fareFinal", r.estimated_fare::float8 AS "fareEstimate",
          r.status, r.payment_method AS "paymentMethod", r.distance_km::float8 AS "distance",
          r.created_at AS "createdAt",
          EXISTS (SELECT 1 FROM sos_events s WHERE s.ride_id = r.id AND s.status = 'active') AS "hasSos"
        FROM rides r
        LEFT JOIN users c ON c.phone = r.customer_phone
        LEFT JOIN drivers d ON d.id = r.driver_id
        ORDER BY r.created_at DESC LIMIT 10
      `),
      query(`
        SELECT al.id, al.action, al.resource, al.resource_id AS "resourceId", al.details, al.created_at AS "createdAt",
          a.name AS "adminName"
        FROM admin_activity_logs al LEFT JOIN admins a ON a.id = al.admin_id
        ORDER BY al.created_at DESC LIMIT 15
      `),
      query(`
        SELECT r.id, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
          d.full_name AS "driverName", c.full_name AS "customerName",
          r.pickup_address AS "originAddress", r.drop_address AS "destAddress",
          r.created_at AS "requestedAt"
        FROM rides r
        LEFT JOIN users c ON c.phone = r.customer_phone
        LEFT JOIN drivers d ON d.id = r.driver_id
        WHERE r.status = 'in_progress'
        ORDER BY r.created_at DESC
      `),
      query(`SELECT COALESCE(gender, 'unknown') AS gender, count(*)::int AS n FROM drivers GROUP BY gender`),
      query(`
        SELECT r.created_at AS "createdAt", c.gender AS "gender"
        FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
        WHERE r.created_at >= NOW() - INTERVAL '7 days'
      `),
      query(`SELECT status, count(*)::int AS n FROM rides WHERE created_at >= date_trunc('day', NOW()) GROUP BY status`),
      prisma.supportTicket.groupBy({ by: ['status'], _count: { id: true }, where: { status: { in: ['open', 'in_progress', 'resolved'] } } }),
      query(`
        SELECT
          COALESCE(SUM(distance_km), 0)::float8 AS "totalCompletedDistanceKm",
          COALESCE(SUM(CASE WHEN vehicle_type ILIKE '%ev%' OR vehicle_type ILIKE '%electric%' THEN distance_km ELSE 0 END), 0)::float8 AS "evCompletedDistanceKm",
          count(CASE WHEN vehicle_type ILIKE '%ev%' OR vehicle_type ILIKE '%electric%' THEN 1 END)::int AS "evCompletedTrips",
          count(*)::int AS "totalCompletedTrips"
        FROM rides WHERE status = 'completed'
      `),
      query(`
        SELECT count(*)::int AS count
        FROM rides r
        JOIN users c ON c.phone = r.customer_phone
        JOIN drivers d ON d.id = r.driver_id
        WHERE c.gender ILIKE 'female' AND d.gender ILIKE 'female' AND r.status = 'completed' AND r.created_at >= date_trunc('day', NOW())
      `),
    ]);

    const statusCount = {};
    todayStatusRows.rows.forEach((r) => { statusCount[r.status] = r.n; });

    const onlineDriverIds = await getOnlineDriverIds();
    const liveOnline = onlineDriverIds.length || kpis.onlineDrivers;

    const revenueGrowth = kpis.yesterdayRevenue > 0 ? Math.round(((kpis.todayRevenue - kpis.yesterdayRevenue) / kpis.yesterdayRevenue) * 100) : 0;

    const booked = (statusCount.requested || 0) + (statusCount.accepted || 0);
    const accepted = (statusCount.accepted || 0);
    const inProgress = statusCount.in_progress || 0;
    const completedToday = kpis.todayCompleted;
    const cancelledToday = kpis.todayCancelled;

    const { bookings, completed, cancelled } = weeklyArrays(weekRides.rows);

    const activityTypeMap = { drivers: 'verification', support_tickets: 'ticket', rides: 'ride', payments: 'payment', admins: 'admin', customers: 'customer' };
    const recentActivity = activityLogs.rows.map((log) => ({
      id: log.id,
      type: activityTypeMap[log.resource] || 'system',
      text: `${log.adminName || 'Admin'} ${log.action} ${(log.resource || '').replace(/_/g, ' ')}${log.resourceId ? ` #${String(log.resourceId).slice(-6)}` : ''}`,
      admin: log.adminName || 'Admin',
      action: log.action,
      resource: log.resource,
      resourceId: log.resourceId,
      date: log.createdAt,
      detail: log.details || null,
    }));

    const recentRides = recentRidesRaw.rows.map((ride) => ({
      id: String(ride.id),
      rideNumber: ride.rideNumber,
      customer: { name: ride.customerName, gender: ride.customerGender },
      driver: { name: ride.driverName, gender: ride.driverGender },
      originAddress: ride.originAddress,
      destAddress: ride.destAddress,
      fareFinal: ride.fareFinal,
      fareEstimate: ride.fareEstimate,
      rideType: ride.customerGender === 'female' ? 'female_safe' : 'standard',
      status: ride.status,
      paymentMethod: ride.paymentMethod,
      distance: ride.distance,
      duration: null,
      rating: null,
      createdAt: ride.createdAt,
      hasSos: ride.hasSos,
    }));

    const ongoingRides = ongoingRidesRaw.rows.map((ride) => ({
      id: String(ride.id),
      rideNumber: ride.rideNumber,
      driver: { name: ride.driverName },
      customer: { name: ride.customerName },
      rideType: 'standard',
      originAddress: ride.originAddress,
      destAddress: ride.destAddress,
      startedAt: ride.requestedAt,
      duration: Math.floor((Date.now() - new Date(ride.requestedAt).getTime()) / 1000),
    }));

    const genderCounts = {};
    genderRows.rows.forEach((g) => { genderCounts[g.gender] = g.n; });
    const totalDriverCount = genderRows.rows.reduce((s, g) => s + g.n, 0) || 1;
    const driverDistribution = {
      male: genderCounts.male || 0,
      female: genderCounts.female || 0,
      malePct: Math.round(((genderCounts.male || 0) / totalDriverCount) * 100),
      femalePct: Math.round(((genderCounts.female || 0) / totalDriverCount) * 100),
    };

    const femaleSafeWeek = new Array(7).fill(0);
    const standardWeek = new Array(7).fill(0);
    femaleWeek.rows.forEach((r) => {
      const i = dayIndex(r.createdAt);
      if (r.gender === 'female') femaleSafeWeek[i]++;
      else standardWeek[i]++;
    });

    const femaleSafeTotalToday = kpis.femaleSafeToday;
    const femaleSafeMatched = kpis.femaleSafeCompletedToday;
    const safetyMatchRate = femaleSafeTotalToday > 0 ? Math.round((femaleSafeMatched / femaleSafeTotalToday) * 100) : 0;

    const carbonStats = carbonStatsRaw.rows[0] || {};
    const totalKm = carbonStats.totalCompletedDistanceKm || 0;
    const evKm = carbonStats.evCompletedDistanceKm || 0;
    const evTrips = carbonStats.evCompletedTrips || 0;
    const baselineICEGramsPerKm = 120; // 120g CO2/km ICE average baseline
    const actualSavedKg = Math.round(((evKm * baselineICEGramsPerKm) / 1000) * 10) / 10;
    const simulatedPotentialKg = Math.round(((totalKm * baselineICEGramsPerKm) / 1000) * 10) / 10;

    const carbonEmissions = {
      actualSavedKg,
      simulatedPotentialKg,
      totalCompletedDistanceKm: Math.round(totalKm * 10) / 10,
      evCompletedDistanceKm: Math.round(evKm * 10) / 10,
      evCompletedTrips: evTrips,
      totalCompletedTrips: carbonStats.totalCompletedTrips || 0,
      baselineGramsPerKm: baselineICEGramsPerKm,
      status: evTrips > 0 ? 'actual' : 'pilot_transition',
      formula: 'CO2 Offset (kg) = EV Distance (km) * (120g ICE baseline / 1000)',
      dataSource: 'rides.distance_km (completed rides)',
      evTelemetryStatus: evTrips > 0 ? 'Recorded' : 'Currently categorized by vehicle type (auto/bike/cab); electric powertrain tag in rollout',
    };

    const actualFemaleMatchedCount = actualFemaleMatchedRaw.rows[0]?.count || 0;
    const womenSafety = {
      femaleSafeRidesToday: femaleSafeTotalToday,
      femaleDriversOnline: kpis.femaleDriversOnline,
      femaleDriversTotal: kpis.femaleDriversTotal,
      safetyMatchRate: femaleSafeTotalToday > 0 ? Math.round((actualFemaleMatchedCount / femaleSafeTotalToday) * 100) : 0,
      matchedSuccessfully: actualFemaleMatchedCount,
      waitingForFemaleDriver: kpis.femaleSafeWaiting,
      convertedToNormal: Math.max(0, femaleSafeTotalToday - actualFemaleMatchedCount - kpis.femaleSafeWaiting),
      dispatchStatus: 'manual_and_planned',
      dataClassification: {
        femaleDriversOnline: 'Actual (Live telemetry)',
        femalePassengerTrips: 'Actual (User profile gender)',
        actualFemaleDriverMatched: 'Actual (Database ride dispatch records)',
        automatedGenderMatchedDispatch: 'Planned (Manual dispatch supported; automated algorithm in development)',
      },
      note: 'Manual admin dispatch available for female drivers. Automated priority dispatch algorithm is planned.',
    };

    const ticketMap = {};
    ticketCounts.forEach((t) => { ticketMap[t.status] = t._count.id; });
    const openTicketCount = ticketMap.open || 0;
    const inProgressTicketCount = ticketMap.in_progress || 0;
    const openTickets = openTicketCount + inProgressTicketCount;
    const pendingVerifications = kpis.docPending;

    const alerts = [];
    if (kpis.activeSos > 0) alerts.push({ type: 'sos', message: `${kpis.activeSos} SOS Alert(s) Active`, severity: 'critical' });
    if (pendingVerifications > 3) alerts.push({ type: 'verification', message: `${pendingVerifications} Drivers Pending Verification`, severity: 'warning' });
    if (cancelledToday > completedToday && completedToday > 0) alerts.push({ type: 'cancellation', message: 'High Cancellation Rate Today', severity: 'warning' });
    if (openTickets > 0) alerts.push({ type: 'tickets', message: `${openTickets} Open Support Tickets`, severity: 'info' });

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const responseData = {
      kpis: {
        totalCustomers: authoritativeKpis?.totalCustomers ?? kpis.totalCustomers,
        totalDrivers: authoritativeKpis?.totalDrivers ?? kpis.totalDrivers,
        activeDrivers: authoritativeKpis?.activeDrivers ?? kpis.verifiedDrivers,
        liveOnline: authoritativeKpis?.onlineDrivers ?? liveOnline,
        todayRevenue: authoritativeKpis?.todayRevenue ?? kpis.todayRevenue,
        yesterdayRevenue: kpis.yesterdayRevenue,
        revenueGrowth,
        todayRides: authoritativeKpis?.todayRides ?? kpis.todayRides,
        ongoingRides: authoritativeKpis?.ongoingRides ?? kpis.ongoingRides,
        pendingVerifications: authoritativeKpis?.pendingVerifications ?? pendingVerifications,
        openTickets,
        activeSos: authoritativeKpis?.activeSos ?? kpis.activeSos,
        todayCancelled: cancelledToday,
        todayCompleted: completedToday,
        avgFareToday: kpis.avgFareToday,
        commissionToday: kpis.commissionToday,
      },
      customerStats: { total: kpis.totalCustomers, newToday: kpis.newCustomersToday, newThisWeek: kpis.newCustomersWeek, verified: kpis.verifiedCustomers, blocked: kpis.blockedCustomers },
      driverStats: { total: kpis.totalDrivers, verified: kpis.verifiedDrivers, pending: kpis.pendingDrivers, suspended: kpis.suspendedDrivers, online: liveOnline },
      rideBreakdown: { booked, accepted, inProgress, completed: completedToday, cancelled: cancelledToday },
      ticketStats: { open: openTicketCount, inProgress: inProgressTicketCount, high: 0, medium: 0, low: 0, resolvedToday: 0 },
      verificationStats: { waitingReview: kpis.docPending, rejected: kpis.docRejected, approvedToday: kpis.docApprovedToday },
      weeklyChart: { days, bookings, completed, cancelled },
      recentRides,
      recentActivity,
      ongoingRides,
      alerts,
      womenSafety,
      carbonEmissions,
      rideTypeDistribution: { standard: kpis.todayRides - femaleSafeTotalToday, femaleSafe: femaleSafeTotalToday },
      driverDistribution,
      safetyMonitoring: { sosActive: kpis.activeSos, emergencyCalls: kpis.sosToday, safetyEscalations: kpis.sosToday, resolvedToday: kpis.sosResolvedToday },
      weeklyFemaleSafeChart: { days, femaleSafe: femaleSafeWeek, standard: standardWeek },
    };
    dashboardCache.data = responseData;
    dashboardCache.timestamp = Date.now();
    res.json({ success: true, data: responseData });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/peak-hours ────────────────────────────────
exports.getPeakHours = async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT created_at AS "createdAt" FROM rides WHERE created_at >= NOW() - INTERVAL '7 days'`);
    const hourly = new Array(24).fill(0);
    rows.forEach((r) => { hourly[new Date(r.createdAt).getHours()]++; });
    res.json({
      success: true,
      data: hourly.map((count, hour) => ({ hour: `${hour.toString().padStart(2, '0')}:00`, rides: count, intensity: Math.round((count / Math.max(...hourly, 1)) * 100) })),
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/live ──────────────────────────────────────
exports.getLiveData = async (req, res, next) => {
  try {
    const onlineIds = await getOnlineDriverIds();

    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE) AS "dbOnline",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE AND gender ILIKE 'female') AS "femaleOnline",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE AND gender ILIKE 'male') AS "maleOnline",
        (SELECT count(*)::int FROM rides WHERE status IN ('requested','accepted')) AS "rideRequests",
        (SELECT count(*)::int FROM rides WHERE status = 'in_progress') AS "ongoingRides",
        (SELECT count(*)::int FROM sos_events WHERE status = 'active') AS "activeSos",
        (SELECT count(*)::int FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "todayCompleted",
        (SELECT COALESCE(SUM(estimated_fare), 0)::float8 FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "todayRevenue",
        (SELECT COALESCE(AVG(estimated_fare), 0)::float8 FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "avgFare"
    `);

    const redis = require('../config/redis');
    const redisOk = redis.isRedisConnected();
    const driversOnline = onlineIds.length || stats.dbOnline;

    res.json({
      success: true,
      data: {
        sosActive: stats.activeSos,
        driversOnline,
        driversOnlineByGender: { female: stats.femaleOnline, male: stats.maleOnline },
        rideRequests: stats.rideRequests,
        ongoingRides: stats.ongoingRides,
        todayCompleted: stats.todayCompleted,
        todayRevenue: stats.todayRevenue,
        avgFare: stats.avgFare,
        services: { websocket: true, gps: onlineIds.length > 0, database: true, redis: redisOk, mapsApi: !!process.env.GOOGLE_MAPS_API_KEY, notificationService: !!process.env.FIREBASE_PROJECT_ID, server: true },
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/users ─────────────────────────────────────
exports.getUserGrowth = async (req, res, next) => {
  try {
    const [customers, drivers] = await Promise.all([
      query(`SELECT created_at AS "createdAt" FROM users ORDER BY created_at ASC`),
      query(`SELECT created_at AS "createdAt" FROM drivers ORDER BY created_at ASC`),
    ]);

    const monthlyGrowth = {};
    customers.rows.forEach((c) => {
      const month = new Date(c.createdAt).toISOString().slice(0, 7);
      if (!monthlyGrowth[month]) monthlyGrowth[month] = { customers: 0, drivers: 0 };
      monthlyGrowth[month].customers++;
    });
    drivers.rows.forEach((d) => {
      const month = new Date(d.createdAt).toISOString().slice(0, 7);
      if (!monthlyGrowth[month]) monthlyGrowth[month] = { customers: 0, drivers: 0 };
      monthlyGrowth[month].drivers++;
    });

    res.json({ success: true, data: Object.entries(monthlyGrowth).map(([month, data]) => ({ month, ...data })) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/search ────────────────────────────────────
exports.globalSearch = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json({ success: true, data: { customers: [], drivers: [], rides: [], payments: [], tickets: [] } });
    const s = `%${q.trim()}%`;

    const [customers, drivers, rides, tickets] = await Promise.all([
      query(`
        SELECT u.id, u.full_name AS "name", u.phone, u.email, u.gender,
          CASE WHEN COALESCE(u.is_active, TRUE) THEN 'active' ELSE 'suspended' END AS status,
          (SELECT count(*)::int FROM rides rc WHERE rc.customer_phone = u.phone) AS "totalRides"
        FROM users u WHERE u.full_name ILIKE $1 OR u.phone ILIKE $1 OR u.email ILIKE $1 LIMIT 5
      `, [s]),
      query(`
        SELECT d.id, d.full_name AS "name", d.phone, d.email, d.gender,
          CASE WHEN NOT COALESCE(d.is_active, TRUE) THEN 'suspended' WHEN COALESCE(d.is_online, FALSE) THEN 'online' ELSE 'offline' END AS status,
          (SELECT count(*)::int FROM rides rd WHERE rd.driver_id = d.id AND rd.status = 'completed') AS "totalRides",
          v.plate_number AS "plateNumber", v.model AS "model"
        FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
        WHERE d.full_name ILIKE $1 OR d.phone ILIKE $1 OR d.email ILIKE $1 OR v.plate_number ILIKE $1 LIMIT 5
      `, [s]),
      query(`
        SELECT r.id, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber", r.status,
          c.full_name AS "customerName", d.full_name AS "driverName", r.created_at AS "createdAt"
        FROM rides r
        LEFT JOIN users c ON c.phone = r.customer_phone
        LEFT JOIN drivers d ON d.id = r.driver_id
        WHERE r.pickup_address ILIKE $1 OR r.drop_address ILIKE $1 OR r.id::text = $1
        ORDER BY r.created_at DESC LIMIT 5
      `, [s]),
      prisma.supportTicket.findMany({
        where: { OR: [{ ticketNumber: { contains: q.trim(), mode: 'insensitive' } }, { subject: { contains: q.trim(), mode: 'insensitive' } }] },
        take: 5,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    res.json({
      success: true,
      data: {
        customers: customers.rows,
        drivers: drivers.rows.map((d) => ({ ...d, city: null, vehicle: { plateNumber: d.plateNumber, make: null, model: d.model } })),
        rides: rides.rows.map((r) => ({ ...r, customer: { name: r.customerName }, driver: r.driverName ? { name: r.driverName } : null })),
        payments: [],
        tickets,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/notifications ─────────────────────────────
exports.getNotifications = async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { status: { in: ['sent', 'draft'] } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, title: true, message: true, type: true, channel: true, targetAudience: true, status: true, totalSent: true, createdAt: true },
    });
    res.json({ success: true, data: notifications });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/women-safety ──────────────────────────────
exports.getWomenSafetyAnalytics = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female') AS "totalRequests",
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female' AND r.status = 'completed') AS completed,
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female' AND r.status = 'in_progress') AS ongoing,
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female' AND r.status IN ('requested','accepted')) AS waiting,
        (SELECT count(*)::int FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE r.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female' AND r.status = 'cancelled') AS cancelled,
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE AND gender ILIKE 'female') AS "femaleOnline",
        (SELECT count(*)::int FROM drivers WHERE gender ILIKE 'female') AS "femaleTotal",
        (SELECT count(*)::int FROM drivers) AS "totalDrivers",
        (SELECT count(*)::int FROM sos_events s LEFT JOIN rides r ON r.id = s.ride_id LEFT JOIN users c ON c.phone = r.customer_phone
          WHERE s.created_at >= date_trunc('day', NOW()) AND c.gender ILIKE 'female') AS "sosFromFemaleRides"
    `);

    const weekFemaleSafe = await query(`
      SELECT r.created_at AS "createdAt", r.status FROM rides r LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE r.created_at >= NOW() - INTERVAL '7 days' AND c.gender ILIKE 'female'
    `);

    const actualMatchedResult = await q1(`
      SELECT count(*)::int AS count
      FROM rides r
      JOIN users c ON c.phone = r.customer_phone
      JOIN drivers d ON d.id = r.driver_id
      WHERE c.gender ILIKE 'female' AND d.gender ILIKE 'female' AND r.status = 'completed' AND r.created_at >= date_trunc('day', NOW())
    `);
    const actualFemaleMatched = actualMatchedResult?.count || 0;
    const safetyMatchRate = stats.totalRequests > 0 ? Math.round((actualFemaleMatched / stats.totalRequests) * 100) : 0;

    const weeklyTrend = new Array(7).fill(0);
    const weeklyCompleted = new Array(7).fill(0);
    weekFemaleSafe.rows.forEach((ride) => {
      const i = dayIndex(ride.createdAt);
      weeklyTrend[i]++;
      if (ride.status === 'completed') weeklyCompleted[i]++;
    });

    res.json({
      success: true,
      data: {
        today: {
          totalRequests: stats.totalRequests,
          matchedSuccessfully: actualFemaleMatched,
          waitingForFemaleDriver: stats.waiting,
          convertedToNormal: Math.max(0, stats.totalRequests - actualFemaleMatched - stats.waiting),
          completed: stats.completed,
          cancelled: stats.cancelled,
          safetyMatchRate,
        },
        drivers: {
          femaleOnline: stats.femaleOnline,
          femaleTotal: stats.femaleTotal,
          totalDrivers: stats.totalDrivers,
          femalePercentage: stats.totalDrivers > 0 ? Math.round((stats.femaleTotal / stats.totalDrivers) * 100) : 0,
        },
        weekly: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], total: weeklyTrend, completed: weeklyCompleted },
        safety: { sosFromFemaleRides: stats.sosFromFemaleRides },
        dataClassification: {
          femaleDriversOnline: 'Actual (Live telemetry)',
          femalePassengerTrips: 'Actual (User profile gender)',
          actualFemaleDriverMatched: 'Actual (Database ride dispatch records)',
          automatedGenderMatchedDispatch: 'Planned (Manual dispatch supported; automated algorithm in development)',
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /analytics/carbon-emissions ──────────────────────────
exports.getCarbonEmissions = async (req, res, next) => {
  try {
    const { region, period = '7d' } = req.query;
    const { start } = getDateRange(period);

    const carbonStats = await q1(`
      SELECT
        COALESCE(SUM(distance_km), 0)::float8 AS "totalDistanceKm",
        COALESCE(SUM(CASE WHEN vehicle_type ILIKE '%ev%' OR vehicle_type ILIKE '%electric%' THEN distance_km ELSE 0 END), 0)::float8 AS "evDistanceKm",
        count(CASE WHEN vehicle_type ILIKE '%ev%' OR vehicle_type ILIKE '%electric%' THEN 1 END)::int AS "evTrips",
        count(*)::int AS "totalTrips"
      FROM rides
      WHERE status = 'completed' AND created_at >= $1 ${regionFilterSql(region, '$2', '')}
    `, region ? [start, `%${region}%`] : [start]);

    const totalKm = carbonStats?.totalDistanceKm || 0;
    const evKm = carbonStats?.evDistanceKm || 0;
    const evTrips = carbonStats?.evTrips || 0;
    const totalTrips = carbonStats?.totalTrips || 0;

    const baselineICEGramsPerKm = 120; // 120g CO2/km ICE average baseline
    const actualSavedKg = Math.round(((evKm * baselineICEGramsPerKm) / 1000) * 10) / 10;
    const simulatedPotentialKg = Math.round(((totalKm * baselineICEGramsPerKm) / 1000) * 10) / 10;

    res.json({
      success: true,
      data: {
        actualSavedKg,
        simulatedPotentialKg,
        totalCompletedDistanceKm: Math.round(totalKm * 10) / 10,
        evCompletedDistanceKm: Math.round(evKm * 10) / 10,
        evTrips,
        totalTrips,
        baselineGramsPerKm: baselineICEGramsPerKm,
        status: evTrips > 0 ? 'actual' : 'pilot_transition',
        formula: 'CO2 Offset (kg) = EV Distance (km) * (120g ICE baseline / 1000)',
        dataSource: 'rides.distance_km (completed rides)',
        evTelemetryStatus: evTrips > 0 ? 'Recorded' : 'Currently categorized by vehicle type (auto/bike/cab); electric powertrain tag in rollout',
      },
    });
  } catch (error) {
    next(error);
  }
};
