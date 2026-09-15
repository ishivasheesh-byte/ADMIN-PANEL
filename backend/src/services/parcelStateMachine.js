const { tx, query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');

/**
 * Valid Parcel Lifecycle Transitions
 */
const VALID_TRANSITIONS = {
  BOOKED:                 ['SEARCHING_DRIVER', 'DRIVER_ASSIGNED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED'],
  SEARCHING_DRIVER:       ['DRIVER_ASSIGNED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED'],
  DRIVER_ASSIGNED:        ['DRIVER_ARRIVING', 'SEARCHING_DRIVER', 'DRIVER_CANCELLED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED'],
  DRIVER_ARRIVING:        ['PICKUP_VERIFICATION', 'SEARCHING_DRIVER', 'DRIVER_CANCELLED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED'],
  PICKUP_VERIFICATION:    ['PICKED_UP', 'SEARCHING_DRIVER', 'DRIVER_CANCELLED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED'],
  PICKED_UP:              ['IN_TRANSIT', 'DELIVERY_FAILED', 'RETURN_REQUIRED', 'ADMIN_CANCELLED'],
  IN_TRANSIT:             ['ARRIVED_AT_DESTINATION', 'DELIVERY_FAILED', 'RETURN_REQUIRED', 'ADMIN_CANCELLED'],
  ARRIVED_AT_DESTINATION: ['DELIVERY_VERIFICATION', 'DELIVERY_FAILED', 'RETURN_REQUIRED'],
  DELIVERY_VERIFICATION:  ['DELIVERED', 'DELIVERY_FAILED', 'RETURN_REQUIRED'],
  DELIVERED:              ['COMPLETED'],
  DELIVERY_FAILED:        ['RETURN_REQUIRED', 'SEARCHING_DRIVER', 'DELIVERY_VERIFICATION', 'ADMIN_CANCELLED'],
  RETURN_REQUIRED:        ['RETURN_IN_PROGRESS', 'ADMIN_CANCELLED'],
  RETURN_IN_PROGRESS:     ['RETURNED', 'ADMIN_CANCELLED'],
  RETURNED:               ['COMPLETED'],
  COMPLETED:              [],
  CUSTOMER_CANCELLED:     [],
  DRIVER_CANCELLED:       ['SEARCHING_DRIVER'], // Allows reassignment after driver cancellation
  ADMIN_CANCELLED:        [],
};

const TERMINAL_STATUSES = ['COMPLETED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED', 'RETURNED'];
const IN_CUSTODY_STATUSES = ['PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_DESTINATION', 'DELIVERY_VERIFICATION', 'RETURN_REQUIRED', 'RETURN_IN_PROGRESS'];
const VALID_ACTORS = ['admin', 'driver', 'customer', 'system'];

function canTransition(from, to) {
  if (!from || !to) return false;
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Execute an atomic state transition with PostgreSQL SELECT ... FOR UPDATE concurrency locking
 * and immutable parcel_status_history recording.
 *
 * @param {number|string} parcelId - Target parcel ID
 * @param {string} toStatus - Desired target status
 * @param {Object} context - Transition context
 * @param {string} context.actorType - 'admin' | 'driver' | 'customer' | 'system'
 * @param {string} [context.actorId] - ID of actor triggering transition
 * @param {string} [context.remarks] - Human readable remarks / reason
 * @param {string} [context.cancellationReason] - Cancellation reason if cancelling
 * @param {string} [context.failureReason] - Failure reason if delivery failed
 * @param {number} [context.latitude] - Actor latitude at time of transition
 * @param {number} [context.longitude] - Actor longitude at time of transition
 * @param {Object} [context.metadata] - Additional JSON metadata
 * @param {Object} [context.client] - Existing pg client if part of an outer transaction
 * @returns {Promise<Object>} Updated parcel row
 */
async function transition(parcelId, toStatus, context = {}) {
  const {
    actorType = 'system',
    actorId = null,
    remarks = null,
    cancellationReason = null,
    failureReason = null,
    latitude = null,
    longitude = null,
    metadata = null,
    client = null,
  } = context;

  if (!VALID_ACTORS.includes(actorType)) {
    throw new AppError(`Invalid actorType: ${actorType}. Allowed: ${VALID_ACTORS.join(', ')}`, 400);
  }

  const executeInsideTx = async (pgClient) => {
    // 1. Acquire pessimistic row lock to prevent race conditions
    const parcel = await pgClient.q1(`
      SELECT * FROM parcels 
      WHERE id = $1 
      FOR UPDATE
    `, [parcelId]);

    if (!parcel) {
      throw new AppError(`Parcel #${parcelId} not found`, 404);
    }

    const currentStatus = parcel.status;

    // Idempotent check: if already in target status, return cleanly without duplicating history
    if (currentStatus === toStatus) {
      return parcel;
    }

    // 2. Validate transition validity
    if (!canTransition(currentStatus, toStatus)) {
      const allowed = VALID_TRANSITIONS[currentStatus]?.join(', ') || 'none (terminal)';
      throw new AppError(
        `Invalid parcel state transition: "${currentStatus}" → "${toStatus}". Allowed transitions from "${currentStatus}": [${allowed}]`,
        400
      );
    }

    // 3. Lifecycle invariant guards
    // Guard A: Custody check on cancellation
    if (toStatus === 'CUSTOMER_CANCELLED' && IN_CUSTODY_STATUSES.includes(currentStatus)) {
      throw new AppError(
        `Customer cannot cancel parcel after package has been picked up. Current status is ${currentStatus}. A return request must be initiated instead.`,
        400
      );
    }

    // Guard B: Verification guards
    if (toStatus === 'PICKED_UP' && !parcel.pickupVerifiedAt) {
      // If categories require OTP verification, verify that pickup has been verified
      const category = await pgClient.q1('SELECT requires_pickup_otp FROM parcel_categories WHERE id = $1', [parcel.categoryId]);
      if (category?.requiresPickupOtp) {
        throw new AppError('Cannot transition to PICKED_UP before pickup OTP is verified.', 400);
      }
    }

    if (toStatus === 'DELIVERED' && !parcel.deliveryVerifiedAt) {
      const category = await pgClient.q1('SELECT requires_delivery_otp, requires_proof_of_delivery FROM parcel_categories WHERE id = $1', [parcel.categoryId]);
      if (category?.requiresDeliveryOtp || category?.requiresProofOfDelivery) {
        // Must have at least 1 verified proof in parcel_proofs or deliveryVerifiedAt
        const proofCount = await pgClient.q1('SELECT count(*)::int AS count FROM parcel_proofs WHERE parcel_id = $1', [parcelId]);
        if (proofCount.count === 0 && !parcel.deliveryVerifiedAt) {
          throw new AppError('Cannot transition to DELIVERED before delivery OTP or proof of delivery is verified.', 400);
        }
      }
    }

    // 4. Determine field updates based on state
    let cancellationReasonVal = parcel.cancellationReason;
    let cancelledByVal = parcel.cancelledBy;
    let failureReasonVal = parcel.failureReason;
    let actualDeliveryTimeVal = parcel.actualDeliveryTime;

    if (toStatus.includes('CANCELLED')) {
      cancellationReasonVal = cancellationReason || remarks || 'Cancelled by ' + actorType;
      cancelledByVal = actorType;
    }

    if (toStatus === 'DELIVERY_FAILED') {
      failureReasonVal = failureReason || remarks || 'Delivery failed at drop location';
    }

    if (toStatus === 'DELIVERED' || toStatus === 'COMPLETED') {
      actualDeliveryTimeVal = actualDeliveryTimeVal || new Date();
    }

    // 5. Update parcel record
    const updatedParcel = await pgClient.q1(`
      UPDATE parcels
      SET 
        status = $1,
        cancellation_reason = $2,
        cancelled_by = $3,
        failure_reason = $4,
        actual_delivery_time = $5,
        updated_at = NOW()
      WHERE id = $6
      RETURNING *
    `, [toStatus, cancellationReasonVal, cancelledByVal, failureReasonVal, actualDeliveryTimeVal, parcelId]);

    // 6. Record immutable status audit history
    await pgClient.query(`
      INSERT INTO parcel_status_history (
        parcel_id,
        from_status,
        to_status,
        actor_type,
        actor_id,
        latitude,
        longitude,
        remarks,
        metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `, [
      parcelId,
      currentStatus,
      toStatus,
      actorType,
      actorId ? String(actorId) : null,
      latitude,
      longitude,
      remarks || (toStatus.includes('CANCELLED') ? cancellationReasonVal : null),
      metadata ? JSON.stringify(metadata) : null,
    ]);

    return updatedParcel;
  };

  // If already inside an outer transaction, use that client, otherwise create dedicated transaction
  if (client) {
    return executeInsideTx(client);
  } else {
    return tx(executeInsideTx);
  }
}

module.exports = {
  VALID_TRANSITIONS,
  TERMINAL_STATUSES,
  IN_CUSTODY_STATUSES,
  VALID_ACTORS,
  canTransition,
  transition,
};
