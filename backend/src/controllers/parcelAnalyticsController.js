const { query, q1 } = require('../config/pg');

// ─── GET /api/parcels/stats (Aggregated Statistics) ───────────
exports.getStats = async (req, res, next) => {
  try {
    const statsQuery = `
      SELECT 
        count(*)::int AS "totalParcels",
        count(*) FILTER (WHERE status IN ('BOOKED', 'SEARCHING_DRIVER', 'DRIVER_ASSIGNED', 'DRIVER_ARRIVING', 'PICKUP_VERIFICATION', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_DESTINATION', 'DELIVERY_VERIFICATION'))::int AS "activeParcels",
        count(*) FILTER (WHERE status = 'DELIVERED')::int AS "deliveredParcels",
        count(*) FILTER (WHERE status = 'COMPLETED')::int AS "completedParcels",
        count(*) FILTER (WHERE status IN ('IN_TRANSIT', 'PICKED_UP', 'ARRIVED_AT_DESTINATION'))::int AS "inTransitParcels",
        count(*) FILTER (WHERE status ILIKE '%CANCELLED%')::int AS "cancelledParcels",
        count(*) FILTER (WHERE status ILIKE '%RETURN%')::int AS "returnedParcels",
        count(*) FILTER (WHERE status = 'DELIVERY_FAILED')::int AS "failedParcels",
        COALESCE(SUM(total_fare) FILTER (WHERE status IN ('DELIVERED', 'COMPLETED')), 0)::float8 AS "totalRevenue",
        COALESCE(SUM(driver_earnings) FILTER (WHERE status IN ('DELIVERED', 'COMPLETED')), 0)::float8 AS "totalDriverEarnings",
        (SELECT count(*)::int FROM parcel_disputes WHERE status = 'OPEN') AS "openDisputes"
      FROM parcels
    `;

    const result = await q1(statsQuery);
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/parcels/reports (Aggregated Analytics & Reports) ──
exports.getReports = async (req, res, next) => {
  try {
    const { dateRange = '7d', categoryId, dateFrom, dateTo } = req.query;

    const whereClauses = [];
    const params = [];

    if (dateFrom && dateTo) {
      params.push(dateFrom);
      const fromIdx = params.length;
      params.push(dateTo);
      const toIdx = params.length;
      whereClauses.push(`created_at >= $${fromIdx} AND created_at <= $${toIdx}`);
    } else if (dateRange === 'today') {
      whereClauses.push(`created_at >= CURRENT_DATE`);
    } else if (dateRange === '7d') {
      whereClauses.push(`created_at >= NOW() - INTERVAL '7 days'`);
    } else if (dateRange === '30d') {
      whereClauses.push(`created_at >= NOW() - INTERVAL '30 days'`);
    }

    if (categoryId) {
      params.push(categoryId);
      whereClauses.push(`category_id = $${params.length}`);
    }

    const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // 1. Summary Metrics
    const summaryQuery = `
      SELECT 
        count(*)::int AS "totalShipments",
        count(*) FILTER (WHERE status = 'DELIVERED')::int AS "deliveredCount",
        count(*) FILTER (WHERE status = 'COMPLETED')::int AS "completedCount",
        count(*) FILTER (WHERE status ILIKE '%CANCELLED%')::int AS "cancelledCount",
        count(*) FILTER (WHERE status = 'DELIVERY_FAILED')::int AS "failedCount",
        count(*) FILTER (WHERE status ILIKE '%RETURN%')::int AS "returnedCount",
        COALESCE(SUM(total_fare) FILTER (WHERE status IN ('DELIVERED', 'COMPLETED')), 0)::float8 AS "totalRevenue",
        COALESCE(SUM(driver_earnings) FILTER (WHERE status IN ('DELIVERED', 'COMPLETED')), 0)::float8 AS "totalDriverEarnings",
        COALESCE(SUM(platform_revenue) FILTER (WHERE status IN ('DELIVERED', 'COMPLETED')), 0)::float8 AS "totalPlatformRevenue",
        ROUND(COALESCE(AVG(EXTRACT(EPOCH FROM (actual_delivery_time - created_at))/60) FILTER (WHERE actual_delivery_time IS NOT NULL AND status IN ('DELIVERED', 'COMPLETED')), 0)::numeric, 1)::float8 AS "avgTransitMins"
      FROM parcels
      ${whereStr}
    `;

    // 2. Category Breakdown
    const categoryQuery = `
      SELECT 
        pc.id AS "categoryId",
        pc.name,
        pc.code,
        COALESCE(p_agg.volume, 0)::int AS "volume",
        COALESCE(p_agg.revenue, 0)::float8 AS "revenue"
      FROM parcel_categories pc
      LEFT JOIN (
        SELECT 
          category_id,
          count(*)::int AS volume,
          COALESCE(SUM(total_fare) FILTER (WHERE status IN ('DELIVERED', 'COMPLETED')), 0)::float8 AS revenue
        FROM parcels
        ${whereStr}
        GROUP BY category_id
      ) p_agg ON p_agg.category_id = pc.id
      ORDER BY volume DESC, pc.id ASC
    `;

    // 3. Dispute Metrics
    const disputeWhere = [];
    const disputeParams = [];
    if (dateFrom && dateTo) {
      disputeParams.push(dateFrom, dateTo);
      disputeWhere.push(`created_at >= $1 AND created_at <= $2`);
    } else if (dateRange === 'today') {
      disputeWhere.push(`created_at >= CURRENT_DATE`);
    } else if (dateRange === '7d') {
      disputeWhere.push(`created_at >= NOW() - INTERVAL '7 days'`);
    } else if (dateRange === '30d') {
      disputeWhere.push(`created_at >= NOW() - INTERVAL '30 days'`);
    }
    const disputeWhereStr = disputeWhere.length > 0 ? `WHERE ${disputeWhere.join(' AND ')}` : '';

    const disputesQuery = `
      SELECT 
        count(*)::int AS "totalDisputes",
        count(*) FILTER (WHERE status = 'OPEN')::int AS "openDisputes",
        count(*) FILTER (WHERE status = 'RESOLVED')::int AS "resolvedDisputes",
        COALESCE(SUM(claimed_amount), 0)::float8 AS "totalClaimedAmount",
        COALESCE(SUM(refund_amount), 0)::float8 AS "totalRefundAmount"
      FROM parcel_disputes
      ${disputeWhereStr}
    `;

    // 4. Transit time distribution slabs
    const transitQuery = `
      SELECT 
        count(*) FILTER (WHERE EXTRACT(EPOCH FROM (actual_delivery_time - created_at))/60 < 20)::int AS "< 20 mins",
        count(*) FILTER (WHERE EXTRACT(EPOCH FROM (actual_delivery_time - created_at))/60 >= 20 AND EXTRACT(EPOCH FROM (actual_delivery_time - created_at))/60 < 40)::int AS "20 - 40 mins",
        count(*) FILTER (WHERE EXTRACT(EPOCH FROM (actual_delivery_time - created_at))/60 >= 40 AND EXTRACT(EPOCH FROM (actual_delivery_time - created_at))/60 <= 60)::int AS "40 - 60 mins",
        count(*) FILTER (WHERE EXTRACT(EPOCH FROM (actual_delivery_time - created_at))/60 > 60)::int AS "> 60 mins"
      FROM parcels
      ${whereStr ? `${whereStr} AND` : 'WHERE'} status IN ('DELIVERED', 'COMPLETED') AND actual_delivery_time IS NOT NULL
    `;

    const [summaryRes, categoryRes, disputeRes, transitRes] = await Promise.all([
      q1(summaryQuery, params),
      query(categoryQuery, params),
      q1(disputesQuery, disputeParams),
      q1(transitQuery, params),
    ]);

    const summary = summaryRes || {
      totalShipments: 0,
      deliveredCount: 0,
      completedCount: 0,
      cancelledCount: 0,
      failedCount: 0,
      returnedCount: 0,
      totalRevenue: 0,
      totalDriverEarnings: 0,
      totalPlatformRevenue: 0,
      avgTransitMins: 0,
    };

    const totalDelivered = (summary.deliveredCount || 0) + (summary.completedCount || 0);
    const terminalDeliveries = totalDelivered + (summary.failedCount || 0) + (summary.returnedCount || 0);
    const onTimeSlaPercent = terminalDeliveries > 0
      ? Number(((totalDelivered / terminalDeliveries) * 100).toFixed(1))
      : null;

    const categoriesWithPct = categoryRes.rows.map((cat) => ({
      ...cat,
      percentage: summary.totalShipments > 0
        ? Number(((cat.volume / summary.totalShipments) * 100).toFixed(1))
        : 0,
    }));

    const tData = transitRes || {};
    const transitSlabs = [
      { label: '< 20 mins', count: tData['< 20 mins'] || 0, color: 'bg-emerald-500' },
      { label: '20 - 40 mins', count: tData['20 - 40 mins'] || 0, color: 'bg-teal-500' },
      { label: '40 - 60 mins', count: tData['40 - 60 mins'] || 0, color: 'bg-amber-500' },
      { label: '> 60 mins (Exception)', count: tData['> 60 mins'] || 0, color: 'bg-rose-500' },
    ].map((slab) => ({
      ...slab,
      pct: totalDelivered > 0 ? Number(((slab.count / totalDelivered) * 100).toFixed(1)) : 0,
    }));

    res.json({
      success: true,
      data: {
        summary: {
          ...summary,
          deliveredTotal: totalDelivered,
          onTimeSlaPercent,
        },
        categories: categoriesWithPct,
        disputes: disputeRes || { totalDisputes: 0, openDisputes: 0, resolvedDisputes: 0, totalClaimedAmount: 0, totalRefundAmount: 0 },
        transitSlabs,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/parcels/:id (Parcel Detail) ─────────────────────

module.exports = { getStats: exports.getStats, getReports: exports.getReports };
