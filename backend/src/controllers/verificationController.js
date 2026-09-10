const { query, q1, tx } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { uploadToCloudinary } = require('../services/uploadService');
const { sendToDriver } = require('../services/pushService');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');

const DOC_STATUS_MAP = { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected' };
const DOC_KEY = { AADHAAR: 'aadhaar', DRIVING_LICENCE: 'license', RC_BOOK: 'rc', POLICE_CLEARANCE: 'police' };

exports.getAll = async (req, res, next) => {
  try {
    const { status, city } = req.query;

    const where = ['1=1'];
    const params = [];
    if (status) {
      const st = String(status).toUpperCase();
      params.push(st);
      where.push(`EXISTS (SELECT 1 FROM driver_documents dd WHERE dd.driver_id = d.id AND dd.verification_status = $${params.length})`);
    } else {
      where.push('COALESCE(d.is_verified, FALSE) = FALSE');
    }

    const { rows } = await query(`
      SELECT d.id, d.full_name AS "name", d.email, d.phone, d.gender,
        d.profile_photo_url AS "profilePhotoUrl",
        COALESCE(d.is_verified, FALSE) AS "isVerified",
        COALESCE(d.rating, 0) AS "avgRating",
        CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode",
        d.created_at AS "createdAt",
        v.plate_number AS "plateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType"
      FROM drivers d
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE ${where.join(' AND ')}
      ORDER BY d.created_at ASC
    `, params);

    const docRows = await query(`SELECT driver_id AS "driverId", doc_id AS "id", doc_type AS "documentType", verification_status AS "verificationStatus", extracted_data AS "extractedData", uploaded_at AS "createdAt" FROM driver_documents`);
    const docsByDriver = {};
    docRows.rows.forEach((doc) => (docsByDriver[doc.driverId] = docsByDriver[doc.driverId] || []).concat([{ ...doc, status: DOC_STATUS_MAP[doc.verificationStatus] || 'pending', documentUrl: null }]));

    const formatted = rows.map((d) => {
      const docs = docsByDriver[d.id] || [];
      const approved = docs.filter((doc) => doc.verificationStatus === 'APPROVED').length;
      const total = docs.length || 4;
      const has = (t) => docs.some((doc) => doc.documentType === t && doc.verificationStatus === 'APPROVED');
      return {
        ...d,
        vehicle: { make: null, model: d.vehicleModel, plateNumber: d.plateNumber, color: null, vehicleType: d.vehicleType },
        documents: docs,
        documentProgress: `${approved}/${total}`,
        docs: {
          license: has('DRIVING_LICENCE'),
          aadhaar: has('AADHAAR'),
          rc: false,
          police: false,
        },
      };
    });

    res.json({ success: true, data: formatted });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS "pendingReview",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'APPROVED') AS "approvedToday",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'REJECTED') AS "rejectedFlags"
    `);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

exports.getByDriver = async (req, res, next) => {
  try {
    const driverId = parseInt(req.params.driverId, 10);
    const driver = await q1(`
      SELECT d.id, d.full_name AS "name", d.email, d.phone, d.gender,
        d.profile_photo_url AS "profilePhotoUrl", COALESCE(d.is_verified, FALSE) AS "isVerified",
        CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode", d.created_at AS "createdAt",
        v.plate_number AS "plateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType"
      FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE d.id = $1
    `, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const { rows: documents } = await query(`
      SELECT doc_id AS "id", doc_type AS "documentType", extracted_data AS "extractedData",
        verification_status AS "verificationStatus", uploaded_at AS "createdAt"
      FROM driver_documents WHERE driver_id = $1 ORDER BY uploaded_at DESC
    `, [driverId]);

    driver.vehicle = { make: null, model: driver.vehicleModel, plateNumber: driver.plateNumber, color: null, vehicleType: driver.vehicleType };
    driver.documents = documents.map((doc) => ({ ...doc, status: DOC_STATUS_MAP[doc.verificationStatus] || 'pending' }));

    res.json({ success: true, data: driver });
  } catch (error) {
    next(error);
  }
};

exports.uploadDocument = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const { documentType, documentUrl: bodyUrl } = req.body;

    const driver = await q1(`SELECT id FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    let documentUrl = bodyUrl;
    if (req.file) {
      const uploadedUrl = await uploadToCloudinary(req.file, `torkk/kyc/${driverId}`);
      if (uploadedUrl) documentUrl = uploadedUrl;
    }
    if (!documentUrl) throw new AppError('Document URL or file is required.', 400);

    const doc = await q1(`
      INSERT INTO driver_documents (driver_id, doc_type, extracted_data, verification_status, uploaded_at)
      VALUES ($1, $2, NULL, 'PENDING', NOW())
      RETURNING doc_id AS "id", doc_type AS "documentType", verification_status AS "verificationStatus", uploaded_at AS "createdAt"
    `, [driverId, (documentType || '').toUpperCase()]);

    res.status(201).json({ success: true, message: 'Document uploaded', data: { ...doc, documentUrl, status: 'pending' } });
  } catch (error) {
    next(error);
  }
};

exports.approveDocument = async (req, res, next) => {
  try {
    const doc = await q1(`
      UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW()
      WHERE doc_id = $1 RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "documentType", verification_status AS "verificationStatus"
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);

    await prismaNotificationLog({
      type: 'verification_approved',
      recipientType: 'driver',
      recipientId: String(doc.driverId),
      title: 'Document Approved',
      body: `Your ${doc.documentType.replace(/_/g, ' ').toLowerCase()} has been approved.`,
    });

    sendToDriver(doc.driverId, 'Document Approved', `Your ${doc.documentType.replace(/_/g, ' ').toLowerCase()} has been approved.`, { documentType: doc.documentType, status: 'approved' }).catch(() => {});

    res.json({ success: true, message: 'Document approved', data: doc });
  } catch (error) {
    next(error);
  }
};

exports.rejectDocument = async (req, res, next) => {
  try {
    const doc = await q1(`
      UPDATE driver_documents SET verification_status = 'REJECTED', uploaded_at = NOW()
      WHERE doc_id = $1 RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "documentType", verification_status AS "verificationStatus"
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);

    const reason = req.body.reason || 'Does not meet requirements';

    await prismaNotificationLog({
      type: 'verification_rejected',
      recipientType: 'driver',
      recipientId: String(doc.driverId),
      title: 'Document Rejected',
      body: `Your ${doc.documentType.replace(/_/g, ' ').toLowerCase()} was rejected. Reason: ${reason}`,
    });

    sendToDriver(doc.driverId, 'Document Rejected', `Your ${doc.documentType.replace(/_/g, ' ').toLowerCase()} was rejected. Reason: ${reason}`, { documentType: doc.documentType, status: 'rejected', reason }).catch(() => {});

    res.json({ success: true, message: 'Document rejected', data: { ...doc, rejectionReason: reason } });
  } catch (error) {
    next(error);
  }
};

exports.requestReupload = async (req, res, next) => {
  try {
    const doc = await q1(`
      UPDATE driver_documents SET verification_status = 'PENDING', uploaded_at = NOW()
      WHERE doc_id = $1 RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "documentType", verification_status AS "verificationStatus"
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);
    res.json({ success: true, message: 'Re-upload requested', data: doc });
  } catch (error) {
    next(error);
  }
};

exports.approveDriver = async (req, res, next) => {
  try {
    const { driverId } = req.params;

    await tx(async (c) => {
      await c.query(`UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW() WHERE driver_id = $1`, [driverId]);
      await c.query(`UPDATE drivers SET is_verified = TRUE WHERE id = $1`, [driverId]);
    });

    await prismaNotificationLog({
      type: 'verification_approved',
      recipientType: 'driver',
      recipientId: String(driverId),
      title: 'Account Verified',
      body: 'Your account has been fully verified. You can now go online and accept rides.',
    });

    sendToDriver(driverId, 'Account Verified', 'Your account has been fully verified. You can now go online and accept rides.', { status: 'verified' }).catch(() => {});

    res.json({ success: true, message: 'Driver approved successfully' });
  } catch (error) {
    next(error);
  }
};

exports.rejectDriver = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const reason = req.body.reason || 'Failed verification';

    await query(`UPDATE driver_documents SET verification_status = 'REJECTED', uploaded_at = NOW() WHERE driver_id = $1`, [driverId]);

    const driver = await q1(`SELECT id, full_name AS "name", CONCAT('DRV-', LPAD(id::text, 4, '0')) AS "driverCode" FROM drivers WHERE id = $1`, [driverId]);

    createNotificationForAllAdmins({
      type: 'driver_rejected',
      title: 'Driver Rejected',
      message: `${driver?.name || 'Unknown'} (${driver?.driverCode || driverId}) verification rejected: ${reason}`,
      metadata: { targetId: String(driverId) },
    });

    res.json({ success: true, message: 'Driver rejected' });
  } catch (error) {
    next(error);
  }
};

exports.getDocument = async (req, res, next) => {
  try {
    const doc = await q1(`
      SELECT dd.doc_id AS "id", dd.doc_type AS "documentType", dd.extracted_data AS "extractedData",
        dd.verification_status AS "verificationStatus", dd.uploaded_at AS "createdAt",
        d.id AS "driverId", d.full_name AS "driverName", CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode"
      FROM driver_documents dd LEFT JOIN drivers d ON d.id = dd.driver_id
      WHERE dd.doc_id = $1
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);
    doc.driver = { id: doc.driverId, name: doc.driverName, driverCode: doc.driverCode };
    res.json({ success: true, data: doc });
  } catch (error) {
    next(error);
  }
};

async function prismaNotificationLog({ type, recipientType, recipientId, title, body }) {
  try {
    const prisma = require('../config/database');
    await prisma.notificationLog.create({
      data: { type, channel: 'in_app', recipientType, recipientId, title, body, status: 'sent', sentAt: new Date() },
    });
  } catch {}
}
