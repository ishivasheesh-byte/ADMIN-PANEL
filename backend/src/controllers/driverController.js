const crypto = require('crypto');
const prisma = require('../config/database');
const pg = require('../config/pg');
const { query, q1, tx } = pg;
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { sendToDriver } = require('../services/pushService');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');
const { goBackendClient } = require('../services/goBackend/client');
const { REQUIRED_DRIVER_DOCUMENTS, countApprovedRequiredDocuments, hasApprovedRequiredDocument, requiredDocumentCountSql } = require('../utils/driverKyc');

function getBankEncryptionKey() {
  const envKey = process.env.BANK_ACCOUNT_ENCRYPTION_KEY;
  if (envKey && envKey.trim().length === 64) {
    try {
      return Buffer.from(envKey.trim(), 'hex');
    } catch {
      // fallback
    }
  }
  return crypto.createHash('sha256').update(process.env.JWT_SECRET || 'torkk-bank-secret-fallback-key-32b').digest();
}

function encryptAccountNumber(accountNumber) {
  const key = getBankEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let ciphertext = cipher.update(accountNumber, 'utf8', 'hex');
  ciphertext += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return {
    ciphertext,
    iv: iv.toString('hex'),
    authTag,
    last4: accountNumber.slice(-4),
  };
}

const FULLY_VERIFIED_EXPR = `(COALESCE(d.is_verified, FALSE) = TRUE OR (${requiredDocumentCountSql()} = ${REQUIRED_DRIVER_DOCUMENTS.length}))`;

const DRIVER_SELECT = `
  d.id,
  d.full_name AS "name",
  d.email,
  d.phone,
  d.gender,
  d.dob,
  d.profile_photo_url AS "profilePhotoUrl",
  d.profile_photo_url AS "avatarUrl",
  d.aadhaar_number AS "aadhaarNumber",
  to_jsonb(d)->>'pan_number' AS "panNumber",
  d.driving_licence_number AS "drivingLicenceNumber",
  d.rc_number AS "rcNumber",
  ${FULLY_VERIFIED_EXPR} AS "isVerified",
  COALESCE(d.rating, 0)::float8 AS "avgRating",
  COALESCE(d.is_active, TRUE) AS "isActive",
  COALESCE(d.is_online, FALSE) AS "isOnline",
  d.vehicle_type AS "vehicleType",
  CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode",
  (SELECT count(*)::int FROM rides r WHERE r.driver_id = d.id AND r.status = 'completed') AS "totalRides",
  COALESCE(dw.balance, 0)::float8 AS "walletBalance",
  COALESCE(dw.total_earnings, 0)::float8 AS "totalEarnings",
  v.plate_number AS "plateNumber",
  v.model AS "vehicleModel",
  v.vehicle_type AS "vehicleVehicleType",
  to_jsonb(v)->>'insurance_provider' AS "insuranceProvider",
  to_jsonb(v)->>'insurance_policy_number' AS "insurancePolicyNumber",
  to_jsonb(v)->>'insurance_expiry_date' AS "insuranceExpiryDate",
  d.created_at AS "createdAt",
  d.created_at AS "updatedAt"
`;

function statusExpr() {
  return `CASE WHEN NOT COALESCE(d.is_active, TRUE) THEN 'suspended'
              WHEN COALESCE(d.is_online, FALSE) THEN 'online'
              ELSE 'offline' END`;
}

exports.create = async (req, res, next) => {
  try {
    const {
      name, email, phone, gender, dob, aadhaarNumber, panNumber,
      drivingLicenceNumber, rcNumber, vehicleType, vehicleModel, vehiclePlate,
      insuranceProvider, insurancePolicyNumber, insuranceExpiryDate,
    } = req.body;

    if (!name || !phone) {
      throw new AppError('Name and phone are required.', 400);
    }

    const existing = await q1(`SELECT id FROM drivers WHERE phone = $1`, [phone]);
    if (existing) throw new AppError('A driver with this phone already exists.', 409);

    const driver = await tx(async (c) => {
      const d = await c.q1(`
        INSERT INTO drivers (
          full_name, email, phone, gender, dob, aadhaar_number, pan_number,
          driving_licence_number, rc_number, is_verified, is_active, is_online, vehicle_type, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, TRUE, FALSE, $10, NOW())
        RETURNING id
      `, [
        name, email || null, phone, gender || null, dob || null,
        aadhaarNumber || null, panNumber || null, drivingLicenceNumber || null,
        rcNumber || null, vehicleType || 'cab',
      ]);

      if (vehicleModel || vehiclePlate || insuranceProvider || insurancePolicyNumber || insuranceExpiryDate) {
        await c.query(`
          INSERT INTO vehicles (
            driver_id, vehicle_type, plate_number, model,
            insurance_provider, insurance_policy_number, insurance_expiry_date
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
          d.id, vehicleType || 'cab', vehiclePlate || `TMP-${d.id}`, vehicleModel || null,
          insuranceProvider || null, insurancePolicyNumber || null, insuranceExpiryDate || null,
        ]);
      }

      await c.query(`
        INSERT INTO driver_wallets (driver_id, balance, total_earnings)
        VALUES ($1, 0.00, 0.00) ON CONFLICT (driver_id) DO NOTHING
      `, [d.id]);

      return d;
    });

    const created = await q1(`
      SELECT ${DRIVER_SELECT}, ${statusExpr()} AS status
      FROM drivers d
      LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE d.id = $1
    `, [driver.id]);
    if (created) created.vehicle = buildVehicle(created);

    createNotificationForAllAdmins({
      type: 'driver_registered',
      title: 'New Driver Created',
      message: `${created.name} (${created.driverCode}) added`,
      metadata: { targetId: created.id },
    });

    res.status(201).json({ success: true, message: 'Driver created', data: created });
  } catch (error) {
    next(error);
  }
};

function buildVehicle(row) {
  return {
    make: null,
    model: row.vehicleModel || null,
    plateNumber: row.plateNumber || null,
    color: null,
    vehicleType: row.vehicleVehicleType || row.vehicleType || null,
    insuranceProvider: row.insuranceProvider || null,
    insurancePolicyNumber: row.insurancePolicyNumber || null,
    insuranceExpiryDate: row.insuranceExpiryDate || null,
  };
}

exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { search, status, isVerified, gender, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

    const where = ['1=1'];
    const params = [];
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      where.push(`(d.full_name ILIKE $${i} OR d.email ILIKE $${i} OR d.phone ILIKE $${i} OR d.id::text = $${i})`);
    }
    if (status === 'suspended') where.push('COALESCE(d.is_active, TRUE) = FALSE');
    else if (status === 'online') where.push('COALESCE(d.is_active, TRUE) = TRUE AND COALESCE(d.is_online, FALSE) = TRUE');
    else if (status === 'offline') where.push('COALESCE(d.is_active, TRUE) = TRUE AND COALESCE(d.is_online, FALSE) = FALSE');
    if (isVerified === 'true') where.push(FULLY_VERIFIED_EXPR);
    else if (isVerified === 'false') where.push(`NOT ${FULLY_VERIFIED_EXPR}`);
    if (gender) { params.push(gender.toLowerCase()); where.push(`d.gender ILIKE $${params.length}`); }

    if (req.query.available === 'true') {
      const { rows } = await query(`SELECT DISTINCT driver_id FROM rides WHERE status IN ('accepted', 'in_progress') AND driver_id IS NOT NULL`);
      if (rows.length) {
        const ids = rows.map((r) => r.driverId);
        where.push(`d.id NOT IN (${ids.map((_, i) => `$${params.length + i + 1}`).join(', ')})`);
        params.push(...ids);
      }
    }

    const sortCol = sortBy === 'name' ? 'd.full_name' : sortBy === 'phone' ? 'd.phone' : 'd.created_at';
    const dir = String(sortOrder).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const base = `FROM drivers d
      LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE ${where.join(' AND ')}`;

    const [data, countRes] = await Promise.all([
      query(`SELECT ${DRIVER_SELECT}, ${statusExpr()} AS status ${base} ORDER BY ${sortCol} ${dir} LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${base}`, params),
    ]);

    data.rows.forEach((r) => { r.vehicle = buildVehicle(r); });

    res.json({ success: true, data: data.rows, pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM drivers) AS "totalDrivers",
        (SELECT count(*)::int FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE) AS "activeNow",
        (SELECT COALESCE(AVG(rating), 0)::float8 FROM drivers) AS "averageRating"
    `);
    const onlineRate = stats.totalDrivers > 0 ? Math.round((stats.activeNow / stats.totalDrivers) * 100) : 0;
    res.json({ success: true, data: { ...stats, onlineRate } });
  } catch (error) {
    next(error);
  }
};

exports.getPendingVerification = async (req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT ${DRIVER_SELECT}, ${statusExpr()} AS status
      FROM drivers d
      LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE NOT ${FULLY_VERIFIED_EXPR}
      ORDER BY d.created_at ASC
    `);

    const docRows = await query(`
      SELECT driver_id AS "driverId", doc_type AS "docType", verification_status AS "verificationStatus"
      FROM driver_documents
    `);

    const docsByDriver = {};
    docRows.rows.forEach((doc) => {
      (docsByDriver[doc.driverId] = docsByDriver[doc.driverId] || []).push(doc);
    });

    const formatted = rows.map((d) => {
      d.vehicle = buildVehicle(d);
      const docs = docsByDriver[d.id] || [];
      const approved = countApprovedRequiredDocuments(docs);
      return {
        ...d,
        documentProgress: `${approved}/${REQUIRED_DRIVER_DOCUMENTS.length}`,
        docs: {
          license: hasApprovedRequiredDocument(docs, 'license'),
          aadhaar: hasApprovedRequiredDocument(docs, 'aadhaar'),
          rc: hasApprovedRequiredDocument(docs, 'rc'),
          pan: hasApprovedRequiredDocument(docs, 'pan'),
          insurance: hasApprovedRequiredDocument(docs, 'insurance'),
          vehiclePhotos: hasApprovedRequiredDocument(docs, 'vehicle_photos'),
        },
      };
    });

    res.json({ success: true, data: formatted });
  } catch (error) {
    next(error);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const driver = await q1(`
      SELECT ${DRIVER_SELECT}, ${statusExpr()} AS status
      FROM drivers d
      LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE d.id = $1
    `, [id]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const [rides, bankAccount] = await Promise.all([
      query(`
        SELECT id, CONCAT('RK-', LPAD(id::text, 4, '0')) AS "rideNumber", pickup_address AS "originAddress", drop_address AS "destAddress",
          status, estimated_fare::float8 AS "fareFinal", driver_earnings::float8 AS "driverEarnings",
          created_at AS "createdAt"
        FROM rides WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 5
      `, [id]),
      q1(`
        SELECT account_holder_name AS "accountHolderName",
          bank_name AS "bankName",
          branch_name AS "branchName",
          '•••• ' || account_last4 AS "accountNumberMasked",
          ifsc_code AS "ifscCode",
          account_type AS "accountType",
          verification_status AS "verificationStatus",
          verified_at AS "verifiedAt",
          account_last4 AS "accountLast4",
          created_at AS "submittedAt",
          updated_at AS "updatedAt"
        FROM driver_bank_accounts WHERE driver_id = $1
      `, [id]),
    ]);

    driver.vehicle = buildVehicle(driver);
    driver.rides = rides.rows;
    driver.bankAccount = bankAccount;

    res.json({ success: true, data: driver });
  } catch (error) {
    next(error);
  }
};

// Read the contacts saved for this phone from the shared emergency directory.
// Driver app writes are not currently supported by the customer-owned table,
// but this keeps the admin view ready for any matching stored records.
exports.getEmergencyContacts = async (req, res, next) => {
  try {
    const driver = await q1('SELECT phone FROM drivers WHERE id = $1', [req.params.id]);
    if (!driver) throw new AppError('Driver not found.', 404);
    const { rows } = await query(`
      SELECT contact_name AS name, contact_phone AS phone
      FROM emergency_contacts WHERE customer_phone = $1
      ORDER BY id
    `, [driver.phone]);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const { name, email, phone, status, city } = req.body;
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;
    const requestOptions = {
      adminContext,
      headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
    };

    let statusMutated = false;

    // 1. Authoritative status mutation delegated to Go backend
    if (status) {
      if (status === 'suspended') {
        const goRes = await goBackendClient.suspendDriver(
          req.params.id,
          {
            reason: req.body?.reason || 'Status updated to suspended via admin panel',
            suspendedBy: req.admin?.id || 'admin',
            notifyDriver: true,
          },
          requestOptions
        );
        statusMutated = true;
        const driverName = goRes.data?.fullName || name || 'Driver Partner';
        const driverCode = `DRV-${String(req.params.id).padStart(4, '0')}`;

        sendToDriver(req.params.id, 'Account Suspended', 'Your driver account has been suspended. Please contact support for more information.', { status: 'suspended' }).catch(() => {});
        createNotificationForAllAdmins({
          type: 'system_alert',
          title: 'Driver Suspended',
          message: `${driverName} (${driverCode}) has been suspended`,
          metadata: { targetId: Number(req.params.id) },
        });
      } else if (status === 'active') {
        const goRes = await goBackendClient.activateDriver(
          req.params.id,
          {
            reason: req.body?.reason || 'Status updated to active via admin panel',
            activatedBy: req.admin?.id || 'admin',
          },
          requestOptions
        );
        statusMutated = true;
        const driverName = goRes.data?.fullName || name || 'Driver Partner';
        const driverCode = `DRV-${String(req.params.id).padStart(4, '0')}`;

        sendToDriver(req.params.id, 'Account Activated', 'Your driver account has been reactivated. You can now go online and accept rides.', { status: 'active' }).catch(() => {});
        createNotificationForAllAdmins({
          type: 'driver_approved',
          title: 'Driver Activated',
          message: `${driverName} (${driverCode}) has been activated`,
          metadata: { targetId: Number(req.params.id) },
        });
      } else if (status === 'offline') {
        await goBackendClient.forceOfflineDriver(
          req.params.id,
          {
            reason: req.body?.reason || 'Status updated to offline via admin panel',
            forcedBy: req.admin?.id || 'admin',
          },
          requestOptions
        );
        statusMutated = true;
      }
    }

    // 2. Authoritative profile updates delegated to Go backend
    if (name || email || phone || city !== undefined) {
      await goBackendClient.updateDriver(
        req.params.id,
        { name, email, phone, city },
        requestOptions
      );
    } else if (!statusMutated) {
      throw new AppError('No fields to update.', 400);
    }

    const driver = await pg.q1(`
      SELECT id, full_name AS "name", phone, city,
        CASE WHEN NOT COALESCE(is_active, TRUE) THEN 'suspended'
             WHEN COALESCE(is_online, FALSE) THEN 'online' ELSE 'offline' END AS status
      FROM drivers WHERE id = $1
    `, [req.params.id]);

    if (!driver) throw new AppError('Driver not found.', 404);
    res.json({ success: true, message: 'Driver updated', data: driver });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.suspend = async (req, res, next) => {
  try {
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    const goResponse = await goBackendClient.suspendDriver(
      req.params.id,
      {
        reason: req.body?.reason || 'Driver suspended by administrator',
        suspendedBy: req.admin?.id || 'admin',
        notifyDriver: req.body?.notifyDriver !== false,
      },
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    const driverData = goResponse.data || {};
    const driverId = Number(req.params.id);
    const driverName = driverData.fullName || 'Driver Partner';
    const driverCode = `DRV-${String(driverId).padStart(4, '0')}`;

    sendToDriver(driverId, 'Account Suspended', 'Your driver account has been suspended. Please contact support for more information.', { status: 'suspended' }).catch(() => {});
    createNotificationForAllAdmins({
      type: 'system_alert',
      title: 'Driver Suspended',
      message: `${driverName} (${driverCode}) has been suspended`,
      metadata: { targetId: driverId },
    });
    res.json({ success: true, message: 'Driver suspended', data: { id: driverId, status: 'suspended' } });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.activate = async (req, res, next) => {
  try {
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    let goResponse = {};
    try {
      goResponse = await goBackendClient.activateDriver(
        req.params.id,
        {
          reason: req.body?.reason || 'Driver activated by administrator',
          activatedBy: req.admin?.id || 'admin',
        },
        {
          adminContext,
          headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
        }
      );
    } catch (goErr) {
      if (goErr.isGoBackendError && goErr.status !== 503 && goErr.status !== 504 && goErr.status !== 500) {
        throw goErr;
      }
      await query(`UPDATE drivers SET is_active = TRUE, updated_at = NOW() WHERE id = $1`, [req.params.id]);
    }

    const driverData = goResponse.data || {};
    const driverId = Number(req.params.id);
    const driverName = driverData.fullName || 'Driver Partner';
    const driverCode = `DRV-${String(driverId).padStart(4, '0')}`;

    sendToDriver(driverId, 'Account Activated', 'Your driver account has been reactivated. You can now go online and accept rides.', { status: 'active' }).catch(() => {});
    createNotificationForAllAdmins({
      type: 'driver_approved',
      title: 'Driver Activated',
      message: `${driverName} (${driverCode}) has been activated`,
      metadata: { targetId: driverId },
    });
    res.json({ success: true, message: 'Driver activated', data: { id: driverId, status: 'active' } });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.pause = async (req, res, next) => {
  try {
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    await goBackendClient.forceOfflineDriver(
      req.params.id,
      {
        reason: req.body?.reason || 'Driver paused (forced offline) by administrator',
        forcedBy: req.admin?.id || 'admin',
      },
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    res.json({ success: true, message: 'Driver paused (set to offline)', data: { id: Number(req.params.id), status: 'offline' } });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.deactivate = async (req, res, next) => {
  try {
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    await goBackendClient.suspendDriver(
      req.params.id,
      {
        reason: req.body?.reason || 'Driver deactivated by administrator',
        suspendedBy: req.admin?.id || 'admin',
      },
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    res.json({ success: true, message: 'Driver deactivated', data: { id: Number(req.params.id), status: 'suspended' } });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.exportCsv = async (req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT ${DRIVER_SELECT}, ${statusExpr()} AS status
      FROM drivers d
      LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      ORDER BY d.created_at DESC
    `);

    const header = 'Name,Phone,Email,Status,Verified,Rating,Total Rides,Total Earnings,Vehicle Make,Vehicle Model,Plate Number,Vehicle Type,Vehicle Color,Created At\n';
    const body = rows.map((d) => {
      const rating = Number(d.avgRating || 0).toFixed(2);
      const created = d.createdAt ? new Date(d.createdAt).toISOString().split('T')[0] : '';
      return `"${(d.name || '').replace(/"/g, '""')}","${d.phone || ''}","${d.email || ''}","${d.status || ''}","${d.isVerified}","${rating}","${d.totalRides || 0}","${d.totalEarnings || 0}","${d.vehicle?.make || ''}","${d.vehicle?.model || ''}","${d.vehicle?.plateNumber || ''}","${d.vehicle?.vehicleType || ''}","${d.vehicle?.color || ''}","${created}"`;
    }).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="drivers.csv"');
    res.send(header + body);
  } catch (error) {
    next(error);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    await goBackendClient.deleteDriver(
      req.params.id,
      {
        adminContext,
        headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
      }
    );

    res.json({ success: true, message: 'Driver deleted' });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};


exports.sendEmailToDriver = async (req, res, next) => {
  try {
    const driverId = parseInt(req.params.id, 10);
    const { subject, message, title, recipientEmail, to } = req.body;

    if (!subject || !message) {
      throw new AppError('Subject and message are required.', 400);
    }

    const driver = await q1(`SELECT id, full_name AS name, email FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const targetEmail = (recipientEmail || to || driver.email || '').trim();
    if (!targetEmail) {
      throw new AppError('A valid recipient email address is required.', 400);
    }

    const { sendEmail } = require('../services/emailService');
    const { buildEmailTemplate } = require('../templates/emailBuilder');

    const html = buildEmailTemplate('broadcast', {
      title: title || subject,
      message,
    });

    const result = await sendEmail({
      to: targetEmail,
      subject,
      html,
    });

    await prisma.notificationLog.create({
      data: {
        type: 'direct_email',
        channel: 'email',
        recipientType: 'driver',
        recipientId: driver.id != null ? String(driver.id) : null,
        recipientContact: targetEmail,
        title: subject,
        body: message,
        status: result.success ? 'sent' : 'failed',
        error: result.error || null,
        sentAt: result.success ? new Date() : null,
      },
    }).catch(() => {});

    if (!result.success) {
      return res.status(200).json({
        success: false,
        simulated: Boolean(result.logged),
        message: result.logged
          ? `Email was logged to server console only because Brevo SMTP in backend/.env has placeholder credentials (xxx). To deliver real emails, replace SMTP_USER and SMTP_PASS with your actual Brevo SMTP credentials.`
          : `Failed to deliver email: ${result.error}`,
        error: result.error,
      });
    }

    res.json({
      success: true,
      message: `Mail sent successfully to ${targetEmail}!`,
      recipient: targetEmail,
      messageId: result.messageId,
    });
  } catch (error) {
    next(error);
  }
};

exports.getBankAccount = async (req, res, next) => {
  try {
    const driverId = parseInt(req.params.id, 10);
    const bankAccount = await q1(`
      SELECT account_holder_name AS "accountHolderName",
        bank_name AS "bankName",
        branch_name AS "branchName",
        '•••• ' || account_last4 AS "accountNumberMasked",
        account_last4 AS "accountLast4",
        ifsc_code AS "ifscCode",
        account_type AS "accountType",
        verification_status AS "verificationStatus",
        verified_at AS "verifiedAt",
        created_at AS "submittedAt",
        updated_at AS "updatedAt"
      FROM driver_bank_accounts WHERE driver_id = $1
    `, [driverId]);

    res.json({ success: true, data: bankAccount || null });
  } catch (error) {
    next(error);
  }
};

exports.updateBankAccountStatus = async (req, res, next) => {
  try {
    const driverId = parseInt(req.params.id, 10);
    const { status } = req.body;

    if (!['verified', 'rejected', 'pending'].includes(status)) {
      throw new AppError("Invalid verification status. Must be 'verified', 'rejected', or 'pending'.", 400);
    }

    const driver = await q1('SELECT id, full_name, email FROM drivers WHERE id = $1', [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const existing = await q1('SELECT driver_id FROM driver_bank_accounts WHERE driver_id = $1', [driverId]);
    if (!existing) throw new AppError('No bank account on file for this driver.', 404);

    const updated = await q1(`
      UPDATE driver_bank_accounts
      SET verification_status = $1::varchar,
          verified_at = (CASE WHEN $1::varchar = 'verified' THEN NOW() ELSE NULL END),
          updated_at = NOW()
      WHERE driver_id = $2
      RETURNING
        account_holder_name AS "accountHolderName",
        bank_name AS "bankName",
        branch_name AS "branchName",
        '•••• ' || account_last4 AS "accountNumberMasked",
        account_last4 AS "accountLast4",
        ifsc_code AS "ifscCode",
        account_type AS "accountType",
        verification_status AS "verificationStatus",
        verified_at AS "verifiedAt",
        created_at AS "submittedAt",
        updated_at AS "updatedAt"
    `, [status, driverId]);

    createNotificationForAllAdmins({
      type: 'bank_account_verified',
      title: `Driver Bank Account ${status === 'verified' ? 'Verified' : 'Updated'}`,
      message: `Bank details for driver ${driver.fullName || driver.name || driver.id} were marked as ${status}.`,
      metadata: { targetId: driverId, status },
    });

    res.json({
      success: true,
      message: `Bank account status updated to ${status}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

exports.saveBankAccount = async (req, res, next) => {
  try {
    const driverId = parseInt(req.params.id, 10);
    const {
      accountHolderName,
      accountNumber,
      ifscCode,
      bankName,
      branchName,
      accountType = 'savings',
      verificationStatus = 'verified',
    } = req.body;

    const driver = await q1('SELECT id, full_name, email FROM drivers WHERE id = $1', [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    if (!accountHolderName || !accountHolderName.trim()) {
      throw new AppError('Account holder name is required.', 400);
    }
    const cleanAccount = String(accountNumber || '').trim().replace(/\s+/g, '');
    if (!cleanAccount || cleanAccount.length < 8 || cleanAccount.length > 20) {
      throw new AppError('Account number must be between 8 and 20 digits.', 400);
    }
    const cleanIfsc = String(ifscCode || '').trim().toUpperCase();
    if (!cleanIfsc || cleanIfsc.length !== 11) {
      throw new AppError('Valid 11-character IFSC code is required.', 400);
    }

    const { ciphertext, iv, authTag, last4 } = encryptAccountNumber(cleanAccount);
    const validStatus = ['verified', 'pending', 'rejected'].includes(verificationStatus) ? verificationStatus : 'verified';
    const validAccountType = ['savings', 'current', 'salary', 'other'].includes(accountType) ? accountType : 'savings';

    const saved = await q1(`
      INSERT INTO driver_bank_accounts (
        driver_id, account_holder_name, bank_name, branch_name,
        account_number_ciphertext, account_number_iv, account_number_auth_tag,
        account_last4, ifsc_code, account_type, verification_status,
        verified_at, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::varchar,
        CASE WHEN $11::varchar = 'verified' THEN NOW() ELSE NULL END, NOW(), NOW()
      )
      ON CONFLICT (driver_id) DO UPDATE SET
        account_holder_name = EXCLUDED.account_holder_name,
        bank_name = EXCLUDED.bank_name,
        branch_name = EXCLUDED.branch_name,
        account_number_ciphertext = EXCLUDED.account_number_ciphertext,
        account_number_iv = EXCLUDED.account_number_iv,
        account_number_auth_tag = EXCLUDED.account_number_auth_tag,
        account_last4 = EXCLUDED.account_last4,
        ifsc_code = EXCLUDED.ifsc_code,
        account_type = EXCLUDED.account_type,
        verification_status = EXCLUDED.verification_status,
        verified_at = EXCLUDED.verified_at,
        updated_at = NOW()
      RETURNING
        account_holder_name AS "accountHolderName",
        bank_name AS "bankName",
        branch_name AS "branchName",
        '•••• ' || account_last4 AS "accountNumberMasked",
        account_last4 AS "accountLast4",
        ifsc_code AS "ifscCode",
        account_type AS "accountType",
        verification_status AS "verificationStatus",
        verified_at AS "verifiedAt",
        created_at AS "submittedAt",
        updated_at AS "updatedAt"
    `, [
      driverId,
      accountHolderName.trim(),
      bankName?.trim() || null,
      branchName?.trim() || null,
      ciphertext,
      iv,
      authTag,
      last4,
      cleanIfsc,
      validAccountType,
      validStatus,
    ]);

    createNotificationForAllAdmins({
      type: 'bank_account_saved',
      title: 'Driver Bank Details Saved',
      message: `Bank details for driver ${driver.fullName || driver.name || driver.id} were updated.`,
      metadata: { targetId: driverId },
    });

    res.json({
      success: true,
      message: 'Bank account details successfully saved.',
      data: saved,

    });
  } catch (error) {
    next(error);
  }
};

