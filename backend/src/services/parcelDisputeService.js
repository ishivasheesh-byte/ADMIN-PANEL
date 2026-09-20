const { tx, query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { broadcastToAdmins } = require('../config/socket');

const VALID_DISPUTE_STATUSES = ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'ESCALATED'];
const VALID_COMPLAINANT_TYPES = ['sender', 'receiver', 'driver'];
const VALID_CATEGORIES = [
  'damaged_package',
  'missing_item',
  'late_delivery',
  'wrong_address',
  'driver_misbehavior',
  'overcharge',
  'other',
];

/**
 * Open a new dispute for a parcel
 */
async function createDispute(parcelId, disputeData) {
  const {
    complainantType = 'sender',
    complainantId = null,
    complainantName = null,
    complainantPhone = null,
    category = 'damaged_package',
    description,
    evidenceUrls = [],
    claimedAmount = 0.00,
    priority = 'medium',
  } = disputeData;

  if (!description || description.trim().length < 5) {
    throw new AppError('Dispute description is required (min 5 characters).', 400);
  }

  if (!VALID_COMPLAINANT_TYPES.includes(complainantType)) {
    throw new AppError(`Invalid complainantType: ${complainantType}. Allowed: ${VALID_COMPLAINANT_TYPES.join(', ')}`, 400);
  }

  if (!VALID_CATEGORIES.includes(category)) {
    throw new AppError(`Invalid category: ${category}. Allowed: ${VALID_CATEGORIES.join(', ')}`, 400);
  }

  const parcel = await q1('SELECT * FROM parcels WHERE id = $1', [parcelId]);
  if (!parcel) {
    throw new AppError(`Parcel #${parcelId} not found`, 404);
  }

  const disputeNumber = `DSP-P${parcel.id}-${Date.now().toString().slice(-4)}`;

  const dispute = await q1(`
    INSERT INTO parcel_disputes (
      dispute_number,
      parcel_id,
      complainant_type,
      complainant_id,
      complainant_name,
      complainant_phone,
      category,
      description,
      evidence_urls,
      claimed_amount,
      refund_amount,
      status,
      priority,
      created_at,
      updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0.00, 'OPEN', $11, NOW(), NOW()
    )
    RETURNING *
  `, [
    disputeNumber,
    parcelId,
    complainantType,
    complainantId ? String(complainantId) : null,
    complainantName || parcel.senderName,
    complainantPhone || parcel.senderPhone,
    category,
    description.trim(),
    evidenceUrls,
    Math.max(0, Number(claimedAmount || 0)),
    priority,
  ]);

  broadcastToAdmins('parcel:dispute_created', {
    disputeId: dispute.id,
    disputeNumber: dispute.disputeNumber,
    parcelId: parcel.id,
    category: dispute.category,
    priority: dispute.priority,
  });

  return dispute;
}

/**
 * Update an existing parcel dispute
 */
async function updateDispute(disputeId, updateData, adminUser = {}) {
  const {
    status,
    priority,
    assignedAdminId,
    resolutionNotes,
    refundAmount,
    compensationType,
    coinsGranted,
  } = updateData;

  const existing = await q1('SELECT * FROM parcel_disputes WHERE id = $1', [disputeId]);
  if (!existing) {
    throw new AppError(`Dispute #${disputeId} not found`, 404);
  }

  if (status && !VALID_DISPUTE_STATUSES.includes(status)) {
    throw new AppError(`Invalid status: ${status}. Allowed: ${VALID_DISPUTE_STATUSES.join(', ')}`, 400);
  }

  const newStatus = status || existing.status;
  const isResolved = newStatus === 'RESOLVED' || newStatus === 'REJECTED';
  const resolvedAt = isResolved ? (existing.resolvedAt || new Date()) : null;

  // Process Non-Monetary Loyalty Coins Perk if selected
  let coinAwardResult = null;
  let finalRefundAmount = refundAmount != null ? Math.max(0, Number(refundAmount)) : null;

  if (compensationType === 'LOYALTY_COINS_PERK') {
    // Strictly force monetary refund to 0.00 — zero cash/wallet outflow
    finalRefundAmount = 0.00;

    const coinsToGrant = parseInt(coinsGranted, 10) || 0;
    if (coinsToGrant > 0) {
      try {
        const coinsService = require('./coinsService');
        const parcel = await q1('SELECT * FROM parcels WHERE id = $1', [existing.parcel_id]);

        let targetUserId = null;
        let targetDriverId = null;

        if (existing.complainant_type === 'driver') {
          targetDriverId = existing.complainant_id ? parseInt(existing.complainant_id, 10) : parcel?.driver_id;
        } else {
          targetUserId = existing.complainant_id ? parseInt(existing.complainant_id, 10) : parcel?.sender_id;
          if (!targetUserId && (existing.complainant_phone || parcel?.sender_phone)) {
            const userRow = await q1('SELECT id FROM users WHERE phone = $1', [existing.complainant_phone || parcel?.sender_phone]);
            if (userRow) targetUserId = userRow.id;
          }
        }

        let coinAccount = null;
        if (targetDriverId) {
          coinAccount = await q1('SELECT * FROM coin_accounts WHERE driver_id = $1', [targetDriverId]);
          if (!coinAccount) {
            const defaultLevel = await q1("SELECT id FROM coin_levels WHERE audience IN ('driver', 'both') ORDER BY min_lifetime_earned ASC LIMIT 1");
            coinAccount = await q1(`
              INSERT INTO coin_accounts (driver_id, level_id, current_balance, lifetime_earned, status)
              VALUES ($1, $2, 0, 0, 'active')
              RETURNING *
            `, [targetDriverId, defaultLevel?.id || null]);
          }
        } else if (targetUserId) {
          coinAccount = await q1('SELECT * FROM coin_accounts WHERE customer_id = $1', [targetUserId]);
          if (!coinAccount) {
            const defaultLevel = await q1("SELECT id FROM coin_levels WHERE audience IN ('customer', 'both') ORDER BY min_lifetime_earned ASC LIMIT 1");
            coinAccount = await q1(`
              INSERT INTO coin_accounts (customer_id, level_id, current_balance, lifetime_earned, status)
              VALUES ($1, $2, 0, 0, 'active')
              RETURNING *
            `, [targetUserId, defaultLevel?.id || null]);
          }
        }

        if (coinAccount?.id) {
          coinAwardResult = await coinsService.adjust({
            accountId: coinAccount.id,
            amount: coinsToGrant,
            type: 'CREDIT',
            reason: 'Dispute Settlement (Goodwill Perk)',
            adminNote: `Parcel dispute #${existing.dispute_number} resolved with ${coinsToGrant} loyalty coins goodwill. ${resolutionNotes || ''}`.trim(),
            adminId: adminUser?.id || 'admin',
            adminName: adminUser?.name || 'System Admin',
          }, adminUser);
        }
      } catch (coinErr) {
        console.error('Error awarding loyalty coins perk for parcel dispute:', coinErr);
        // Continue with dispute resolution without crashing
      }
    }
  }

  const updated = await q1(`
    UPDATE parcel_disputes
    SET 
      status = $1,
      priority = COALESCE($2, priority),
      assigned_admin_id = COALESCE($3, assigned_admin_id),
      resolution_notes = COALESCE($4, resolution_notes),
      refund_amount = COALESCE($5, refund_amount),
      resolved_at = $6,
      updated_at = NOW()
    WHERE id = $7
    RETURNING *
  `, [
    newStatus,
    priority || null,
    assignedAdminId ? String(assignedAdminId) : null,
    resolutionNotes || null,
    finalRefundAmount,
    resolvedAt,
    disputeId,
  ]);

  broadcastToAdmins('parcel:dispute_updated', {
    disputeId: updated.id,
    disputeNumber: updated.disputeNumber,
    status: updated.status,
    adminId: adminUser.id,
    compensationType: compensationType || null,
    coinsGranted: compensationType === 'LOYALTY_COINS_PERK' ? (parseInt(coinsGranted, 10) || 0) : null,
  });

  return {
    ...updated,
    compensationType: compensationType || null,
    coinsGranted: compensationType === 'LOYALTY_COINS_PERK' ? (parseInt(coinsGranted, 10) || 0) : null,
    coinAwardResult,
  };
}

/**
 * List disputes with filtering, search, and pagination
 */
async function listDisputes(filters = {}) {
  const {
    status,
    category,
    priority,
    parcelId,
    search,
    page = 1,
    limit = 20,
  } = filters;

  const pagination = calculatePagination(page, limit);
  const whereClauses = [];
  const params = [];

  if (status) {
    params.push(status);
    whereClauses.push(`d.status = $${params.length}`);
  }

  if (category) {
    params.push(category);
    whereClauses.push(`d.category = $${params.length}`);
  }

  if (priority) {
    params.push(priority);
    whereClauses.push(`d.priority = $${params.length}`);
  }

  if (parcelId) {
    params.push(parcelId);
    whereClauses.push(`d.parcel_id = $${params.length}`);
  }

  if (search) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    whereClauses.push(`(
      d.dispute_number ILIKE $${idx} OR 
      d.complainant_name ILIKE $${idx} OR 
      d.complainant_phone ILIKE $${idx} OR 
      d.description ILIKE $${idx}
    )`);
  }

  const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countQuery = `SELECT count(*)::int AS total FROM parcel_disputes d ${whereStr}`;
  const totalCount = await query(countQuery, params);
  const total = totalCount.rows[0].total;

  params.push(pagination.limit);
  const limitIdx = params.length;
  params.push(pagination.offset);
  const offsetIdx = params.length;

  const dataQuery = `
    SELECT 
      d.id,
      d.dispute_number AS "disputeNumber",
      d.parcel_id AS "parcelId",
      p.tracking_number AS "trackingNumber",
      d.complainant_type AS "complainantType",
      d.complainant_name AS "complainantName",
      d.complainant_phone AS "complainantPhone",
      d.category,
      d.description,
      d.evidence_urls AS "evidenceUrls",
      d.claimed_amount::float8 AS "claimedAmount",
      d.refund_amount::float8 AS "refundAmount",
      d.status,
      d.priority,
      d.assigned_admin_id AS "assignedAdminId",
      d.resolution_notes AS "resolutionNotes",
      d.resolved_at AS "resolvedAt",
      d.created_at AS "createdAt",
      d.updated_at AS "updatedAt"
    FROM parcel_disputes d
    LEFT JOIN parcels p ON p.id = d.parcel_id
    ${whereStr}
    ORDER BY d.created_at DESC
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;

  const results = await query(dataQuery, params);
  return {
    rows: results.rows,
    pagination: formatPaginationResponse(total, pagination.page, pagination.limit),
  };
}

module.exports = {
  createDispute,
  updateDispute,
  listDisputes,
  VALID_DISPUTE_STATUSES,
  VALID_COMPLAINANT_TYPES,
  VALID_CATEGORIES,
};
