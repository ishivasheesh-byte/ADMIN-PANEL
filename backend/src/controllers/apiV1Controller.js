const { query, q1 } = require('../config/pg');
const redis = require('../config/redis');
const { AppError } = require('../middleware/errorHandler');
const { logActivity } = require('../middleware/auth');
const {
  broadcastDriverLocationUpdated,
  broadcastRideSosTriggered,
  broadcastRideEtaUpdated,
} = require('../config/socket');
const { evaluateDriverLocation } = require('../utils/locationFreshness');
const { haversineDistanceMeters } = require('../services/aiMonitoring/geometryUtils');
const { computeRideHealth } = require('../services/aiMonitoring/rideHealthEngine');
const alertService = require('../services/aiMonitoring/alertService');
const { processLocationUpdate, processEtaCheck } = require('../services/aiMonitoring/anomalyEngine');
const mapsService = require('../services/mapsService');
const goBackendClient = require('../services/goBackend/client');

// Operational active statuses: strictly assigned and in-flight rides
const OPERATIONAL_ACTIVE_STATUSES = [
  'driver_assigned',
  'driver_arriving',
  'arrived_pickup',
  'waiting_for_otp',
  'accepted',
  'in_progress',
];

// Helper to format consistent v1 envelope
function v1Response(res, data = {}, message = 'Operation successful', statusCode = 200, req = null) {
  return res.status(statusCode).json({
    success: true,
    data,
    message,
    requestId: req?.id || req?.headers?.['x-request-id'] || 'req-v1',
  });
}

function v1Error(res, code, message, details = {}, statusCode = 400, req = null) {
  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      details,
    },
    requestId: req?.id || req?.headers?.['x-request-id'] || 'req-v1',
  });
}

// ─── 1. GET /api/v1/rides/active ──────────────────────────────────
exports.getActiveRides = async (req, res, next) => {
  try {
    const { status, vehicleType, search, includePreDispatch } = req.query;

    let targetStatuses = [...OPERATIONAL_ACTIVE_STATUSES];
    if (includePreDispatch === 'true') {
      targetStatuses = ['requested', 'searching', ...OPERATIONAL_ACTIVE_STATUSES];
    }

    if (status && status !== 'all') {
      const normalized = status.trim().toLowerCase();
      if (['requested', 'searching', ...OPERATIONAL_ACTIVE_STATUSES].includes(normalized)) {
        targetStatuses = [normalized];
      }
    }

    const where = [`r.status IN (${targetStatuses.map((_, i) => `$${i + 1}`).join(', ')})`];
    const params = [...targetStatuses];

    if (vehicleType) {
      params.push(vehicleType.trim());
      where.push(`LOWER(COALESCE(v.vehicle_type, r.vehicle_type)) = LOWER($${params.length})`);
    }

    if (search) {
      params.push(`%${search.trim()}%`);
      const i = params.length;
      where.push(`(r.pickup_address ILIKE $${i} OR r.drop_address ILIKE $${i} OR r.id::text = $${i}
        OR c.full_name ILIKE $${i} OR c.phone ILIKE $${i}
        OR d.full_name ILIKE $${i} OR d.phone ILIKE $${i} OR CONCAT('RK-', LPAD(r.id::text, 4, '0')) ILIKE $${i})`);
    }

    const sql = `
      SELECT 
        r.id,
        CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
        r.status,
        r.pickup_address AS "pickupAddress",
        r.pickup_lat AS "pickupLat",
        r.pickup_lng AS "pickupLng",
        r.drop_address AS "dropAddress",
        r.drop_lat AS "dropLat",
        r.drop_lng AS "dropLng",
        r.vehicle_type AS "vehicleType",
        r.distance_km AS "distanceKm",
        r.estimated_fare AS "estimatedFare",
        r.driver_earnings AS "driverEarnings",
        r.payment_method AS "paymentMethod",
        r.pickup_otp AS "pickupOtp",
        r.planned_polyline AS "plannedPolyline",
        r.eta_seconds AS "etaSeconds",
        r.risk_score AS "riskScore",
        r.anomaly_flags AS "anomalyFlags",
        r.started_at AS "startedAt",
        r.created_at AS "createdAt",
        r.updated_at AS "updatedAt",
        c.id AS "customerId",
        c.full_name AS "customerName",
        c.phone AS "customerPhone",
        c.gender AS "customerGender",
        d.id AS "driverId",
        d.full_name AS "driverName",
        d.phone AS "driverPhone",
        COALESCE(d.rating, 5.00)::float8 AS "driverRating",
        CASE WHEN NOT COALESCE(d.is_active, TRUE) THEN 'suspended'
             WHEN COALESCE(d.is_online, FALSE) THEN 'online' ELSE 'offline' END AS "driverStatus",
        v.plate_number AS "vehiclePlate",
        v.model AS "vehicleModel",
        v.vehicle_type AS "vehicleVehicleType"
      FROM rides r
      LEFT JOIN users c ON c.phone = r.customer_phone
      LEFT JOIN drivers d ON d.id = r.driver_id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE ${where.join(' AND ')}
      ORDER BY r.created_at DESC
    `;

    const { rows } = await query(sql, params);
    if (!rows.length) {
      return v1Response(res, [], 'No active operational rides found', 200, req);
    }

    const rideIds = rows.map((r) => r.id);
    const driverIds = rows.map((r) => r.driverId).filter(Boolean);

    // Fetch live driver locations from Redis/Postgres
    const locRows = driverIds.length
      ? await query(`
          SELECT driver_id AS "driverId", latitude AS "lat", longitude AS "lng", updated_at AS "recordedAt"
          FROM driver_locations WHERE driver_id = ANY($1::int[])
        `, [driverIds])
      : { rows: [] };
    const locByDriver = new Map(locRows.rows.map((l) => [l.driverId, l]));

    // Fetch active AI safety alerts for these rides
    const alertsRes = await query(`
      SELECT * FROM ai_safety_alerts 
      WHERE ride_id = ANY($1::int[]) AND status != 'resolved'
      ORDER BY created_at DESC
    `, [rideIds]);
    const alertsByRide = new Map();
    for (const alert of alertsRes.rows) {
      const list = alertsByRide.get(alert.ride_id) || [];
      list.push(alert);
      alertsByRide.set(alert.ride_id, list);
    }

    // Fetch active SOS for these rides
    const sosRes = await query(`
      SELECT * FROM sos_events 
      WHERE ride_id = ANY($1::int[]) AND status = 'active'
    `, [rideIds]);
    const sosByRide = new Map();
    for (const s of sosRes.rows) {
      const list = sosByRide.get(s.ride_id) || [];
      list.push(s);
      sosByRide.set(s.ride_id, list);
    }

    // Transform each active ride into standardized contract
    const data = rows.map((r) => {
      const rawLoc = locByDriver.get(r.driverId) || null;
      const locEval = evaluateDriverLocation(rawLoc, r.pickupLat, r.pickupLng, r.dropLat, r.dropLng);
      const activeAlerts = alertsByRide.get(r.id) || [];
      const activeSos = sosByRide.get(r.id) || [];

      // Compute ride health objectively
      const health = computeRideHealth({
        activeAlerts,
        gpsEvaluation: locEval,
        hasSos: activeSos.length > 0,
      });

      // Calculate distance remaining if live location is available
      let remainingMeters = null;
      if (locEval.liveLocation && r.dropLat && r.dropLng) {
        remainingMeters = Math.round(
          haversineDistanceMeters(
            locEval.liveLocation.lat,
            locEval.liveLocation.lng,
            Number(r.dropLat),
            Number(r.dropLng)
          )
        );
      }

      const etaSeconds = r.etaSeconds || (remainingMeters ? Math.round(remainingMeters / 8.33) : null);

      return {
        id: r.id,
        rideNumber: r.rideNumber,
        status: r.status,
        driver: r.driverId ? {
          id: r.driverId,
          name: r.driverName,
          phone: r.driverPhone,
          status: r.driverStatus,
          avgRating: r.driverRating,
        } : null,
        vehicle: {
          plateNumber: r.vehiclePlate || null,
          model: r.vehicleModel || null,
          vehicleType: r.vehicleVehicleType || r.vehicleType || null,
        },
        customer: {
          id: r.customerId,
          name: r.customerName,
          phone: r.customerPhone,
          gender: r.customerGender,
        },
        pickup: {
          lat: r.pickupLat ? Number(r.pickupLat) : null,
          lng: r.pickupLng ? Number(r.pickupLng) : null,
          address: r.pickupAddress,
        },
        destination: {
          lat: r.dropLat ? Number(r.dropLat) : null,
          lng: r.dropLng ? Number(r.dropLng) : null,
          address: r.dropAddress,
        },
        currentLocation: locEval.liveLocation ? {
          lat: locEval.liveLocation.lat,
          lng: locEval.liveLocation.lng,
          accuracy: locEval.liveLocation.accuracy || null,
          speed: locEval.liveLocation.speed || 0,
          heading: locEval.liveLocation.heading || null,
          timestamp: locEval.liveLocation.timestamp,
          isStale: locEval.isStale,
          status: locEval.locationStatus,
        } : null,
        eta: {
          seconds: etaSeconds,
          minutes: etaSeconds ? Math.round(etaSeconds / 60) : null,
          distanceMeters: remainingMeters,
          distanceKm: remainingMeters ? +(remainingMeters / 1000).toFixed(2) : null,
        },
        health,
        activeAlerts: activeAlerts.map((a) => ({
          id: a.id,
          type: a.type,
          severity: a.severity,
          title: a.title,
          description: a.description,
          explanation: a.explanation,
          recommendedAction: a.recommended_action,
          status: a.status,
          createdAt: a.created_at,
        })),
        hasActiveSos: activeSos.length > 0,
        plannedPolyline: r.plannedPolyline || null,
        startedAt: r.startedAt || null,
        createdAt: r.createdAt,
      };
    });

    return v1Response(res, data, 'Active operational rides retrieved', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 2. GET /api/v1/rides/:rideId ─────────────────────────────────
exports.getRideOperationsDetail = async (req, res, next) => {
  try {
    const rideId = parseInt(req.params.rideId, 10);
    if (isNaN(rideId)) {
      return v1Error(res, 'INVALID_RIDE_ID', 'Ride ID must be a valid integer', {}, 400, req);
    }

    const r = await q1(`
      SELECT 
        r.*,
        CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
        c.id AS "customerId", c.full_name AS "customerName", c.phone AS "customerPhone", c.gender AS "customerGender",
        d.id AS "driverId", d.full_name AS "driverName", d.phone AS "driverPhone", COALESCE(d.rating, 5.00)::float8 AS "driverRating",
        CASE WHEN NOT COALESCE(d.is_active, TRUE) THEN 'suspended'
             WHEN COALESCE(d.is_online, FALSE) THEN 'online' ELSE 'offline' END AS "driverStatus",
        v.plate_number AS "vehiclePlate", v.model AS "vehicleModel", v.vehicle_type AS "vehicleVehicleType"
      FROM rides r
      LEFT JOIN users c ON c.phone = r.customer_phone
      LEFT JOIN drivers d ON d.id = r.driver_id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE r.id = $1
    `, [rideId]);

    if (!r) {
      return v1Error(res, 'NOT_FOUND', 'Ride not found', { rideId }, 404, req);
    }

    // 1. Live location
    const rawLoc = r.driverId
      ? await q1(`SELECT latitude AS "lat", longitude AS "lng", updated_at AS "recordedAt" FROM driver_locations WHERE driver_id = $1`, [r.driverId])
      : null;
    const locEval = evaluateDriverLocation(rawLoc, r.pickup_lat, r.pickup_lng, r.drop_lat, r.drop_lng);

    // 2. Traveled breadcrumbs from ride_locations
    const breadcrumbsRes = await query(`
      SELECT lat, lng, speed, heading, recorded_at AS "recordedAt"
      FROM ride_locations
      WHERE ride_id = $1
      ORDER BY recorded_at ASC
      LIMIT 500
    `, [String(rideId)]);

    // 3. Alerts for this ride
    const alertsRes = await query(`
      SELECT * FROM ai_safety_alerts
      WHERE ride_id = $1
      ORDER BY created_at DESC
    `, [rideId]);

    // 4. Timeline: state transitions from ride_events
    const eventsRes = await query(`
      SELECT id, from_status AS "fromStatus", to_status AS "toStatus", triggered_by AS "triggeredBy",
        triggered_by_id AS "triggeredById", metadata, created_at AS "createdAt"
      FROM ride_events
      WHERE ride_id = $1
      ORDER BY created_at ASC
    `, [String(rideId)]);

    // 5. Operator audit history from admin_activity_logs
    const auditRes = await query(`
      SELECT a.id, a.action, a.resource, a.details, a.ip_address AS "ipAddress", a.created_at AS "createdAt",
        adm.name AS "operatorName", adm.email AS "operatorEmail"
      FROM admin_activity_logs a
      LEFT JOIN admins adm ON adm.id = a.admin_id
      WHERE a.resource = 'rides' AND a.resource_id = $1
         OR a.resource = 'ai_safety_alerts' AND a.resource_id IN (
           SELECT id::text FROM ai_safety_alerts WHERE ride_id = $2
         )
         OR a.resource = 'sos_events' AND a.resource_id IN (
           SELECT id::text FROM sos_events WHERE ride_id = $2
         )
      ORDER BY a.created_at DESC
      LIMIT 50
    `, [String(rideId), rideId]);

    // 6. SOS incidents
    const sosRes = await query(`
      SELECT * FROM sos_events WHERE ride_id = $1 ORDER BY created_at DESC
    `, [rideId]);

    // Planned Route & Polyline
    let plannedPolyline = r.planned_polyline;
    if (!plannedPolyline && r.pickup_lat && r.pickup_lng && r.drop_lat && r.drop_lng) {
      try {
        const routeRes = await mapsService.getRoute(
          { lat: Number(r.pickup_lat), lng: Number(r.pickup_lng) },
          { lat: Number(r.drop_lat), lng: Number(r.drop_lng) }
        );
        if (routeRes?.status === 'OK' && routeRes.polyline) {
          plannedPolyline = routeRes.polyline;
          // Store in rides table for future fast reuse without recalculation
          await query(`UPDATE rides SET planned_polyline = $1, eta_seconds = $2 WHERE id = $3`, [
            plannedPolyline,
            routeRes.durationMinutes ? routeRes.durationMinutes * 60 : null,
            rideId,
          ]);
        }
      } catch (rErr) {
        console.warn('[apiV1] Could not fetch route in getRideOperationsDetail:', rErr.message);
      }
    }

    const activeAlerts = alertsRes.rows.filter((a) => a.status !== 'resolved');
    const health = computeRideHealth({
      activeAlerts,
      gpsEvaluation: locEval,
      hasSos: sosRes.rows.some((s) => s.status === 'active'),
    });

    // Compute distance remaining
    let remainingMeters = null;
    if (locEval.liveLocation && r.drop_lat && r.drop_lng) {
      remainingMeters = Math.round(
        haversineDistanceMeters(
          locEval.liveLocation.lat,
          locEval.liveLocation.lng,
          Number(r.drop_lat),
          Number(r.drop_lng)
        )
      );
    }
    const etaSeconds = r.eta_seconds || (remainingMeters ? Math.round(remainingMeters / 8.33) : null);

    const data = {
      id: r.id,
      rideNumber: r.rideNumber,
      status: r.status,
      driver: r.driverId ? {
        id: r.driverId,
        name: r.driverName,
        phone: r.driverPhone,
        status: r.driverStatus,
        avgRating: r.driverRating,
      } : null,
      vehicle: {
        plateNumber: r.vehiclePlate || null,
        model: r.vehicleModel || null,
        vehicleType: r.vehicleVehicleType || r.vehicle_type || null,
      },
      customer: {
        id: r.customerId,
        name: r.customerName,
        phone: r.customerPhone,
        gender: r.customerGender,
      },
      pickup: {
        lat: r.pickup_lat ? Number(r.pickup_lat) : null,
        lng: r.pickup_lng ? Number(r.pickup_lng) : null,
        address: r.pickup_address,
      },
      destination: {
        lat: r.drop_lat ? Number(r.drop_lat) : null,
        lng: r.drop_lng ? Number(r.drop_lng) : null,
        address: r.drop_address,
      },
      currentLocation: locEval.liveLocation ? {
        lat: locEval.liveLocation.lat,
        lng: locEval.liveLocation.lng,
        accuracy: locEval.liveLocation.accuracy || null,
        speed: locEval.liveLocation.speed || 0,
        heading: locEval.liveLocation.heading || null,
        timestamp: locEval.liveLocation.timestamp,
        isStale: locEval.isStale,
        status: locEval.locationStatus,
      } : null,
      route: {
        plannedPolyline,
        distanceKm: r.distance_km ? Number(r.distance_km) : null,
        breadcrumbs: breadcrumbsRes.rows,
      },
      eta: {
        seconds: etaSeconds,
        minutes: etaSeconds ? Math.round(etaSeconds / 60) : null,
        distanceMeters: remainingMeters,
        distanceKm: remainingMeters ? +(remainingMeters / 1000).toFixed(2) : null,
      },
      health,
      alerts: alertsRes.rows.map((a) => ({
        id: a.id,
        type: a.type,
        severity: a.severity,
        title: a.title,
        description: a.description,
        explanation: a.explanation,
        recommendedAction: a.recommended_action,
        evidence: a.evidence,
        confidence: Number(a.confidence),
        status: a.status,
        acknowledgedAt: a.acknowledged_at,
        acknowledgedBy: a.acknowledged_by,
        resolvedAt: a.resolved_at,
        resolvedBy: a.resolved_by,
        createdAt: a.created_at,
      })),
      sosEvents: sosRes.rows,
      timeline: eventsRes.rows.map((e) => ({
        id: e.id,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        triggeredBy: e.triggeredBy,
        timestamp: e.createdAt,
        metadata: e.metadata,
      })),
      auditHistory: auditRes.rows.map((a) => ({
        id: a.id,
        action: a.action,
        resource: a.resource,
        operatorName: a.operatorName || 'System',
        operatorEmail: a.operatorEmail || null,
        details: a.details,
        timestamp: a.createdAt,
      })),
      fareEstimate: r.estimated_fare ? Number(r.estimated_fare) : null,
      driverEarnings: r.driver_earnings ? Number(r.driver_earnings) : null,
      paymentMethod: r.payment_method,
      pickupOtp: r.pickup_otp,
      startedAt: r.started_at,
      completedAt: r.completed_at,
      createdAt: r.created_at,
    };

    return v1Response(res, data, 'Ride operations detail retrieved', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 3. POST /api/v1/drivers/:driverId/location ───────────────────
exports.ingestDriverLocation = async (req, res, next) => {
  try {
    const driverId = parseInt(req.params.driverId, 10);
    const { lat, lng, accuracy, speed, heading, timestamp, rideId } = req.body;

    if (isNaN(driverId)) {
      return v1Error(res, 'INVALID_DRIVER_ID', 'driverId must be an integer', {}, 400, req);
    }
    if (lat == null || lng == null) {
      return v1Error(res, 'MISSING_COORDINATES', 'lat and lng are required', {}, 400, req);
    }

    const numLat = parseFloat(lat);
    const numLng = parseFloat(lng);
    if (isNaN(numLat) || numLat < -90 || numLat > 90 || isNaN(numLng) || numLng < -180 || numLng > 180) {
      return v1Error(res, 'INVALID_COORDINATES', 'lat must be -90..90 and lng must be -180..180', { lat, lng }, 400, req);
    }

    // Stale timestamp rejection: reject if timestamp is > 5 minutes in the past
    const now = Date.now();
    let pointTime = now;
    if (timestamp) {
      const parsedTime = new Date(timestamp).getTime();
      if (!isNaN(parsedTime)) {
        if (now - parsedTime > 300000) {
          return v1Error(res, 'STALE_TIMESTAMP', 'Location timestamp is older than 5 minutes', { timestamp }, 400, req);
        }
        pointTime = parsedTime;
      }
    }

    const locPayload = {
      lat: numLat,
      lng: numLng,
      accuracy: accuracy != null ? parseFloat(accuracy) : null,
      speed: speed != null ? parseFloat(speed) : 0,
      heading: heading != null ? parseFloat(heading) : null,
      timestamp: pointTime,
    };

    // 1. Update Redis cache
    await redis.setDriverLocation(driverId, locPayload);

    // 2. Upsert PostgreSQL driver_locations
    await query(`
      INSERT INTO driver_locations (driver_id, latitude, longitude, updated_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (driver_id) DO UPDATE SET
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        updated_at = NOW()
    `, [driverId, numLat, numLng]);

    // 3. Find active ride if not supplied
    let activeRideId = rideId ? parseInt(rideId, 10) : null;
    if (!activeRideId) {
      const activeRide = await q1(`
        SELECT id FROM rides
        WHERE driver_id = $1 AND status IN ('accepted', 'driver_arriving', 'in_progress')
        ORDER BY created_at DESC LIMIT 1
      `, [driverId]);
      if (activeRide) activeRideId = activeRide.id;
    }

    // 4. Log breadcrumb if active ride
    if (activeRideId) {
      await query(`
        INSERT INTO ride_locations (id, ride_id, lat, lng, speed, heading, recorded_at)
        VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, NOW())
      `, [String(activeRideId), numLat, numLng, locPayload.speed, locPayload.heading]);
    }

    // 5. Broadcast realtime location
    broadcastDriverLocationUpdated(driverId, locPayload);

    // 6. Pipe into Anomaly Engine (asynchronously to avoid blocking response)
    setImmediate(async () => {
      try {
        await processLocationUpdate({
          rideId: activeRideId,
          driverId,
          location: locPayload,
        });
      } catch (err) {
        console.error('[apiV1] Error running anomaly engine on location ping:', err.message);
      }
    });

    return v1Response(res, { driverId, recordedAt: new Date(pointTime).toISOString() }, 'Location accepted and processed', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 4. GET /api/v1/alerts ────────────────────────────────────────
exports.getAlerts = async (req, res, next) => {
  try {
    const result = await alertService.getAlerts(req.query);
    return v1Response(res, result, 'Safety alerts retrieved', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 5. GET /api/v1/alerts/:alertId ───────────────────────────────
exports.getAlertById = async (req, res, next) => {
  try {
    const alertId = parseInt(req.params.alertId, 10);
    if (isNaN(alertId)) {
      return v1Error(res, 'INVALID_ALERT_ID', 'alertId must be a valid integer', {}, 400, req);
    }
    const alert = await alertService.getAlertById(alertId);
    return v1Response(res, alert, 'Alert detail retrieved', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 6. POST /api/v1/alerts/:alertId/acknowledge ──────────────────
exports.acknowledgeAlert = async (req, res, next) => {
  try {
    const alertId = parseInt(req.params.alertId, 10);
    if (isNaN(alertId)) {
      return v1Error(res, 'INVALID_ALERT_ID', 'alertId must be a valid integer', {}, 400, req);
    }
    const updated = await alertService.acknowledgeAlert(alertId, req.admin, req);
    return v1Response(res, updated, 'Alert acknowledged successfully', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 7. POST /api/v1/alerts/:alertId/assign ───────────────────────
exports.assignAlert = async (req, res, next) => {
  try {
    const alertId = parseInt(req.params.alertId, 10);
    const { assignedTo } = req.body;
    if (isNaN(alertId)) {
      return v1Error(res, 'INVALID_ALERT_ID', 'alertId must be a valid integer', {}, 400, req);
    }
    const updated = await alertService.assignAlert(alertId, req.admin, assignedTo, req);
    return v1Response(res, updated, 'Alert assigned successfully', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 8. POST /api/v1/alerts/:alertId/resolve ──────────────────────
exports.resolveAlert = async (req, res, next) => {
  try {
    const alertId = parseInt(req.params.alertId, 10);
    const { resolutionNotes } = req.body;
    if (isNaN(alertId)) {
      return v1Error(res, 'INVALID_ALERT_ID', 'alertId must be a valid integer', {}, 400, req);
    }
    const updated = await alertService.resolveAlert(alertId, req.admin, resolutionNotes, req);
    return v1Response(res, updated, 'Alert resolved successfully', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 9. POST /api/v1/alerts/:alertId/escalate ─────────────────────
exports.escalateAlert = async (req, res, next) => {
  try {
    const alertId = parseInt(req.params.alertId, 10);
    const { escalationReason } = req.body;
    if (isNaN(alertId)) {
      return v1Error(res, 'INVALID_ALERT_ID', 'alertId must be a valid integer', {}, 400, req);
    }
    const updated = await alertService.escalateAlert(alertId, req.admin, escalationReason, req);
    return v1Response(res, updated, 'Alert escalated to critical', 200, req);
  } catch (error) {
    next(error);
  }
};

// ─── 10. POST /api/v1/rides/:rideId/sos ───────────────────────────
exports.triggerRideSos = async (req, res, next) => {
  try {
    const rideId = parseInt(req.params.rideId, 10);
    const { reason, lat, lng, address } = req.body;

    if (isNaN(rideId)) {
      return v1Error(res, 'INVALID_RIDE_ID', 'rideId must be a valid integer', {}, 400, req);
    }

    const ride = await q1(`
      SELECT r.*, c.full_name AS "customerName", c.phone AS "customerPhone",
        d.full_name AS "driverName", d.phone AS "driverPhoneNo",
        CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber"
      FROM rides r
      LEFT JOIN users c ON c.phone = r.customer_phone
      LEFT JOIN drivers d ON d.id = r.driver_id
      WHERE r.id = $1
    `, [rideId]);

    if (!ride) {
      return v1Error(res, 'NOT_FOUND', 'Ride not found', { rideId }, 404, req);
    }

    // Bridge with Go backend if available
    let goRes = null;
    try {
      goRes = await goBackendClient.triggerSos({
        rideId,
        customerPhone: ride.customerPhone,
        lat: parseFloat(lat || ride.pickup_lat || 0),
        lng: parseFloat(lng || ride.pickup_lng || 0),
        reason: reason || 'SOS Emergency triggered by operations admin',
      });
    } catch (gErr) {
      console.warn('[apiV1] Go backend SOS trigger notice:', gErr.message);
    }

    // Insert into PostgreSQL sos_events
    const sosInsert = await q1(`
      INSERT INTO sos_events (
        ride_id, customer_phone, lat, lng, status, reason, triggered_by, priority, created_at
      ) VALUES ($1, $2, $3, $4, 'active', $5, 'admin', 'critical', NOW())
      RETURNING *
    `, [
      rideId,
      ride.customerPhone,
      lat || ride.pickup_lat,
      lng || ride.pickup_lng,
      reason || 'SOS Emergency triggered by operations admin',
    ]);

    const sosEvent = sosInsert || goRes?.data || {
      id: Date.now(),
      ride_id: rideId,
      status: 'active',
      priority: 'critical',
    };

    // Also record in ai_safety_alerts
    const { recordAndEmitAlert } = require('./aiMonitoring/anomalyEngine');
    const { evaluateSosEvent } = require('./aiMonitoring/detectors/sosDetector');
    const { interpretSignal } = require('./aiMonitoring/aiInterpretationService');

    const sosSignal = evaluateSosEvent({
      sosId: sosEvent.id,
      rideId,
      driverId: ride.driver_id,
      triggeredBy: 'admin',
      reason: reason || 'SOS Emergency triggered by operations admin',
      location: { lat: lat || ride.pickup_lat, lng: lng || ride.pickup_lng, address: address || ride.pickup_address },
    });
    const interpreted = await interpretSignal(sosSignal);
    const alertRecord = await recordAndEmitAlert(rideId, ride.driver_id, interpreted);

    // Audit log
    await logActivity(req.admin.id, 'trigger_sos', 'rides', String(rideId), req);

    // Broadcast normalized event
    broadcastRideSosTriggered({
      sosId: sosEvent.id,
      rideId: ride.rideNumber,
      rideIdRaw: String(rideId),
      triggeredBy: 'admin',
      triggererName: req.admin.name || 'Admin',
      reason: reason || 'SOS Emergency triggered by operations admin',
      location: { lat: lat || ride.pickup_lat, lng: lng || ride.pickup_lng, address: address || ride.pickup_address },
      driver: ride.driver_id ? { id: ride.driver_id, name: ride.driverName, phone: ride.driverPhoneNo } : null,
      customer: { id: ride.customerPhone, name: ride.customerName, phone: ride.customerPhone },
      priority: 'critical',
      status: 'active',
      timestamp: Date.now(),
    });

    return v1Response(res, {
      sosEvent,
      alert: alertRecord,
    }, 'Critical SOS emergency triggered successfully', 201, req);
  } catch (error) {
    next(error);
  }
};
