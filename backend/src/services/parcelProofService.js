const { query, q1, tx } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { uploadToCloudinary } = require('./uploadService');
const { broadcastToAdmins } = require('../config/socket');

const VALID_PROOF_TYPES = ['otp', 'signature', 'photo', 'receiver_confirmation'];
const VALID_VERIFIER_TYPES = ['driver', 'admin', 'system'];

/**
 * Record a new proof of delivery (signature, photo, receiver confirmation, etc.)
 */
async function addProof(parcelId, proofData = {}) {
  const {
    proofType,
    file = null,
    storageUrl = null,
    metadata = null,
    verifiedByType = 'driver',
    verifiedById = null,
  } = proofData;

  if (!VALID_PROOF_TYPES.includes(proofType)) {
    throw new AppError(`Invalid proofType: "${proofType}". Allowed: ${VALID_PROOF_TYPES.join(', ')}`, 400);
  }

  if (!VALID_VERIFIER_TYPES.includes(verifiedByType)) {
    throw new AppError(`Invalid verifiedByType: "${verifiedByType}". Allowed: ${VALID_VERIFIER_TYPES.join(', ')}`, 400);
  }

  // 1. Verify parcel exists
  const parcel = await q1('SELECT * FROM parcels WHERE id = $1', [parcelId]);
  if (!parcel) {
    throw new AppError(`Parcel #${parcelId} not found`, 404);
  }

  // 2. Handle file upload if binary provided
  let finalStorageUrl = storageUrl;
  if (file) {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new AppError('Only JPEG, PNG, and WebP images are permitted for parcel proofs.', 400);
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new AppError('Proof image file size cannot exceed 10MB.', 400);
    }

    try {
      finalStorageUrl = await uploadToCloudinary(file, 'torkk/parcel_proofs');
    } catch (uploadErr) {
      console.error('Cloudinary upload failed for parcel proof:', uploadErr.message);
      throw new AppError('Unable to store parcel proof right now. Please retry.', 503);
    }
    if (!finalStorageUrl) {
      throw new AppError('Parcel proof storage is unavailable right now. Please retry later.', 503);
    }
  }

  if (!finalStorageUrl && proofType !== 'receiver_confirmation' && proofType !== 'otp') {
    throw new AppError(`A file upload or valid storage URL is required for proof type: ${proofType}`, 400);
  }

  // 3. Atomically persist proof and update parcel if applicable
  return tx(async (client) => {
    const proof = await client.q1(`
      INSERT INTO parcel_proofs (
        parcel_id,
        proof_type,
        storage_url,
        metadata,
        verified_by_type,
        verified_by_id,
        verified_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
      RETURNING *
    `, [
      parcelId,
      proofType,
      finalStorageUrl,
      metadata ? JSON.stringify(metadata) : null,
      verifiedByType,
      verifiedById ? String(verifiedById) : null,
    ]);

    broadcastToAdmins('parcel:proof_added', {
      parcelId,
      proofId: proof.id,
      proofType: proof.proofType,
      verifiedAt: proof.verifiedAt,
    });

    return proof;
  });
}

/**
 * Retrieve all proofs associated with a parcel
 */
async function getProofs(parcelId) {
  const result = await query(`
    SELECT 
      id,
      parcel_id AS "parcelId",
      proof_type AS "proofType",
      storage_url AS "storageUrl",
      metadata,
      verified_by_type AS "verifiedByType",
      verified_by_id AS "verifiedById",
      verified_at AS "verifiedAt",
      created_at AS "createdAt"
    FROM parcel_proofs
    WHERE parcel_id = $1
    ORDER BY verified_at ASC
  `, [parcelId]);

  return result.rows;
}

module.exports = {
  addProof,
  getProofs,
  VALID_PROOF_TYPES,
};
