const crypto = require('crypto');
const { tx, query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const parcelStateMachine = require('./parcelStateMachine');
const { broadcastToAdmins } = require('../config/socket');

const MAX_OTP_ATTEMPTS = 5;
const DEFAULT_OTP_EXPIRY_MINUTES = 60;

/**
 * Generate a cryptographically secure 6-digit numerical OTP
 */
function generateOtp() {
  return crypto.randomInt(100000, 999999).toString();
}

/**
 * Compute SHA-256 hash of raw OTP
 */
function hashOtp(rawOtp) {
  if (!rawOtp || typeof rawOtp !== 'string') {
    throw new AppError('Invalid OTP format for hashing', 400);
  }
  return crypto.createHash('sha256').update(rawOtp.trim()).digest('hex');
}

/**
 * Compare two SHA-256 hex strings in constant time to prevent timing attacks
 */
function safeCompareHash(hashA, hashB) {
  if (!hashA || !hashB || hashA.length !== 64 || hashB.length !== 64) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(hashA, 'hex'), Buffer.from(hashB, 'hex'));
}

/**
 * Create or refresh an OTP for a parcel (pickup or delivery).
 * Stores ONLY the SHA-256 hash in the database.
 * Returns raw OTP for one-time dispatch to the customer.
 */
async function createOtp(parcelId, type = 'pickup', expiryMinutes = DEFAULT_OTP_EXPIRY_MINUTES, client = null) {
  if (!['pickup', 'delivery'].includes(type)) {
    throw new AppError(`Invalid OTP type: ${type}. Must be 'pickup' or 'delivery'`, 400);
  }

  const execute = async (pgClient) => {
    const rawOtp = generateOtp();
    const otpHash = hashOtp(rawOtp);
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

    if (type === 'pickup') {
      await pgClient.query(`
        UPDATE parcels
        SET 
          pickup_otp_hash = $1,
          pickup_otp_expires_at = $2,
          pickup_otp_attempts = 0,
          updated_at = NOW()
        WHERE id = $3
      `, [otpHash, expiresAt, parcelId]);
    } else {
      await pgClient.query(`
        UPDATE parcels
        SET 
          delivery_otp_hash = $1,
          delivery_otp_expires_at = $2,
          delivery_otp_attempts = 0,
          updated_at = NOW()
        WHERE id = $3
      `, [otpHash, expiresAt, parcelId]);
    }

    return { rawOtp, expiresAt, type };
  };

  if (client) {
    return execute(client);
  } else {
    return tx(execute);
  }
}

/**
 * Verify a submitted OTP against the stored SHA-256 hash.
 * Enforces:
 * - Rate limiting (max 5 attempts)
 * - Expiration check
 * - Constant-time comparison
 * - Idempotency for repeated calls
 * - Automatic atomic lifecycle transition on success
 */
async function verifyOtp(parcelId, type = 'pickup', rawInputOtp, context = {}) {
  const {
    actorType = 'driver',
    actorId = null,
    latitude = null,
    longitude = null,
  } = context;

  if (!rawInputOtp || typeof rawInputOtp !== 'string' || rawInputOtp.trim().length !== 6) {
    throw new AppError('OTP must be a 6-digit numerical code.', 400);
  }

  if (!['pickup', 'delivery'].includes(type)) {
    throw new AppError(`Invalid OTP type: ${type}. Must be 'pickup' or 'delivery'`, 400);
  }

  const result = await tx(async (client) => {
    // 1. Pessimistic lock on parcel record
    const parcel = await client.q1(`SELECT * FROM parcels WHERE id = $1 FOR UPDATE`, [parcelId]);
    if (!parcel) {
      throw new AppError(`Parcel #${parcelId} not found`, 404);
    }

    const isPickup = type === 'pickup';
    const verifiedAt = isPickup ? parcel.pickupVerifiedAt : parcel.deliveryVerifiedAt;
    const storedHash = isPickup ? parcel.pickupOtpHash : parcel.deliveryOtpHash;
    const expiresAt = isPickup ? parcel.pickupOtpExpiresAt : parcel.deliveryOtpExpiresAt;
    let attempts = isPickup ? (parcel.pickupOtpAttempts || 0) : (parcel.deliveryOtpAttempts || 0);

    // 2. Idempotency check: if already verified, succeed cleanly
    if (verifiedAt) {
      return {
        success: true,
        alreadyVerified: true,
        type,
        verifiedAt,
        parcel,
      };
    }

    // 3. Ensure an OTP hash was actually provisioned
    if (!storedHash) {
      throw new AppError(`No ${type} OTP has been generated for this parcel.`, 400);
    }

    // 4. Rate-limiting check: Maximum 5 attempts
    if (attempts >= MAX_OTP_ATTEMPTS) {
      throw new AppError(
        `Maximum verification attempts exceeded (${MAX_OTP_ATTEMPTS}/${MAX_OTP_ATTEMPTS}). This OTP is locked. Please request a new OTP.`,
        429
      );
    }

    // 5. Expiration check
    if (expiresAt && new Date(expiresAt) < new Date()) {
      throw new AppError(`The ${type} OTP has expired. Please request a new OTP.`, 400);
    }

    // 6. Constant-time hash comparison
    const inputHash = hashOtp(rawInputOtp);
    const isMatch = safeCompareHash(inputHash, storedHash);
    if (!isMatch) {
      attempts += 1;
      const remainingAttempts = MAX_OTP_ATTEMPTS - attempts;

      if (isPickup) {
        await client.query(`UPDATE parcels SET pickup_otp_attempts = $1, updated_at = NOW() WHERE id = $2`, [attempts, parcelId]);
      } else {
        await client.query(`UPDATE parcels SET delivery_otp_attempts = $1, updated_at = NOW() WHERE id = $2`, [attempts, parcelId]);
      }

      return {
        success: false,
        remainingAttempts,
        isLocked: remainingAttempts <= 0,
      };
    }

    // 7. Successful verification!
    const now = new Date();
    if (isPickup) {
      await client.query(`
        UPDATE parcels
        SET 
          pickup_verified_at = $1,
          pickup_otp_attempts = 0,
          updated_at = NOW()
        WHERE id = $2
      `, [now, parcelId]);
    } else {
      await client.query(`
        UPDATE parcels
        SET 
          delivery_verified_at = $1,
          delivery_otp_attempts = 0,
          updated_at = NOW()
        WHERE id = $2
      `, [now, parcelId]);
    }

    // 8. Record proof of delivery in parcel_proofs
    await client.query(`
      INSERT INTO parcel_proofs (
        parcel_id,
        proof_type,
        metadata,
        verified_by_type,
        verified_by_id,
        verified_at
      ) VALUES ($1, 'otp', $2, $3, $4, NOW())
    `, [
      parcelId,
      JSON.stringify({ type, verifiedVia: 'sha256_match', timestamp: now }),
      actorType,
      actorId ? String(actorId) : null,
    ]);

    // 9. Atomic state transition via state machine
    let updatedParcel = parcel;
    if (isPickup && ['DRIVER_ARRIVING', 'PICKUP_VERIFICATION', 'DRIVER_ASSIGNED'].includes(parcel.status)) {
      updatedParcel = await parcelStateMachine.transition(parcelId, 'PICKED_UP', {
        actorType,
        actorId,
        remarks: 'Pickup OTP verified successfully. Package handed over to driver.',
        latitude,
        longitude,
        client,
      });
    } else if (!isPickup && ['ARRIVED_AT_DESTINATION', 'DELIVERY_VERIFICATION', 'IN_TRANSIT'].includes(parcel.status)) {
      updatedParcel = await parcelStateMachine.transition(parcelId, 'DELIVERED', {
        actorType,
        actorId,
        remarks: 'Delivery OTP verified successfully. Package delivered to recipient.',
        latitude,
        longitude,
        client,
      });
    }

    broadcastToAdmins('parcel:otp_verified', {
      parcelId,
      trackingNumber: parcel.trackingNumber,
      type,
      verifiedAt: now,
      status: updatedParcel.status,
    });

    return {
      success: true,
      type,
      verifiedAt: now,
      parcel: updatedParcel,
    };
  });

  if (!result.success) {
    if (result.isLocked) {
      throw new AppError('Invalid OTP. Maximum attempts reached. This OTP is now locked.', 429);
    }
    throw new AppError(`Invalid OTP. ${result.remainingAttempts} attempt(s) remaining.`, 400);
  }

  return result;
}

module.exports = {
  generateOtp,
  hashOtp,
  safeCompareHash,
  createOtp,
  verifyOtp,
  MAX_OTP_ATTEMPTS,
  DEFAULT_OTP_EXPIRY_MINUTES,
};
