const { tx, query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const parcelStateMachine = require('./parcelStateMachine');
const { evaluateDriverLocation, isValidCoordinate, haversineKm } = require('../utils/locationFreshness');
const { broadcastToAdmins } = require('../config/socket');
const { sendToDriver, sendToCustomer } = require('./pushService');

/**
 * Find eligible drivers for a parcel based on vehicle type, active status,
 * verification, and non-conflict with ongoing rides/parcels.
 */
async function findEligibleDrivers(parcelId, options = {}) {
  const { maxDistanceKm = 25, limit = 15 } = options;

  const parcel = await q1(`
    SELECT 
      p.id, p.tracking_number, p.vehicle_type, p.pickup_lat, p.pickup_lng,
      p.weight_kg, p.category_id, pc.allowed_vehicle_types
    FROM parcels p
    JOIN parcel_categories pc ON pc.id = p.category_id
    WHERE p.id = $1
  `, [parcelId]);

  if (!parcel) {
    throw new AppError(`Parcel #${parcelId} not found`, 404);
  }

  // Active ride statuses that make a driver unavailable
  const ACTIVE_RIDE_STATUSES = ['driver_assigned', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp', 'accepted', 'in_progress'];
  
  // Active parcel statuses that make a driver unavailable
  const ACTIVE_PARCEL_STATUSES = ['DRIVER_ARRIVING', 'PICKUP_VERIFICATION', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_DESTINATION', 'DELIVERY_VERIFICATION', 'RETURN_IN_PROGRESS'];

  // Query online, active, verified drivers
  const candidateDrivers = await query(`
    SELECT 
      d.id,
      d.full_name AS "name",
      d.phone,
      d.vehicle_type AS "vehicleType",
      d.rating::float8 AS rating,
      d.is_online AS "isOnline",
      d.is_active AS "isActive",
      d.is_verified AS "isVerified",
      dl.latitude::float8 AS lat,
      dl.longitude::float8 AS lng,
      dl.updated_at AS "locationUpdatedAt"
    FROM drivers d
    LEFT JOIN driver_locations dl ON dl.driver_id = d.id
    WHERE d.is_active = TRUE
      AND d.is_verified = TRUE
      AND d.is_online = TRUE
      -- Not currently in an active ride
      AND NOT EXISTS (
        SELECT 1 FROM rides r 
        WHERE r.driver_id = d.id 
          AND r.status = ANY($1::text[])
      )
      -- Not currently delivering an active parcel
      AND NOT EXISTS (
        SELECT 1 FROM parcels p2 
        WHERE p2.driver_id = d.id 
          AND p2.id <> $2
          AND p2.status = ANY($3::varchar[])
      )
  `, [ACTIVE_RIDE_STATUSES, parcelId, ACTIVE_PARCEL_STATUSES]);

  const results = [];
  const targetLat = Number(parcel.pickupLat);
  const targetLng = Number(parcel.pickupLng);

  for (const drv of candidateDrivers.rows) {
    // Check vehicle compatibility
    const matchesVehicle = drv.vehicleType && (
      drv.vehicleType.toLowerCase() === (parcel.vehicleType || '').toLowerCase() ||
      parcel.allowedVehicleTypes?.some(v => v.toLowerCase() === drv.vehicleType.toLowerCase())
    );

    if (!matchesVehicle) continue;

    // Check GPS location freshness and distance
    let distanceKm = null;
    let isLocationFresh = false;

    if (isValidCoordinate(drv.lat, drv.lng)) {
      distanceKm = haversineKm(targetLat, targetLng, drv.lat, drv.lng);
      const evalResult = evaluateDriverLocation({
        lat: drv.lat,
        lng: drv.lng,
        updated_at: drv.locationUpdatedAt,
      }, targetLat, targetLng);
      isLocationFresh = evalResult.isValid && !evalResult.isVeryStale;
    }

    if (distanceKm === null || distanceKm <= maxDistanceKm) {
      results.push({
        id: drv.id,
        name: drv.name,
        phone: drv.phone,
        vehicleType: drv.vehicleType,
        rating: drv.rating || 5.0,
        distanceKm: distanceKm ? Number(distanceKm.toFixed(2)) : null,
        isLocationFresh,
        lat: drv.lat,
        lng: drv.lng,
      });
    }
  }

  // Sort by proximity: drivers with valid locations closest first, then without location
  results.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    return 0;
  });

  return results.slice(0, limit);
}

/**
 * Assign a driver to a parcel atomically
 */
async function assignDriver(parcelId, driverId, context = {}) {
  const {
    assignedByType = 'admin',
    assignedById = null,
    remarks = null,
  } = context;

  return tx(async (client) => {
    // 1. Lock parcel
    const parcel = await client.q1(`SELECT * FROM parcels WHERE id = $1 FOR UPDATE`, [parcelId]);
    if (!parcel) {
      throw new AppError(`Parcel #${parcelId} not found`, 404);
    }

    if (parcelStateMachine.TERMINAL_STATUSES.includes(parcel.status)) {
      throw new AppError(`Cannot assign driver to parcel in terminal status: ${parcel.status}`, 400);
    }

    // 2. Validate driver
    const driver = await client.q1(`
      SELECT 
        d.id, d.full_name AS "name", d.phone, d.vehicle_type AS "vehicleType",
        d.is_active AS "isActive", d.is_verified AS "isVerified", d.is_online AS "isOnline",
        dl.latitude AS lat, dl.longitude AS lng
      FROM drivers d
      LEFT JOIN driver_locations dl ON dl.driver_id = d.id
      WHERE d.id = $1
    `, [driverId]);

    if (!driver) {
      throw new AppError(`Driver #${driverId} not found`, 404);
    }

    if (!driver.isActive) {
      throw new AppError(`Driver "${driver.name}" is inactive and cannot be assigned`, 400);
    }

    if (!driver.isVerified) {
      throw new AppError(`Driver "${driver.name}" is not KYC verified and cannot be assigned`, 400);
    }

    // Calculate distance to pickup if coordinates available
    let distanceToPickup = null;
    if (isValidCoordinate(driver.lat, driver.lng) && isValidCoordinate(parcel.pickupLat, parcel.pickupLng)) {
      distanceToPickup = Number(haversineKm(Number(parcel.pickupLat), Number(parcel.pickupLng), Number(driver.lat), Number(driver.lng)).toFixed(2));
    }

    // 3. Mark any previous pending assignment as reassigned
    await client.query(`
      UPDATE parcel_driver_assignments
      SET status = 'reassigned', responded_at = NOW()
      WHERE parcel_id = $1 AND status = 'assigned'
    `, [parcelId]);

    // 4. Update parcel with new driver
    await client.query(`
      UPDATE parcels
      SET driver_id = $1, updated_at = NOW()
      WHERE id = $2
    `, [driverId, parcelId]);

    // 5. Insert new assignment attempt
    const assignment = await client.q1(`
      INSERT INTO parcel_driver_assignments (
        parcel_id,
        driver_id,
        assigned_by_type,
        assigned_by_id,
        status,
        distance_to_pickup_km,
        assigned_at
      ) VALUES ($1, $2, $3, $4, 'assigned', $5, NOW())
      RETURNING *
    `, [parcelId, driverId, assignedByType, assignedById ? String(assignedById) : null, distanceToPickup]);

    // 6. Transition state through state machine
    const targetStatus = 'DRIVER_ASSIGNED';
    let updatedParcel;
    if (parcel.status !== targetStatus) {
      updatedParcel = await parcelStateMachine.transition(parcelId, targetStatus, {
        actorType: assignedByType,
        actorId: assignedById,
        remarks: remarks || `Driver ${driver.name} assigned`,
        client,
      });
    } else {
      updatedParcel = await client.q1(`SELECT * FROM parcels WHERE id = $1`, [parcelId]);
    }

    // 7. Realtime broadcasts & notifications
    broadcastToAdmins('parcel:driver_assigned', {
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      driverId: driver.id,
      driverName: driver.name,
      status: updatedParcel.status,
    });

    if (driver.phone) {
      sendToDriver(driver.id, 'New Parcel Delivery Request', `You have been assigned to deliver parcel ${parcel.trackingNumber}.`, {
        parcelId: String(parcel.id),
        trackingNumber: parcel.trackingNumber,
      }).catch(() => {});
    }

    if (parcel.senderPhone) {
      sendToCustomer(parcel.senderPhone, 'Driver Assigned for Parcel', `Driver ${driver.name} has been assigned for your parcel ${parcel.trackingNumber}.`, {
        parcelId: String(parcel.id),
        trackingNumber: parcel.trackingNumber,
        driverName: driver.name,
      }).catch(() => {});
    }

    return { parcel: updatedParcel, assignment, driver };
  });
}

/**
 * Handle driver response (accept or reject) to parcel dispatch assignment
 */
async function respondToAssignment(parcelId, driverId, decision, reason = null) {
  if (!['accepted', 'rejected'].includes(decision)) {
    throw new AppError(`Invalid decision: ${decision}. Must be 'accepted' or 'rejected'.`, 400);
  }

  return tx(async (client) => {
    // Lock parcel
    const parcel = await client.q1(`SELECT * FROM parcels WHERE id = $1 FOR UPDATE`, [parcelId]);
    if (!parcel) throw new AppError(`Parcel #${parcelId} not found`, 404);

    if (Number(parcel.driverId) !== Number(driverId)) {
      throw new AppError(`Driver #${driverId} is not currently assigned to parcel #${parcelId}`, 400);
    }

    const assignment = await client.q1(`
      SELECT * FROM parcel_driver_assignments
      WHERE parcel_id = $1 AND driver_id = $2 AND status = 'assigned'
      ORDER BY assigned_at DESC LIMIT 1
      FOR UPDATE
    `, [parcelId, driverId]);

    if (!assignment) {
      throw new AppError(`No active assignment found for driver #${driverId} on parcel #${parcelId}`, 404);
    }

    if (decision === 'accepted') {
      // Mark assignment accepted
      await client.query(`
        UPDATE parcel_driver_assignments
        SET status = 'accepted', responded_at = NOW()
        WHERE id = $1
      `, [assignment.id]);

      // Transition parcel to DRIVER_ARRIVING
      const updatedParcel = await parcelStateMachine.transition(parcelId, 'DRIVER_ARRIVING', {
        actorType: 'driver',
        actorId: String(driverId),
        remarks: 'Driver accepted parcel assignment and is heading to pickup',
        client,
      });

      broadcastToAdmins('parcel:driver_accepted', {
        parcelId,
        driverId,
        status: updatedParcel.status,
      });

      return { success: true, status: 'accepted', parcel: updatedParcel };
    } else {
      // Driver rejected
      await client.query(`
        UPDATE parcel_driver_assignments
        SET status = 'rejected', rejection_reason = $1, responded_at = NOW()
        WHERE id = $2
      `, [reason || 'Driver declined', assignment.id]);

      // Detach driver and revert parcel back to SEARCHING_DRIVER
      await client.query(`
        UPDATE parcels
        SET driver_id = NULL, updated_at = NOW()
        WHERE id = $1
      `, [parcelId]);

      const updatedParcel = await parcelStateMachine.transition(parcelId, 'SEARCHING_DRIVER', {
        actorType: 'driver',
        actorId: String(driverId),
        remarks: `Driver rejected assignment: ${reason || 'No reason specified'}. Returned to searching pool.`,
        client,
      });

      broadcastToAdmins('parcel:driver_rejected', {
        parcelId,
        driverId,
        reason,
        status: updatedParcel.status,
      });

      return { success: true, status: 'rejected', parcel: updatedParcel };
    }
  });
}

module.exports = {
  findEligibleDrivers,
  assignDriver,
  respondToAssignment,
};
