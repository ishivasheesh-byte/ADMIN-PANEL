const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { sendToCustomer } = require('../services/pushService');

const CUSTOMER_SELECT = `
  u.id,
  u.full_name AS "name",
  u.email,
  u.phone,
  u.gender,
  u.dob,
  u.profile_photo_url AS "profilePhotoUrl",
  u.profile_photo_url AS "avatarUrl",
  u.aadhaar_number AS "aadhaarNumber",
  (u.aadhaar_number IS NOT NULL AND u.aadhaar_number <> '') AS "aadhaarVerified",
  (u.aadhaar_number IS NOT NULL AND u.aadhaar_number <> '') AS "isVerified",
  u.has_biometric AS "hasBiometric",
  u.current_location_address AS "currentLocationAddress",
  u.current_latitude AS "currentLatitude",
  u.current_longitude AS "currentLongitude",
  COALESCE(u.is_active, TRUE) AS "isActive",
  CASE WHEN COALESCE(u.is_active, TRUE) THEN 'active' ELSE 'suspended' END AS status,
  COALESCE(cw.balance, 0)::float8 AS "walletBalance",
  (SELECT count(*)::int FROM rides r WHERE r.customer_phone = u.phone) AS "totalRides",
  0::float8 AS "avgRating",
  u.created_at AS "createdAt",
  u.created_at AS "updatedAt"
`;

exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { search, status, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

    const where = ['1=1'];
    const params = [];
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      where.push(`(u.full_name ILIKE $${i} OR u.email ILIKE $${i} OR u.phone ILIKE $${i} OR u.id::text = $${i})`);
    }
    if (status === 'active') where.push('COALESCE(u.is_active, TRUE) = TRUE');
    else if (status === 'suspended') where.push('COALESCE(u.is_active, TRUE) = FALSE');

    const sortCol = sortBy === 'name' ? 'u.full_name' : sortBy === 'phone' ? 'u.phone' : 'u.created_at';
    const dir = String(sortOrder).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const base = `FROM users u LEFT JOIN customer_wallets cw ON cw.customer_phone = u.phone WHERE ${where.join(' AND ')}`;

    const [data, countRes] = await Promise.all([
      query(`SELECT ${CUSTOMER_SELECT} ${base} ORDER BY ${sortCol} ${dir} LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${base}`, params),
    ]);

    res.json({ success: true, data: data.rows, pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM users) AS "totalCustomers",
        (SELECT count(*)::int FROM users WHERE created_at >= NOW() - INTERVAL '7 days') AS "activeThisWeek",
        (SELECT count(*)::int FROM users WHERE created_at >= date_trunc('day', NOW())) AS "newRegistrationsToday",
        0::float8 AS "averageRating"
    `);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const customer = await q1(`
      SELECT u.id, u.full_name AS "name", u.email, u.phone, u.gender, u.dob,
        u.profile_photo_url AS "profilePhotoUrl",
        u.profile_photo_url AS "avatarUrl",
        u.aadhaar_number AS "aadhaarNumber",
        (u.aadhaar_number IS NOT NULL AND u.aadhaar_number <> '') AS "aadhaarVerified",
        (u.aadhaar_number IS NOT NULL AND u.aadhaar_number <> '') AS "isVerified",
        u.has_biometric AS "hasBiometric",
        u.current_location_address AS "currentLocationAddress",
        u.current_latitude AS "currentLatitude",
        u.current_longitude AS "currentLongitude",
        CASE WHEN COALESCE(u.is_active, TRUE) THEN 'active' ELSE 'suspended' END AS status,
        (SELECT count(*)::int FROM rides r WHERE r.customer_phone = u.phone) AS "totalRides",
        u.created_at AS "createdAt",
        u.created_at AS "updatedAt"
      FROM users u WHERE u.id = $1
    `, [id]);
    if (!customer) throw new AppError('Customer not found.', 404);

    const [wallet, rides, payments] = await Promise.all([
      q1(`SELECT * FROM customer_wallets WHERE customer_phone = $1`, [customer.phone]),
      query(`
        SELECT r.id, CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber", r.pickup_address AS "originAddress", r.drop_address AS "destAddress",
          r.status, r.estimated_fare::float8 AS "fareFinal", r.vehicle_type AS "vehicleType",
          r.created_at AS "createdAt"
        FROM rides r WHERE r.customer_phone = $1
        ORDER BY r.created_at DESC LIMIT 5
      `, [customer.phone]),
      query(`
        SELECT t.id, COALESCE(t.razorpay_payment_id, 'TXN-' || t.id) AS "transactionId",
          t.type, t.amount, t.status, t.description, t.created_at AS "createdAt"
        FROM customer_wallet_transactions t WHERE t.customer_phone = $1
        ORDER BY t.created_at DESC LIMIT 5
      `, [customer.phone]),
    ]);

    res.json({
      success: true,
      data: {
        ...customer,
        walletBalance: wallet?.balance || 0,
        wallet: wallet || { balance: 0 },
        rides: rides.rows,
        payments: payments.rows,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { name, email, phone, status } = req.body;
    const sets = [];
    const params = [];
    if (name) { params.push(name); sets.push(`full_name = $${params.length}`); }
    if (email) { params.push(email); sets.push(`email = $${params.length}`); }
    if (phone) { params.push(phone); sets.push(`phone = $${params.length}`); }
    if (status === 'active' || status === 'suspended') {
      params.push(status === 'active');
      sets.push(`is_active = $${params.length}`);
    }
    if (sets.length === 0) throw new AppError('No fields to update.', 400);

    params.push(req.params.id);
    const customer = await q1(`UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, full_name AS "name", email, phone, CASE WHEN COALESCE(is_active, TRUE) THEN 'active' ELSE 'suspended' END AS status`, params);
    if (!customer) throw new AppError('Customer not found.', 404);
    res.json({ success: true, message: 'Customer updated', data: customer });
  } catch (error) {
    next(error);
  }
};

exports.suspend = async (req, res, next) => {
  try {
    const customer = await q1(`UPDATE users SET is_active = FALSE WHERE id = $1 RETURNING id, phone, full_name AS "name"`, [req.params.id]);
    if (!customer) throw new AppError('Customer not found.', 404);
    sendToCustomer(customer.phone, 'Account Suspended', 'Your account has been suspended. Please contact support for more information.', { status: 'suspended' }).catch(() => {});
    res.json({ success: true, message: 'Customer suspended', data: { id: customer.id, status: 'suspended' } });
  } catch (error) {
    next(error);
  }
};

exports.activate = async (req, res, next) => {
  try {
    const customer = await q1(`UPDATE users SET is_active = TRUE WHERE id = $1 RETURNING id, phone, full_name AS "name"`, [req.params.id]);
    if (!customer) throw new AppError('Customer not found.', 404);
    sendToCustomer(customer.phone, 'Account Activated', 'Your account has been reactivated. You can now book rides.', { status: 'active' }).catch(() => {});
    res.json({ success: true, message: 'Customer activated', data: { id: customer.id, status: 'active' } });
  } catch (error) {
    next(error);
  }
};

exports.block = async (req, res, next) => {
  try {
    const customer = await q1(`UPDATE users SET is_active = FALSE WHERE id = $1 RETURNING id`, [req.params.id]);
    if (!customer) throw new AppError('Customer not found.', 404);
    res.json({ success: true, message: 'Customer blocked', data: { id: customer.id, status: 'suspended' } });
  } catch (error) {
    next(error);
  }
};

exports.exportCsv = async (req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT ${CUSTOMER_SELECT}
      FROM users u LEFT JOIN customer_wallets cw ON cw.customer_phone = u.phone
      ORDER BY u.created_at DESC
    `);

    const header = 'Name,Phone,Email,Wallet,Status,Rating,Created At\n';
    const body = rows.map((c) => {
      const rating = Number(c.avgRating || 0).toFixed(2);
      const created = c.createdAt ? new Date(c.createdAt).toISOString().split('T')[0] : '';
      return `"${(c.name || '').replace(/"/g, '""')}","${c.phone || ''}","${c.email || ''}","${c.walletBalance || 0}","${c.status || ''}","${rating}","${created}"`;
    }).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="customers.csv"');
    res.send(header + body);
  } catch (error) {
    next(error);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const customer = await q1(`
      UPDATE users SET is_active = FALSE, full_name = COALESCE(full_name, '') || ' (deleted)'
      WHERE id = $1 RETURNING id
    `, [req.params.id]);
    if (!customer) throw new AppError('Customer not found.', 404);
    res.json({ success: true, message: 'Customer deleted' });
  } catch (error) {
    next(error);
  }
};
