const { query, tx } = require('../config/pg');
const { logActivity } = require('../middleware/auth');

exports.list = async (req, res, next) => {
  try {
    const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 10000);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const result = await query(`
      SELECT c.id, c.title, c.description, c.coin_amount, c.target_type,
             c.target_user_type, c.target_user_ids, c.valid_from, c.valid_until,
             c.is_active, c.created_by, c.created_at,
             COUNT(u.id)::int AS total_assigned,
             COUNT(u.id) FILTER (WHERE u.is_scratched)::int AS total_scratched
      FROM admin_scratch_cards c
      LEFT JOIN user_scratch_cards u ON u.scratch_card_id = c.id
      GROUP BY c.id
      ORDER BY c.created_at DESC
      LIMIT $1 OFFSET $2
    `, [limit, (page - 1) * limit]);
    return res.json({
      status: 'success',
      data: result.rows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        coin_amount: Number(row.coinAmount),
        target_type: row.targetType,
        target_user_type: row.targetUserType,
        target_user_ids: row.targetUserIds,
        valid_from: row.validFrom,
        valid_until: row.validUntil,
        is_active: row.isActive,
        created_by: row.createdBy,
        created_at: row.createdAt,
        total_assigned: Number(row.totalAssigned),
        total_scratched: Number(row.totalScratched),
      })),
    });
  } catch (error) {
    return next(error);
  }
};

exports.create = async (req, res, next) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const description = body.description == null ? null : String(body.description).trim();
  const coinAmount = Number(body.coin_amount ?? body.coinAmount);
  const targetType = String(body.target_type ?? body.targetType ?? 'all_users');
  const targetUserType = String(body.target_user_type ?? body.targetUserType ?? 'both');
  const targetUserIds = body.target_user_ids ?? body.targetUserIds ?? [];
  const validFrom = body.valid_from ?? body.validFrom ?? new Date().toISOString();
  const validUntil = body.valid_until ?? body.validUntil ?? null;

  if (!title || title.length > 128) return res.status(400).json({ status: 'error', message: 'Title is required and must be at most 128 characters.' });
  if (!Number.isSafeInteger(coinAmount) || coinAmount <= 0) return res.status(400).json({ status: 'error', message: 'coin_amount must be a positive integer.' });
  if (!['all_users', 'new_users', 'custom_segment'].includes(targetType)) return res.status(400).json({ status: 'error', message: 'Invalid target_type.' });
  if (!['customer', 'driver', 'both'].includes(targetUserType)) return res.status(400).json({ status: 'error', message: 'Invalid target_user_type.' });
  if (!Array.isArray(targetUserIds) || targetUserIds.some((id) => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)) {
    return res.status(400).json({ status: 'error', message: 'target_user_ids must be an array of positive integer IDs.' });
  }
  if (targetType === 'custom_segment' && (!targetUserIds.length || !['customer', 'driver'].includes(targetUserType))) {
    return res.status(400).json({ status: 'error', message: 'custom_segment requires target_user_ids and target_user_type customer or driver.' });
  }
  const from = new Date(validFrom);
  const until = validUntil == null || validUntil === '' ? null : new Date(validUntil);
  if (Number.isNaN(from.getTime()) || (until && Number.isNaN(until.getTime())) || (until && until <= from)) {
    return res.status(400).json({ status: 'error', message: 'Campaign validity dates are invalid.' });
  }

  try {
    const campaign = await tx(async (db) => {
      const created = await db.q1(`
        INSERT INTO admin_scratch_cards
          (title, description, coin_amount, target_type, target_user_type,
           target_user_ids, valid_from, valid_until, created_by)
        VALUES ($1, $2, $3, $4, $5, $6::int[], $7, $8, $9)
        RETURNING *
      `, [title, description, coinAmount, targetType, targetUserType,
        targetUserIds.map(Number), from.toISOString(), until?.toISOString() || null, String(req.admin.id)]);

      if (targetType === 'all_users') {
        if (targetUserType === 'both' || targetUserType === 'customer') {
          await db.query(`
            INSERT INTO user_scratch_cards (user_type, user_id, scratch_card_id, coins_awarded)
            SELECT 'customer', id, $1, $2 FROM users
            WHERE COALESCE((to_jsonb(users)->>'is_active')::boolean, TRUE)
            ON CONFLICT (user_type, user_id, scratch_card_id) DO NOTHING
          `, [created.id, coinAmount]);
        }
        if (targetUserType === 'both' || targetUserType === 'driver') {
          await db.query(`
            INSERT INTO user_scratch_cards (user_type, user_id, scratch_card_id, coins_awarded)
            SELECT 'driver', id, $1, $2 FROM drivers
            WHERE COALESCE((to_jsonb(drivers)->>'is_active')::boolean, TRUE)
            ON CONFLICT (user_type, user_id, scratch_card_id) DO NOTHING
          `, [created.id, coinAmount]);
        }
      } else if (targetType === 'custom_segment') {
        await db.query(`
          INSERT INTO user_scratch_cards (user_type, user_id, scratch_card_id, coins_awarded)
          SELECT $1, ids.user_id, $2, $3
          FROM unnest($4::int[]) AS ids(user_id)
          ON CONFLICT (user_type, user_id, scratch_card_id) DO NOTHING
        `, [targetUserType, created.id, coinAmount, targetUserIds.map(Number)]);
      }
      const counts = await db.q1(`
        SELECT COUNT(*)::int AS total_assigned,
               COUNT(*) FILTER (WHERE is_scratched)::int AS total_scratched
        FROM user_scratch_cards WHERE scratch_card_id = $1
      `, [created.id]);
      return { ...created, ...counts };
    });

    await logActivity(req.admin.id, 'create', 'admin_scratch_card', campaign.id, req);
    return res.status(201).json({
      status: 'success',
      message: 'Scratch card campaign published successfully.',
      data: {
        id: campaign.id,
        title: campaign.title,
        description: campaign.description,
        coin_amount: Number(campaign.coinAmount),
        target: campaign.targetType,
        target_user_type: campaign.targetUserType,
        target_user_ids: campaign.targetUserIds,
        valid_from: campaign.validFrom,
        valid_until: campaign.validUntil,
        active: campaign.isActive,
        total_assigned: Number(campaign.totalAssigned),
        total_scratched: Number(campaign.totalScratched),
      },
    });
  } catch (error) {
    if (error.code === '42P01') {
      return res.status(503).json({ status: 'error', message: 'Scratch card tables are not installed.' });
    }
    return next(error);
  }
};

exports.deactivate = async (req, res, next) => {
  try {
    const result = await query(`
      UPDATE admin_scratch_cards SET is_active = FALSE
      WHERE id = $1::uuid AND is_active = TRUE
      RETURNING id
    `, [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ status: 'error', message: 'Scratch card campaign not found or already inactive.' });
    await logActivity(req.admin.id, 'deactivate', 'admin_scratch_card', req.params.id, req);
    return res.json({ status: 'success', message: 'Scratch card campaign deactivated.' });
  } catch (error) {
    if (error.code === '22P02') return res.status(400).json({ status: 'error', message: 'Invalid campaign ID.' });
    return next(error);
  }
};
