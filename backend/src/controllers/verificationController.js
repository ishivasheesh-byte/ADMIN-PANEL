const { query, q1, tx } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { uploadToCloudinary } = require('../services/uploadService');
const { sendToDriver } = require('../services/pushService');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');

const DOC_STATUS_MAP = { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected' };
const DOC_KEY = { AADHAAR: 'aadhaar', DRIVING_LICENCE: 'license', RC_BOOK: 'rc', POLICE_CLEARANCE: 'police' };

function extractDocumentUrl(extractedData) {
  if (!extractedData) return null;
  let data = extractedData;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (typeof data !== 'object' || data === null) return null;
  return data.documentUrl || data.url || data.secure_url || data.fileUrl || data.document_url || data.file_url || null;
}

function toFrontendDocType(type) {
  if (!type) return '';
  const upper = String(type).toUpperCase().trim();
  if (upper === 'DRIVING_LICENCE' || upper === 'DRIVING_LICENSE' || upper === 'LICENSE') return 'license';
  if (upper === 'AADHAAR' || upper === 'AADHAR') return 'aadhaar';
  if (upper === 'RC_BOOK' || upper === 'RC') return 'rc_book';
  if (upper === 'POLICE_CLEARANCE' || upper === 'POLICE') return 'police_clearance';
  if (upper === 'INSURANCE' || upper === 'VEHICLE_INSURANCE') return 'insurance';
  return type.toLowerCase();
}

function toDbDocType(type) {
  if (!type) return '';
  const lower = String(type).toLowerCase().trim();
  if (lower === 'license' || lower === 'driving_licence' || lower === 'driving_license') return 'DRIVING_LICENCE';
  if (lower === 'aadhaar' || lower === 'aadhar') return 'AADHAAR';
  if (lower === 'rc' || lower === 'rc_book') return 'RC_BOOK';
  if (lower === 'police' || lower === 'police_clearance') return 'POLICE_CLEARANCE';
  if (lower === 'insurance' || lower === 'vehicle_insurance') return 'INSURANCE';
  return type.toUpperCase();
}

exports.extractDocumentUrl = extractDocumentUrl;
exports.toFrontendDocType = toFrontendDocType;
exports.toDbDocType = toDbDocType;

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

    const docRows = await query(`SELECT driver_id AS "driverId", doc_id AS "id", doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData", uploaded_at AS "createdAt" FROM driver_documents`);
    const docsByDriver = {};
    docRows.rows.forEach((doc) => {
      const documentUrl = extractDocumentUrl(doc.extractedData);
      if (!docsByDriver[doc.driverId]) {
        docsByDriver[doc.driverId] = [];
      }
      docsByDriver[doc.driverId].push({
        ...doc,
        docType: doc.docType,
        documentType: toFrontendDocType(doc.docType),
        status: DOC_STATUS_MAP[doc.verificationStatus] || 'pending',
        documentUrl,
      });
    });

    const formatted = rows.map((d) => {
      const docs = docsByDriver[d.id] || [];
      const approved = docs.filter((doc) => doc.verificationStatus === 'APPROVED').length;
      const total = docs.length || 4;
      const has = (t) => docs.some((doc) => (doc.docType === t || doc.documentType === toFrontendDocType(t)) && doc.verificationStatus === 'APPROVED');
      return {
        ...d,
        vehicle: { make: null, model: d.vehicleModel, plateNumber: d.plateNumber, color: null, vehicleType: d.vehicleType },
        documents: docs,
        documentProgress: `${approved}/${total}`,
        docs: {
          license: has('DRIVING_LICENCE'),
          aadhaar: has('AADHAAR'),
          rc: has('RC_BOOK'),
          police: has('POLICE_CLEARANCE'),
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
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS "waitingReview",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS "pendingReview",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'APPROVED' AND uploaded_at >= CURRENT_DATE) AS "approvedToday",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'REJECTED') AS "rejected",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'REJECTED') AS "rejectedFlags",
        (SELECT count(DISTINCT d.id)::int FROM drivers d LEFT JOIN driver_documents dd ON dd.driver_id = d.id WHERE dd.doc_id IS NULL) AS "documentsMissing"
    `);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

exports.getByDriver = async (req, res, next) => {
  try {
    const driverId = parseInt(req.params.driverId, 10);
    if (isNaN(driverId)) throw new AppError('Invalid driver ID.', 400);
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
      SELECT doc_id AS "id", doc_type AS "docType", extracted_data AS "extractedData",
        verification_status AS "verificationStatus", uploaded_at AS "createdAt"
      FROM driver_documents WHERE driver_id = $1 ORDER BY uploaded_at DESC
    `, [driverId]);

    driver.vehicle = { make: null, model: driver.vehicleModel, plateNumber: driver.plateNumber, color: null, vehicleType: driver.vehicleType };
    driver.documents = documents.map((doc) => ({
      ...doc,
      docType: doc.docType,
      documentType: toFrontendDocType(doc.docType),
      status: DOC_STATUS_MAP[doc.verificationStatus] || 'pending',
      documentUrl: extractDocumentUrl(doc.extractedData),
    }));

    res.json({ success: true, data: driver });
  } catch (error) {
    next(error);
  }
};

exports.uploadDocument = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const { documentType, documentUrl: bodyUrl, extractedData: bodyExtractedData } = req.body;

    const driver = await q1(`SELECT id FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    let documentUrl = bodyUrl;
    if (req.file) {
      const uploadedUrl = await uploadToCloudinary(req.file, `torkk/kyc/${driverId}`);
      if (uploadedUrl) documentUrl = uploadedUrl;
    }
    if (!documentUrl) throw new AppError('Document URL or file is required.', 400);

    let extractedData = {};
    if (bodyExtractedData) {
      if (typeof bodyExtractedData === 'string') {
        try {
          extractedData = JSON.parse(bodyExtractedData);
        } catch {}
      } else if (typeof bodyExtractedData === 'object' && bodyExtractedData !== null) {
        extractedData = { ...bodyExtractedData };
      }
    }
    extractedData.documentUrl = documentUrl;
    extractedData.url = documentUrl;

    const dbDocType = toDbDocType(documentType);

    const doc = await q1(`
      INSERT INTO driver_documents (driver_id, doc_type, extracted_data, verification_status, uploaded_at)
      VALUES ($1, $2, $3::jsonb, 'PENDING', NOW())
      RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "docType", extracted_data AS "extractedData", verification_status AS "verificationStatus", uploaded_at AS "createdAt"
    `, [driverId, dbDocType, JSON.stringify(extractedData)]);

    res.status(201).json({
      success: true,
      message: 'Document uploaded',
      data: {
        ...doc,
        docType: doc.docType,
        documentType: toFrontendDocType(doc.docType),
        documentUrl,
        status: 'pending',
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.approveDocument = async (req, res, next) => {
  try {
    const doc = await q1(`
      UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW()
      WHERE doc_id = $1 RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData"
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);

    doc.documentType = toFrontendDocType(doc.docType);
    doc.documentUrl = extractDocumentUrl(doc.extractedData);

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
      WHERE doc_id = $1 RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData"
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);

    doc.documentType = toFrontendDocType(doc.docType);
    doc.documentUrl = extractDocumentUrl(doc.extractedData);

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
      WHERE doc_id = $1 RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData"
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);

    doc.documentType = toFrontendDocType(doc.docType);
    doc.documentUrl = extractDocumentUrl(doc.extractedData);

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
      SELECT dd.doc_id AS "id", dd.doc_type AS "docType", dd.extracted_data AS "extractedData",
        dd.verification_status AS "verificationStatus", dd.uploaded_at AS "createdAt",
        d.id AS "driverId", d.full_name AS "driverName", CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode"
      FROM driver_documents dd LEFT JOIN drivers d ON d.id = dd.driver_id
      WHERE dd.doc_id = $1
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);
    doc.driver = { id: doc.driverId, name: doc.driverName, driverCode: doc.driverCode };
    doc.documentType = toFrontendDocType(doc.docType);
    doc.status = DOC_STATUS_MAP[doc.verificationStatus] || 'pending';
    doc.documentUrl = extractDocumentUrl(doc.extractedData);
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
