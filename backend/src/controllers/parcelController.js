const { tx, query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { logActivity } = require('../middleware/auth');
const { broadcastToAdmins } = require('../config/socket');
const parcelStateMachine = require('../services/parcelStateMachine');
const parcelAssignmentService = require('../services/parcelAssignmentService');
const parcelOtpService = require('../services/parcelOtpService');
const parcelProofService = require('../services/parcelProofService');
const parcelPricingService = require('../services/parcelPricingService');
const parcelSettlementService = require('../services/parcelSettlementService');
const parcelDisputeService = require('../services/parcelDisputeService');
const { getDriverLocation } = require('../config/redis');
const { isValidCoordinate } = require('../utils/locationFreshness');

// ─── GET /api/parcels (List Parcels) ──────────────────────────
exports.listParcels = async (req, res, next) => {
  try {
    const {
      status,
      categoryId,
      driverId,
      senderPhone,
      receiverPhone,
      settlementStatus,
      search,
      dateFrom,
      dateTo,
      page = 1,
      limit = 20,
      sortBy = 'created_at',
      sortOrder = 'desc',
    } = req.query;

    const pagination = calculatePagination(page, limit);
    const whereClauses = [];
    const params = [];

    if (status) {
      if (status.includes(',')) {
        const statuses = status.split(',').map((s) => s.trim()).filter(Boolean);
        params.push(statuses);
        whereClauses.push(`p.status = ANY($${params.length}::varchar[])`);
      } else {
        params.push(status.trim());
        whereClauses.push(`p.status = $${params.length}`);
      }
    }

    if (categoryId) {
      params.push(parseInt(categoryId, 10));
      whereClauses.push(`p.category_id = $${params.length}`);
    }

    if (driverId) {
      params.push(parseInt(driverId, 10));
      whereClauses.push(`p.driver_id = $${params.length}`);
    }

    if (senderPhone) {
      params.push(`%${senderPhone.trim()}%`);
      whereClauses.push(`p.sender_phone ILIKE $${params.length}`);
    }

    if (receiverPhone) {
      params.push(`%${receiverPhone.trim()}%`);
      whereClauses.push(`p.receiver_phone ILIKE $${params.length}`);
    }

    if (settlementStatus) {
      params.push(settlementStatus);
      whereClauses.push(`p.settlement_status = $${params.length}`);
    }

    if (dateFrom) {
      params.push(dateFrom);
      whereClauses.push(`p.created_at >= $${params.length}`);
    }

    if (dateTo) {
      params.push(dateTo);
      whereClauses.push(`p.created_at <= $${params.length}`);
    }

    if (search) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      whereClauses.push(`(
        p.tracking_number ILIKE $${idx} OR
        p.sender_name ILIKE $${idx} OR
        p.receiver_name ILIKE $${idx} OR
        p.pickup_address ILIKE $${idx} OR
        p.drop_address ILIKE $${idx}
      )`);
    }

    const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Count total
    const countRes = await query(`SELECT count(*)::int AS total FROM parcels p ${whereStr}`, params);
    const total = countRes.rows[0].total;

    // Allowed sort columns
    const allowedSort = ['created_at', 'total_fare', 'distance_km', 'status', 'weight_kg'];
    const safeSort = allowedSort.includes(sortBy) ? sortBy : 'created_at';
    const safeOrder = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    params.push(pagination.limit);
    const limitIdx = params.length;
    params.push(pagination.offset);
    const offsetIdx = params.length;

    const dataQuery = `
      SELECT 
        p.id,
        p.tracking_number AS "trackingNumber",
        p.status,
        p.sender_id AS "senderId",
        p.sender_name AS "senderName",
        p.sender_phone AS "senderPhone",
        p.receiver_name AS "receiverName",
        p.receiver_phone AS "receiverPhone",
        p.driver_id AS "driverId",
        d.full_name AS "driverName",
        d.phone AS "driverPhone",
        p.category_id AS "categoryId",
        pc.name AS "categoryName",
        p.vehicle_type AS "vehicleType",
        p.pickup_address AS "pickupAddress",
        p.drop_address AS "dropAddress",
        p.distance_km::float8 AS "distanceKm",
        p.weight_kg::float8 AS "weightKg",
        p.number_of_packages AS "numberOfPackages",
        p.total_fare::float8 AS "totalFare",
        p.driver_earnings::float8 AS "driverEarnings",
        p.platform_revenue::float8 AS "platformRevenue",
        p.payment_method AS "paymentMethod",
        p.payment_status AS "paymentStatus",
        p.settlement_status AS "settlementStatus",
        p.created_at AS "createdAt",
        p.updated_at AS "updatedAt"
      FROM parcels p
      JOIN parcel_categories pc ON pc.id = p.category_id
      LEFT JOIN drivers d ON d.id = p.driver_id
      ${whereStr}
      ORDER BY p.${safeSort} ${safeOrder}
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const results = await query(dataQuery, params);
    res.json({
      success: true,
      data: results.rows,
      pagination: formatPaginationResponse(total, pagination.page, pagination.limit),
    });
  } catch (err) {
    next(err);
  }
};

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
exports.getParcel = async (req, res, next) => {
  try {
    const parcelId = req.params.id;

    const parcel = await q1(`
      SELECT 
        p.*,
        pc.name AS "categoryName",
        pc.code AS "categoryCode",
        pc.allowed_vehicle_types AS "allowedVehicleTypes",
        pc.requires_proof_of_delivery AS "requiresProofOfDelivery",
        pc.requires_pickup_otp AS "requiresPickupOtp",
        pc.requires_delivery_otp AS "requiresDeliveryOtp",
        d.full_name AS "driverName",
        d.phone AS "driverPhone",
        d.vehicle_type AS "driverVehicleType",
        d.rating::float8 AS "driverRating"
      FROM parcels p
      JOIN parcel_categories pc ON pc.id = p.category_id
      LEFT JOIN drivers d ON d.id = p.driver_id
      WHERE p.id = $1
    `, [parcelId]);

    if (!parcel) {
      throw new AppError(`Parcel #${parcelId} not found`, 404);
    }

    // Scrub secret OTP hashes from API responses
    delete parcel.pickup_otp_hash;
    delete parcel.delivery_otp_hash;
    delete parcel.pickupOtpHash;
    delete parcel.deliveryOtpHash;

    // Fetch child entities
    const [proofs, statusHistory, assignments, disputes] = await Promise.all([
      parcelProofService.getProofs(parcelId),
      query(`SELECT * FROM parcel_status_history WHERE parcel_id = $1 ORDER BY created_at ASC`, [parcelId]),
      query(`
        SELECT 
          a.*,
          d.full_name AS "driverName",
          d.phone AS "driverPhone"
        FROM parcel_driver_assignments a
        JOIN drivers d ON d.id = a.driver_id
        WHERE a.parcel_id = $1
        ORDER BY a.assigned_at DESC
      `, [parcelId]),
      query(`SELECT * FROM parcel_disputes WHERE parcel_id = $1 ORDER BY created_at DESC`, [parcelId]),
    ]);

    res.json({
      success: true,
      data: {
        ...parcel,
        proofs,
        statusHistory: statusHistory.rows,
        assignments: assignments.rows,
        disputes: disputes.rows,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels (Create New Parcel Order) ───────────────
exports.createParcel = async (req, res, next) => {
  try {
    const {
      senderId,
      senderName,
      senderPhone,
      senderEmail,
      receiverName,
      receiverPhone,
      receiverAlternatePhone,
      categoryId,
      vehicleType = 'Bike',
      pickupAddress,
      pickupLat,
      pickupLng,
      pickupInstructions,
      dropAddress,
      dropLat,
      dropLng,
      deliveryInstructions,
      distanceKm = 0,
      estimatedDurationMin = 0,
      weightKg = 1.0,
      numberOfPackages = 1,
      lengthCm = 30,
      widthCm = 20,
      heightCm = 15,
      packageDescription,
      specialHandlingInstructions,
      declaredValue = 0,
      paymentMethod = 'cash',
      requiresSpecialHandling = false,
      coinsRequested = 0,
      couponDiscount = 0,
    } = req.body;

    // Validate category exists and is active
    const category = await q1('SELECT * FROM parcel_categories WHERE id = $1 AND is_active = TRUE', [categoryId]);
    if (!category) {
      throw new AppError(`Active parcel category #${categoryId} not found`, 404);
    }

    // Verify physical limitations
    if (Number(weightKg) > Number(category.maxWeightKg)) {
      throw new AppError(`Weight ${weightKg}kg exceeds maximum permitted weight of ${category.maxWeightKg}kg for category "${category.name}".`, 400);
    }

    // Calculate fare and generate immutable pricing snapshot
    const fareDetails = await parcelPricingService.calculateParcelFare({
      categoryId,
      vehicleType,
      region: 'Delhi NCR',
      distanceKm,
      weightKg,
      coinsRequested,
      couponDiscount,
      requiresSpecialHandling,
    });

    const trackingNumber = `PK-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newParcel = await tx(async (client) => {
      // 1. Insert core parcel entity
      const p = await client.q1(`
        INSERT INTO parcels (
          tracking_number,
          sender_id,
          sender_name,
          sender_phone,
          sender_email,
          receiver_name,
          receiver_phone,
          receiver_alternate_phone,
          category_id,
          vehicle_type,
          pickup_address,
          pickup_lat,
          pickup_lng,
          pickup_instructions,
          drop_address,
          drop_lat,
          drop_lng,
          delivery_instructions,
          distance_km,
          estimated_duration_min,
          weight_kg,
          number_of_packages,
          length_cm,
          width_cm,
          height_cm,
          package_description,
          special_handling_instructions,
          declared_value,
          pricing_region,
          pricing_snapshot,
          base_fare,
          distance_fare,
          weight_fare,
          platform_fee,
          waiting_fee,
          peak_charge,
          discount_amount,
          coins_redeemed,
          coins_discount,
          cancellation_fee,
          return_fee,
          total_fare,
          driver_earnings,
          platform_revenue,
          payment_method,
          payment_status,
          settlement_status,
          status,
          created_at,
          updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
          $31, $32, $33, $34, $35, $36, $37, $38, $39, $40,
          $41, $42, $43, $44, $45, 'pending', 'unsettled', 'BOOKED', NOW(), NOW()
        )
        RETURNING *
      `, [
        trackingNumber,
        senderId ? parseInt(senderId, 10) : null,
        senderName.trim(),
        senderPhone.trim(),
        senderEmail || null,
        receiverName.trim(),
        receiverPhone.trim(),
        receiverAlternatePhone || null,
        categoryId,
        vehicleType,
        pickupAddress.trim(),
        pickupLat,
        pickupLng,
        pickupInstructions || null,
        dropAddress.trim(),
        dropLat,
        dropLng,
        deliveryInstructions || null,
        distanceKm,
        estimatedDurationMin,
        weightKg,
        numberOfPackages,
        lengthCm,
        widthCm,
        heightCm,
        packageDescription || null,
        specialHandlingInstructions || null,
        declaredValue,
        fareDetails.pricingRegion,
        JSON.stringify(fareDetails.pricingSnapshot),
        fareDetails.baseFare,
        fareDetails.distanceFare,
        fareDetails.weightFare,
        fareDetails.platformFee,
        fareDetails.waitingFee,
        fareDetails.peakCharge,
        fareDetails.discountAmount,
        fareDetails.coinsRedeemed,
        fareDetails.coinsDiscount,
        fareDetails.cancellationFee,
        fareDetails.returnFee,
        fareDetails.totalFare,
        fareDetails.driverEarnings,
        fareDetails.platformRevenue,
        paymentMethod,
      ]);

      // 2. Provision initial pickup and delivery OTP hashes
      await parcelOtpService.createOtp(p.id, 'pickup', 60, client);
      await parcelOtpService.createOtp(p.id, 'delivery', 180, client);

      // 3. Record initial status history
      await client.query(`
        INSERT INTO parcel_status_history (
          parcel_id, from_status, to_status, actor_type, actor_id, remarks
        ) VALUES ($1, NULL, 'BOOKED', 'admin', $2, 'Parcel booking created')
      `, [p.id, req.admin?.id ? String(req.admin.id) : null]);

      return p;
    });

    logActivity(req, 'parcel_created', { parcelId: newParcel.id, trackingNumber });
    broadcastToAdmins('parcel:created', { parcelId: newParcel.id, trackingNumber });

    res.status(201).json({
      success: true,
      message: 'Parcel order created successfully.',
      data: newParcel,
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/parcels/:id/eligible-drivers ────────────────────
exports.getEligibleDrivers = async (req, res, next) => {
  try {
    const drivers = await parcelAssignmentService.findEligibleDrivers(req.params.id);
    res.json({
      success: true,
      data: drivers,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/assign ─────────────────────────────
exports.assignDriver = async (req, res, next) => {
  try {
    const { driverId, remarks } = req.body;
    const result = await parcelAssignmentService.assignDriver(req.params.id, driverId, {
      assignedByType: 'admin',
      assignedById: req.admin?.id,
      remarks,
    });

    logActivity(req, 'parcel_driver_assigned', { parcelId: req.params.id, driverId });
    res.json({
      success: true,
      message: 'Driver assigned successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/reassign ───────────────────────────
exports.reassignDriver = async (req, res, next) => {
  try {
    const { driverId, reason } = req.body;
    const result = await parcelAssignmentService.assignDriver(req.params.id, driverId, {
      assignedByType: 'admin',
      assignedById: req.admin?.id,
      remarks: `Reassigned: ${reason || 'Admin manual override'}`,
    });

    logActivity(req, 'parcel_driver_reassigned', { parcelId: req.params.id, newDriverId: driverId, reason });
    res.json({
      success: true,
      message: 'Parcel reassigned successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/status (Manual Status Transition) ──
exports.changeStatus = async (req, res, next) => {
  try {
    const { toStatus, remarks, cancellationReason, failureReason } = req.body;

    const updated = await parcelStateMachine.transition(req.params.id, toStatus, {
      actorType: 'admin',
      actorId: req.admin?.id,
      remarks,
      cancellationReason,
      failureReason,
    });

    logActivity(req, 'parcel_status_changed', { parcelId: req.params.id, toStatus, remarks });
    res.json({
      success: true,
      message: `Parcel status updated to ${toStatus}.`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/assignment-response ────────────────
exports.respondToAssignment = async (req, res, next) => {
  try {
    const { driverId, decision, reason } = req.body;
    const result = await parcelAssignmentService.respondToAssignment(req.params.id, driverId, decision, reason);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/verify-pickup (Verify Pickup OTP) ──
exports.verifyPickup = async (req, res, next) => {
  try {
    const { otp, latitude, longitude } = req.body;
    const result = await parcelOtpService.verifyOtp(req.params.id, 'pickup', otp, {
      actorType: req.admin ? 'admin' : 'driver',
      actorId: req.admin?.id || req.body.driverId,
      latitude,
      longitude,
    });

    res.json({
      success: true,
      message: 'Pickup OTP verified successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/verify-delivery (Verify Delivery OTP) ─
exports.verifyDelivery = async (req, res, next) => {
  try {
    const { otp, latitude, longitude } = req.body;
    const result = await parcelOtpService.verifyOtp(req.params.id, 'delivery', otp, {
      actorType: req.admin ? 'admin' : 'driver',
      actorId: req.admin?.id || req.body.driverId,
      latitude,
      longitude,
    });

    res.json({
      success: true,
      message: 'Delivery OTP verified successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/proofs (Add Delivery Proof) ────────
exports.addProof = async (req, res, next) => {
  try {
    const { proofType, storageUrl, metadata } = req.body;
    const file = req.file;

    const proof = await parcelProofService.addProof(req.params.id, {
      proofType,
      file,
      storageUrl,
      metadata: metadata ? (typeof metadata === 'string' ? JSON.parse(metadata) : metadata) : null,
      verifiedByType: req.admin ? 'admin' : 'driver',
      verifiedById: req.admin?.id || req.body.driverId,
    });

    res.status(201).json({
      success: true,
      message: 'Proof recorded successfully.',
      data: proof,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/cancel (Cancel Parcel) ─────────────
exports.cancelParcel = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const updated = await parcelStateMachine.transition(req.params.id, 'ADMIN_CANCELLED', {
      actorType: 'admin',
      actorId: req.admin?.id,
      cancellationReason: reason || 'Cancelled by admin',
    });

    logActivity(req, 'parcel_cancelled', { parcelId: req.params.id, reason });
    res.json({
      success: true,
      message: 'Parcel cancelled successfully.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/fail (Delivery Failure) ────────────
exports.markFailed = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const updated = await parcelStateMachine.transition(req.params.id, 'DELIVERY_FAILED', {
      actorType: req.admin ? 'admin' : 'driver',
      actorId: req.admin?.id || req.body.driverId,
      failureReason: reason || 'Recipient unavailable',
    });

    res.json({
      success: true,
      message: 'Parcel marked as delivery failed.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/return (Initiate Return) ───────────
exports.initiateReturn = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const updated = await parcelStateMachine.transition(req.params.id, 'RETURN_REQUIRED', {
      actorType: 'admin',
      actorId: req.admin?.id,
      remarks: reason || 'Return initiated',
    });

    logActivity(req, 'parcel_return_initiated', { parcelId: req.params.id, reason });
    res.json({
      success: true,
      message: 'Return workflow initiated.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/settle (Financial Settlement) ──────
exports.settleParcel = async (req, res, next) => {
  try {
    const result = await parcelSettlementService.settleParcel(req.params.id);
    logActivity(req, 'parcel_settled', { parcelId: req.params.id, result });
    res.json({
      success: true,
      message: 'Parcel settled successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/parcels/:id/retry-settlement ───────────────────
exports.retrySettlement = async (req, res, next) => {
  try {
    const result = await parcelSettlementService.retrySettlement(req.params.id);
    logActivity(req, 'parcel_settlement_retried', { parcelId: req.params.id });
    res.json({
      success: true,
      message: 'Settlement retried successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/parcels/:id/tracking (Realtime GPS Tracking) ────
exports.getTracking = async (req, res, next) => {
  try {
    const parcel = await q1(`
      SELECT 
        p.id, p.tracking_number AS "trackingNumber", p.status,
        p.pickup_address AS "pickupAddress", p.pickup_lat AS "pickupLat", p.pickup_lng AS "pickupLng",
        p.drop_address AS "dropAddress", p.drop_lat AS "dropLat", p.drop_lng AS "dropLng",
        p.driver_id AS "driverId",
        d.full_name AS "driverName", d.phone AS "driverPhone",
        dl.latitude::float8 AS "currentLat", dl.longitude::float8 AS "currentLng",
        dl.updated_at AS "locationUpdatedAt"
      FROM parcels p
      LEFT JOIN drivers d ON d.id = p.driver_id
      LEFT JOIN driver_locations dl ON dl.driver_id = p.driver_id
      WHERE p.id = $1
    `, [req.params.id]);

    if (!parcel) {
      throw new AppError(`Parcel #${req.params.id} not found`, 404);
    }

    if (parcel.driverId) {
      const liveLocation = await getDriverLocation(parcel.driverId);
      const databaseTimestamp = parcel.locationUpdatedAt
        ? new Date(parcel.locationUpdatedAt).getTime()
        : 0;
      const liveTimestamp = liveLocation?.timestamp || 0;

      if (liveLocation && liveTimestamp >= databaseTimestamp) {
        parcel.currentLat = Number(liveLocation.lat);
        parcel.currentLng = Number(liveLocation.lng);
        parcel.locationUpdatedAt = new Date(liveTimestamp);
        parcel.locationSource = 'live';
      } else if (parcel.locationUpdatedAt) {
        parcel.locationSource = 'database';
      }
    }

    res.json({
      success: true,
      data: parcel,
    });
  } catch (err) {
    next(err);
  }
};

// ─── Categories Management ────────────────────────────────────
exports.getCategories = async (req, res, next) => {
  try {
    const result = await query(`SELECT * FROM parcel_categories ORDER BY id ASC`);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
};

exports.updateCategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { maxWeightKg, allowedVehicleTypes, requiresProofOfDelivery, requiresPickupOtp, requiresDeliveryOtp, isActive } = req.body;

    const updated = await q1(`
      UPDATE parcel_categories
      SET 
        max_weight_kg = COALESCE($1, max_weight_kg),
        allowed_vehicle_types = COALESCE($2, allowed_vehicle_types),
        requires_proof_of_delivery = COALESCE($3, requires_proof_of_delivery),
        requires_pickup_otp = COALESCE($4, requires_pickup_otp),
        requires_delivery_otp = COALESCE($5, requires_delivery_otp),
        is_active = COALESCE($6, is_active),
        updated_at = NOW()
      WHERE id = $7
      RETURNING *
    `, [maxWeightKg, allowedVehicleTypes, requiresProofOfDelivery, requiresPickupOtp, requiresDeliveryOtp, isActive, id]);

    if (!updated) throw new AppError(`Category #${id} not found`, 404);

    logActivity(req, 'parcel_category_updated', { categoryId: id });
    res.json({ success: true, message: 'Category updated', data: updated });
  } catch (err) {
    next(err);
  }
};

// ─── Pricing Rules Management ─────────────────────────────────
exports.getPricingRules = async (req, res, next) => {
  try {
    const result = await query(`
      SELECT 
        pr.*,
        pc.name AS "categoryName",
        pc.code AS "categoryCode"
      FROM parcel_pricing_rules pr
      JOIN parcel_categories pc ON pc.id = pr.category_id
      ORDER BY pr.category_id ASC, pr.vehicle_type ASC
    `);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
};

exports.updatePricingRule = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      baseFare,
      baseDistanceKm,
      perKmRate,
      baseWeightKg,
      perKgRate,
      platformFee,
      waitingChargePerMin,
      peakMultiplier,
      cancellationFee,
      returnFeePercent,
      isActive,
    } = req.body;

    const updated = await q1(`
      UPDATE parcel_pricing_rules
      SET 
        base_fare = COALESCE($1, base_fare),
        base_distance_km = COALESCE($2, base_distance_km),
        per_km_rate = COALESCE($3, per_km_rate),
        base_weight_kg = COALESCE($4, base_weight_kg),
        per_kg_rate = COALESCE($5, per_kg_rate),
        platform_fee = COALESCE($6, platform_fee),
        waiting_charge_per_min = COALESCE($7, waiting_charge_per_min),
        peak_multiplier = COALESCE($8, peak_multiplier),
        cancellation_fee = COALESCE($9, cancellation_fee),
        return_fee_percent = COALESCE($10, return_fee_percent),
        is_active = COALESCE($11, is_active),
        updated_at = NOW()
      WHERE id = $12
      RETURNING *
    `, [
      baseFare, baseDistanceKm, perKmRate, baseWeightKg, perKgRate,
      platformFee, waitingChargePerMin, peakMultiplier, cancellationFee, returnFeePercent,
      isActive, id,
    ]);

    if (!updated) throw new AppError(`Pricing rule #${id} not found`, 404);

    logActivity(req, 'parcel_pricing_updated', { ruleId: id });
    res.json({ success: true, message: 'Pricing rule updated', data: updated });
  } catch (err) {
    next(err);
  }
};

// ─── Prohibited Restrictions Management ───────────────────────
exports.getRestrictions = async (req, res, next) => {
  try {
    const result = await query(`
      SELECT 
        r.*,
        COALESCE(pc.name, INITCAP(REPLACE(r.category, '_', ' '))) AS "categoryName",
        COALESCE(pc.code, r.category) AS "categoryCode"
      FROM parcel_restrictions r
      LEFT JOIN parcel_categories pc ON pc.code = r.category
      WHERE r.is_active = TRUE 
      ORDER BY r.id ASC
    `);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
};

// ─── Disputes Management ──────────────────────────────────────
exports.listDisputes = async (req, res, next) => {
  try {
    const { rows, pagination } = await parcelDisputeService.listDisputes(req.query);
    res.json({ success: true, data: rows, pagination });
  } catch (err) {
    next(err);
  }
};

exports.createDispute = async (req, res, next) => {
  try {
    const dispute = await parcelDisputeService.createDispute(req.params.id, req.body);
    logActivity(req, 'parcel_dispute_created', { parcelId: req.params.id, disputeId: dispute.id });
    res.status(201).json({ success: true, message: 'Dispute recorded', data: dispute });
  } catch (err) {
    next(err);
  }
};

exports.updateDispute = async (req, res, next) => {
  try {
    const updated = await parcelDisputeService.updateDispute(req.params.disputeId, req.body, req.admin);
    logActivity(req, 'parcel_dispute_updated', { disputeId: req.params.disputeId, status: updated.status });
    res.json({ success: true, message: 'Dispute updated', data: updated });
  } catch (err) {
    next(err);
  }
};
