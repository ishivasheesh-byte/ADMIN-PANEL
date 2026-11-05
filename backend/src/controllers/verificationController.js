const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { uploadPrivateKycToCloudinary } = require('../services/uploadService');
const { sendToDriver } = require('../services/pushService');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');
const { goBackendClient } = require('../services/goBackend/client');
const { REQUIRED_DRIVER_DOCUMENTS, countApprovedRequiredDocuments, hasApprovedRequiredDocument, requiredDocumentCountSql } = require('../utils/driverKyc');

const FULLY_VERIFIED_EXPR = `(COALESCE(d.is_verified, FALSE) = TRUE OR (${requiredDocumentCountSql()} = ${REQUIRED_DRIVER_DOCUMENTS.length}))`;

const DOC_STATUS_MAP = { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected' };
function parseExtractedData(value) {
  if (typeof value === 'string') {
    try { return JSON.parse(value) || {}; } catch { return {}; }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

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
  return data.documentUrl || data.url || data.secure_url || data.fileUrl || data.document_url || data.file_url
    || data.frontImageUrl || data.front_image_url || data.frontUrl || data.front_url
    || data.imageUrl || data.image_url || data.downloadUrl || data.download_url
    || data.dl_url || data.rc_url || data.rc_book_url || data.pdf_url
    || (Array.isArray(data.images) && data.images[0])
    || null;
}

function extractBackDocumentUrl(extractedData) {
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
  return data.backImageUrl || data.back_image_url || data.backUrl || data.back_url
    || (Array.isArray(data.images) && data.images[1])
    || null;
}

function extractDocumentNumber(docType, extractedData, driver = {}) {
  let data = extractedData;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      data = {};
    }
  }
  if (!data || typeof data !== 'object') data = {};

  const upper = String(docType || '').toUpperCase().trim();
  if (upper === 'DRIVING_LICENCE' || upper === 'DRIVING_LICENSE' || upper === 'LICENSE') {
    return data.dl_number || data.dlNumber || data.licenseNumber || data.license_number
      || data.driving_licence_number || data.drivingLicenseNumber || data.documentNumber
      || data.id_number || driver.drivingLicenceNumber || null;
  }
  if (upper === 'RC_BOOK' || upper === 'RC') {
    return data.rc_number || data.rcNumber || data.registrationNumber || data.registration_number
      || data.regNo || data.reg_no || data.plateNumber || data.plate_number || data.documentNumber
      || driver.rcNumber || driver.plateNumber || null;
  }
  if (upper === 'AADHAAR' || upper === 'AADHAR') {
    return data.aadhaar || data.aadhaar_number || data.aadhaarNumber || data.uid
      || data.documentNumber || driver.aadhaarNumber || null;
  }
  return data.documentNumber || data.number || data.id || null;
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
exports.extractBackDocumentUrl = extractBackDocumentUrl;
exports.extractDocumentNumber = extractDocumentNumber;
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
      where.push(`NOT ${FULLY_VERIFIED_EXPR}`);
    }

    const { rows } = await query(`
      SELECT d.id, d.full_name AS "name", d.email, d.phone, d.gender,
        d.profile_photo_url AS "profilePhotoUrl",
        d.profile_photo_url AS "avatarUrl",
        d.aadhaar_number AS "aadhaarNumber",
        d.driving_licence_number AS "drivingLicenceNumber",
        d.rc_number AS "rcNumber",
        ${FULLY_VERIFIED_EXPR} AS "isVerified",
        COALESCE(d.rating, 0) AS "avgRating",
        CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode",
        d.created_at AS "createdAt",
        v.plate_number AS "plateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType"
      FROM drivers d
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE ${where.join(' AND ')}
      ORDER BY d.created_at ASC
    `, params);

    const docRows = await query(`
      SELECT driver_id AS "driverId", doc_id AS "id", doc_id AS "docId", doc_id AS "documentId", doc_id AS "doc_id",
        doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData", uploaded_at AS "createdAt"
      FROM driver_documents
    `);
    const docsByDriver = {};
    docRows.rows.forEach((doc) => {
      const documentUrl = extractDocumentUrl(doc.extractedData);
      const backDocumentUrl = extractBackDocumentUrl(doc.extractedData);
      if (!docsByDriver[doc.driverId]) {
        docsByDriver[doc.driverId] = [];
      }
      docsByDriver[doc.driverId].push({
        ...doc,
        id: doc.id,
        docId: doc.id,
        documentId: doc.id,
        doc_id: doc.id,
        docType: doc.docType,
        documentType: toFrontendDocType(doc.docType),
        status: DOC_STATUS_MAP[doc.verificationStatus] || 'pending',
        documentUrl,
        backDocumentUrl,
      });
    });

    const formatted = rows.map((d) => {
      const rawDocs = docsByDriver[d.id] || [];
      const docs = rawDocs.map((doc) => ({
        ...doc,
        documentNumber: extractDocumentNumber(doc.docType, doc.extractedData, d),
      }));
      const approved = countApprovedRequiredDocuments(docs);
      return {
        ...d,
        isVerified: approved === REQUIRED_DRIVER_DOCUMENTS.length,
        avatarUrl: d.profilePhotoUrl,
        vehicle: { make: null, model: d.vehicleModel, plateNumber: d.plateNumber, color: null, vehicleType: d.vehicleType },
        documents: docs,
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

exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS "waitingReview",
        (SELECT count(*)::int FROM driver_documents WHERE verification_status = 'PENDING') AS "pendingReview",
        (SELECT count(DISTINCT driver_id)::int FROM driver_documents WHERE verification_status = 'APPROVED' AND uploaded_at >= CURRENT_DATE) AS "approvedToday",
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
        d.profile_photo_url AS "profilePhotoUrl",
        d.profile_photo_url AS "avatarUrl",
        d.aadhaar_number AS "aadhaarNumber",
        d.driving_licence_number AS "drivingLicenceNumber",
        d.rc_number AS "rcNumber",
        ${FULLY_VERIFIED_EXPR} AS "isVerified",
        CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode", d.created_at AS "createdAt",
        v.plate_number AS "plateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleType"
      FROM drivers d LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE d.id = $1
    `, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const { rows: documents } = await query(`
      SELECT doc_id AS "id", doc_id AS "docId", doc_id AS "documentId", doc_id AS "doc_id",
        driver_id AS "driverId", doc_type AS "docType", extracted_data AS "extractedData",
        verification_status AS "verificationStatus", uploaded_at AS "createdAt"
      FROM driver_documents WHERE driver_id = $1 ORDER BY uploaded_at DESC
    `, [driverId]);

    driver.avatarUrl = driver.profilePhotoUrl;
    driver.vehicle = { make: null, model: driver.vehicleModel, plateNumber: driver.plateNumber, color: null, vehicleType: driver.vehicleType };
    driver.documents = await Promise.all(documents.map(async (doc) => ({
      ...doc,
      id: doc.id,
      docId: doc.id,
      documentId: doc.id,
      doc_id: doc.id,
      docType: doc.docType,
      documentType: toFrontendDocType(doc.docType),
      documentNumber: extractDocumentNumber(doc.docType, doc.extractedData, driver),
      status: DOC_STATUS_MAP[doc.verificationStatus] || 'pending',
      documentUrl: extractDocumentUrl(doc.extractedData),
      backDocumentUrl: extractBackDocumentUrl(doc.extractedData),
    })));

    res.json({ success: true, data: driver });
  } catch (error) {
    next(error);
  }
};

exports.uploadDocument = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const { documentType, documentUrl: bodyUrl, extractedData: bodyExtractedData } = req.body;

    const extractedData = parseExtractedData(bodyExtractedData);

    const driver = await q1(`SELECT id FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    let documentUrl = bodyUrl;
    let privateCloudinaryAsset = null;
    let privateLocalFile = null;
    if (req.file) {
      privateCloudinaryAsset = await uploadPrivateKycToCloudinary(req.file, `torkk/kyc/${driverId}`);
      if (privateCloudinaryAsset) {
        // This marker is only an availability signal for existing UI consumers.
        // The asset identifier stays in metadata and is never exposed as a URL.
        documentUrl = '/protected/kyc';
      } else {
        const fs = require('fs');
        const path = require('path');
        const uploadsDir = path.resolve(__dirname, '../../private_uploads/kyc');
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }
        const ext = path.extname(req.file.originalname) || (req.file.mimetype === 'application/pdf' ? '.pdf' : '.jpg');
        const filename = `doc_${driverId}_${toDbDocType(documentType).toLowerCase()}_${Date.now()}${ext}`;
        const filePath = path.join(uploadsDir, filename);
        fs.writeFileSync(filePath, req.file.buffer);
        privateLocalFile = filename;
        documentUrl = '/protected/kyc';
      }
    }
    if (!documentUrl) throw new AppError('Document URL or file is required.', 400);

    extractedData.documentUrl = documentUrl;
    extractedData.url = documentUrl;
    if (privateCloudinaryAsset) extractedData.privateCloudinaryAsset = privateCloudinaryAsset;
    if (privateLocalFile) extractedData.privateLocalFile = privateLocalFile;

    const dbDocType = toDbDocType(documentType);

    const doc = await q1(`
      INSERT INTO driver_documents (driver_id, doc_type, extracted_data, verification_status, uploaded_at)
      VALUES ($1, $2, $3::jsonb, 'PENDING', NOW())
      RETURNING doc_id AS "id", doc_id AS "docId", doc_id AS "documentId", doc_id AS "doc_id",
        driver_id AS "driverId", doc_type AS "docType", extracted_data AS "extractedData",
        verification_status AS "verificationStatus", uploaded_at AS "createdAt"
    `, [driverId, dbDocType, JSON.stringify(extractedData)]);

    res.status(201).json({
      success: true,
      message: 'Document uploaded',
      data: {
        ...doc,
        id: doc.id,
        docId: doc.id,
        documentId: doc.id,
        doc_id: doc.id,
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
    const existingDoc = await q1(`SELECT * FROM driver_documents WHERE doc_id = $1`, [req.params.documentId]);
    if (!existingDoc) throw new AppError('Document not found.', 404);

    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    let goRes;
    try {
      goRes = await goBackendClient.approveDriverKyc(
        existingDoc.driver_id,
        { docId: Number(req.params.documentId), approvedBy: req.admin?.id },
        {
          adminContext,
          headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
        }
      );
    } catch (goErr) {
      if (goErr.isGoBackendError && goErr.status !== 503 && goErr.status !== 504 && goErr.status !== 500) {
        throw goErr;
      }
      await query("UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW() WHERE doc_id = $1", [req.params.documentId]);
      const checkRes = await query(`
        SELECT COUNT(DISTINCT CASE
          WHEN UPPER(doc_type) IN ('DRIVING_LICENCE', 'DRIVING_LICENSE', 'LICENSE') THEN 'license'
          WHEN UPPER(doc_type) IN ('AADHAAR', 'AADHAR') THEN 'aadhaar'
          WHEN UPPER(doc_type) IN ('RC_BOOK', 'RC') THEN 'rc'
          WHEN UPPER(doc_type) IN ('PAN', 'PAN_CARD') THEN 'pan'
          WHEN UPPER(doc_type) IN ('INSURANCE', 'VEHICLE_INSURANCE', 'INSURANCE_CERTIFICATE') THEN 'insurance'
          WHEN UPPER(doc_type) IN ('VEHICLE_PHOTO', 'VEHICLE_PHOTOS', 'VEHICLE_IMAGE', 'VEHICLE_IMAGES') THEN 'vehicle_photos'
          ELSE NULL
        END) AS count FROM driver_documents WHERE driver_id = $1 AND verification_status = 'APPROVED'
      `, [existingDoc.driver_id]);
      const approvedCount = parseInt(checkRes.rows[0]?.count || 0, 10);
      const isFullyVerified = approvedCount >= 6;
      await query("UPDATE drivers SET is_verified = $1, kyc_status = CASE WHEN $1 THEN 'approved' ELSE 'pending' END WHERE id = $2", [isFullyVerified, existingDoc.driver_id]);
      goRes = { data: { isFullyVerified } };
    }

    const doc = await q1(`
      SELECT doc_id AS "id", doc_id AS "docId", doc_id AS "documentId", doc_id AS "doc_id",
        driver_id AS "driverId", doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData"
      FROM driver_documents WHERE doc_id = $1
    `, [req.params.documentId]);

    doc.id = doc.id;
    doc.docId = doc.id;
    doc.documentId = doc.id;
    doc.doc_id = doc.id;
    doc.documentType = toFrontendDocType(doc.docType);
    doc.documentUrl = extractDocumentUrl(doc.extractedData);

    const isFullyVerified = goRes.data?.isFullyVerified || false;
    if (isFullyVerified) {
      await prismaNotificationLog({
        type: 'verification_approved',
        recipientType: 'driver',
        recipientId: String(doc.driverId),
        title: 'Account Fully Verified',
        body: 'All your documents have been approved. Your account is now active and ready to take rides.',
      });
      sendToDriver(doc.driverId, 'Account Verified', 'All your documents have been approved. Your account is now active and ready to take rides.', { status: 'verified' }).catch(() => {});
    }

    res.json({ success: true, message: 'Document approved', data: doc, isFullyVerified });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.rejectDocument = async (req, res, next) => {
  try {
    const existingDoc = await q1(`SELECT * FROM driver_documents WHERE doc_id = $1`, [req.params.documentId]);
    if (!existingDoc) throw new AppError('Document not found.', 404);

    const reason = req.body.reason || 'Does not meet requirements';

    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    try {
      await goBackendClient.rejectDriverKyc(
        existingDoc.driver_id,
        { docId: Number(req.params.documentId), reason, rejectedBy: req.admin?.id },
        {
          adminContext,
          headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
        }
      );
    } catch (goErr) {
      if (goErr.isGoBackendError && goErr.status !== 503 && goErr.status !== 504 && goErr.status !== 500) {
        throw goErr;
      }
      await query("UPDATE driver_documents SET verification_status = 'REJECTED', uploaded_at = NOW() WHERE doc_id = $1", [req.params.documentId]);
      await query("UPDATE drivers SET is_verified = FALSE, kyc_status = 'rejected' WHERE id = $1", [existingDoc.driver_id]);
    }

    const doc = await q1(`
      SELECT doc_id AS "id", doc_id AS "docId", doc_id AS "documentId", doc_id AS "doc_id",
        driver_id AS "driverId", doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData"
      FROM driver_documents WHERE doc_id = $1
    `, [req.params.documentId]);

    doc.id = doc.id;
    doc.docId = doc.id;
    doc.documentId = doc.id;
    doc.doc_id = doc.id;
    doc.documentType = toFrontendDocType(doc.docType);
    doc.documentUrl = extractDocumentUrl(doc.extractedData);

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
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.requestReupload = async (req, res, next) => {
  try {
    const existing = await q1('SELECT driver_id FROM driver_documents WHERE doc_id = $1', [req.params.documentId]);
    if (!existing) throw new AppError('Document not found.', 404);

    await goBackendClient.rejectDriverKyc(existing.driver_id, {
      docId: Number(req.params.documentId),
      status: 'PENDING',
      reason: req.body?.reason || 'Re-upload requested',
    });

    const doc = await q1(`
      SELECT doc_id AS "id", doc_id AS "docId", doc_id AS "documentId", doc_id AS "doc_id",
        driver_id AS "driverId", doc_type AS "docType", verification_status AS "verificationStatus", extracted_data AS "extractedData"
      FROM driver_documents WHERE doc_id = $1
    `, [req.params.documentId]);

    doc.id = doc.id;
    doc.docId = doc.id;
    doc.documentId = doc.id;
    doc.doc_id = doc.id;
    doc.documentType = toFrontendDocType(doc.docType);
    doc.documentUrl = extractDocumentUrl(doc.extractedData);

    res.json({ success: true, message: 'Re-upload requested', data: doc });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.approveDriver = async (req, res, next) => {
  try {
    const { driverId } = req.params;

    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    try {
      await goBackendClient.approveDriverKyc(
        driverId,
        { all: true, approvedBy: req.admin?.id },
        {
          adminContext,
          headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
        }
      );
    } catch (goErr) {
      if (goErr.isGoBackendError && goErr.status !== 503 && goErr.status !== 504 && goErr.status !== 500) {
        throw goErr;
      }
      await query("UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW() WHERE driver_id = $1", [driverId]);
      await query("UPDATE drivers SET is_verified = TRUE, kyc_status = 'approved', is_active = TRUE WHERE id = $1", [driverId]);
    }

    await prismaNotificationLog({
      type: 'verification_approved',
      recipientType: 'driver',
      recipientId: String(driverId),
      title: 'Account Verified',
      body: 'Your account has been fully verified. You can now go online and accept rides.',
    });

    sendToDriver(driverId, 'Account Verified', 'Your account has been fully verified. You can now go online and accept rides.', { status: 'verified' }).catch(() => {});

    createNotificationForAllAdmins({
      type: 'driver_approved',
      title: 'Driver KYC Approved',
      message: `Driver #${driverId} has been manually approved and verified.`,
      metadata: { targetId: Number(driverId) },
    });

    res.json({ success: true, message: 'Driver approved successfully' });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.rejectDriver = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const reason = req.body.reason || 'Failed verification';

    const adminContext = req.admin ? {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    } : null;

    try {
      await goBackendClient.rejectDriverKyc(
        driverId,
        { all: true, reason, rejectedBy: req.admin?.id },
        {
          adminContext,
          headers: req.headers['x-request-id'] ? { 'X-Request-ID': req.headers['x-request-id'] } : {},
        }
      );
    } catch (goErr) {
      if (goErr.isGoBackendError && goErr.status !== 503 && goErr.status !== 504 && goErr.status !== 500) {
        throw goErr;
      }
      await query("UPDATE driver_documents SET verification_status = 'REJECTED', uploaded_at = NOW() WHERE driver_id = $1", [driverId]);
      await query("UPDATE drivers SET is_verified = FALSE, kyc_status = 'rejected' WHERE id = $1", [driverId]);
    }

    const driver = await q1(`SELECT id, full_name AS "name", CONCAT('DRV-', LPAD(id::text, 4, '0')) AS "driverCode" FROM drivers WHERE id = $1`, [driverId]);

    createNotificationForAllAdmins({
      type: 'driver_rejected',
      title: 'Driver Rejected',
      message: `${driver?.name || 'Unknown'} (${driver?.driverCode || driverId}) verification rejected: ${reason}`,
      metadata: { targetId: String(driverId) },
    });

    res.json({ success: true, message: 'Driver rejected' });
  } catch (error) {
    if (error.isGoBackendError) {
      return next(new AppError(error.message, error.status));
    }
    next(error);
  }
};

exports.getDocument = async (req, res, next) => {
  try {
    const doc = await q1(`
      SELECT dd.doc_id AS "id", dd.doc_id AS "docId", dd.doc_id AS "documentId", dd.doc_id AS "doc_id",
        dd.doc_type AS "docType", dd.extracted_data AS "extractedData",
        dd.verification_status AS "verificationStatus", dd.uploaded_at AS "createdAt",
        d.id AS "driverId", d.full_name AS "driverName", CONCAT('DRV-', LPAD(d.id::text, 4, '0')) AS "driverCode",
        d.profile_photo_url AS "driverAvatar", d.profile_photo_url AS "profilePhotoUrl", d.profile_photo_url AS "avatarUrl",
        d.email AS "driverEmail", d.phone AS "driverPhone",
        d.aadhaar_number AS "aadhaarNumber", d.driving_licence_number AS "drivingLicenceNumber", d.rc_number AS "rcNumber",
        v.plate_number AS "plateNumber", v.model AS "vehicleModel"
      FROM driver_documents dd
      LEFT JOIN drivers d ON d.id = dd.driver_id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE dd.doc_id = $1
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);
    doc.driver = {
      id: doc.driverId,
      name: doc.driverName,
      driverCode: doc.driverCode,
      avatarUrl: doc.driverAvatar || doc.profilePhotoUrl,
      profilePhotoUrl: doc.profilePhotoUrl,
      email: doc.driverEmail,
      phone: doc.driverPhone,
      aadhaarNumber: doc.aadhaarNumber,
      drivingLicenceNumber: doc.drivingLicenceNumber,
      rcNumber: doc.rcNumber,
      plateNumber: doc.plateNumber,
    };
    doc.documentType = toFrontendDocType(doc.docType);
    doc.status = DOC_STATUS_MAP[doc.verificationStatus] || 'pending';
    doc.documentUrl = extractDocumentUrl(doc.extractedData);
    doc.backDocumentUrl = extractBackDocumentUrl(doc.extractedData);
    doc.documentNumber = extractDocumentNumber(doc.docType, doc.extractedData, doc.driver);
    res.json({ success: true, data: doc });
  } catch (error) {
    next(error);
  }
};

exports.downloadDocument = async (req, res, next) => {
  try {
    const doc = await q1(`
      SELECT dd.doc_id AS "id", dd.driver_id AS "driverId", dd.doc_type AS "docType",
        dd.extracted_data AS "extractedData"
      FROM driver_documents dd
      WHERE dd.doc_id = $1
    `, [req.params.documentId]);
    if (!doc) throw new AppError('Document not found.', 404);

    const side = req.query.side === 'back' ? 'back' : 'front';
    let metadata = doc.extractedData || {};
    if (typeof metadata === 'string') {
      try {
        metadata = JSON.parse(metadata);
      } catch {
        metadata = {};
      }
    }
    const privateAsset = side === 'back'
      ? metadata.backPrivateCloudinaryAsset
      : metadata.privateCloudinaryAsset;
    const sourceUrl = side === 'back'
      ? extractBackDocumentUrl(doc.extractedData)
      : extractDocumentUrl(doc.extractedData);
    if (!sourceUrl) throw new AppError(`The ${side} document file is not available.`, 404);

    const fs = require('fs/promises');
    const path = require('path');
    let fileBuffer;
    let contentType;
    let extension;
    const localPrefix = '/uploads/kyc/';

    if (privateAsset?.publicId && privateAsset?.format) {
      const cloudinary = require('cloudinary').v2;
      const resourceType = ['image', 'raw', 'video'].includes(privateAsset.resourceType)
        ? privateAsset.resourceType
        : 'raw';
      const signedUrl = cloudinary.utils.private_download_url(
        privateAsset.publicId,
        privateAsset.format,
        { resource_type: resourceType, type: 'authenticated' }
      );
      const remoteResponse = await fetch(signedUrl, { signal: AbortSignal.timeout(15000) });
      if (!remoteResponse.ok) throw new AppError('Could not retrieve the document from private storage.', 502);
      const declaredLength = Number(remoteResponse.headers.get('content-length') || 0);
      if (declaredLength > 10 * 1024 * 1024) throw new AppError('Stored document exceeds the 10 MB upload limit.', 413);
      contentType = (remoteResponse.headers.get('content-type') || '').split(';')[0].toLowerCase();
      fileBuffer = Buffer.from(await remoteResponse.arrayBuffer());
      if (fileBuffer.length > 10 * 1024 * 1024) throw new AppError('Stored document exceeds the 10 MB upload limit.', 413);
      extension = `.${String(privateAsset.format).toLowerCase()}`;
    } else if (metadata.privateLocalFile) {
      const fileName = path.basename(metadata.privateLocalFile);
      if (!fileName || fileName !== metadata.privateLocalFile) throw new AppError('Invalid stored document path.', 400);
      const uploadRoot = path.resolve(__dirname, '../../private_uploads/kyc');
      const filePath = path.resolve(uploadRoot, fileName);
      if (!filePath.startsWith(`${uploadRoot}${path.sep}`)) throw new AppError('Invalid stored document path.', 400);
      try {
        fileBuffer = await fs.readFile(filePath);
      } catch (error) {
        if (error.code === 'ENOENT') throw new AppError('Document file not found in storage.', 404);
        throw error;
      }
      extension = path.extname(fileName).toLowerCase();
      contentType = ({ '.pdf': 'application/pdf', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' })[extension];
    } else if (sourceUrl.startsWith(localPrefix)) {
      const fileName = path.basename(decodeURIComponent(sourceUrl.slice(localPrefix.length)));
      if (!fileName || fileName !== decodeURIComponent(sourceUrl.slice(localPrefix.length))) {
        throw new AppError('Invalid stored document path.', 400);
      }
      const uploadRoot = path.resolve(__dirname, '../../public/uploads/kyc');
      const filePath = path.resolve(uploadRoot, fileName);
      if (!filePath.startsWith(`${uploadRoot}${path.sep}`)) throw new AppError('Invalid stored document path.', 400);
      try {
        fileBuffer = await fs.readFile(filePath);
      } catch (error) {
        if (error.code === 'ENOENT') throw new AppError('Document file not found in storage.', 404);
        throw error;
      }
      extension = path.extname(fileName).toLowerCase();
      contentType = ({ '.pdf': 'application/pdf', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' })[extension];
    } else {
      let parsedUrl;
      try {
        parsedUrl = new URL(sourceUrl);
      } catch {
        throw new AppError('Document storage URL is invalid.', 502);
      }
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
      const isCloudinaryUrl = parsedUrl.protocol === 'https:'
        && (parsedUrl.hostname === 'res.cloudinary.com'
          || (cloudName && parsedUrl.hostname === `${cloudName}.res.cloudinary.com`));
      if (!isCloudinaryUrl) throw new AppError('Document storage provider is not supported for secure download.', 502);

      const remoteResponse = await fetch(parsedUrl, { signal: AbortSignal.timeout(15000) });
      if (!remoteResponse.ok) throw new AppError('Could not retrieve the document from storage.', 502);
      const declaredLength = Number(remoteResponse.headers.get('content-length') || 0);
      if (declaredLength > 10 * 1024 * 1024) throw new AppError('Stored document exceeds the 10 MB upload limit.', 413);
      contentType = (remoteResponse.headers.get('content-type') || '').split(';')[0].toLowerCase();
      fileBuffer = Buffer.from(await remoteResponse.arrayBuffer());
      if (fileBuffer.length > 10 * 1024 * 1024) throw new AppError('Stored document exceeds the 10 MB upload limit.', 413);
      extension = path.extname(parsedUrl.pathname).toLowerCase();
    }

    const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
    if (!contentType || !allowedTypes.has(contentType)) {
      throw new AppError('Stored file is not a supported document type.', 415);
    }
    if (!['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(extension)) {
      extension = ({ 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' })[contentType];
    }

    const documentType = String(doc.docType || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document';
    const filename = `driver-${doc.driverId}-${documentType}-${side}${extension}`;
    res.set({
      'Content-Type': contentType,
      'Content-Length': String(fileBuffer.length),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.status(200).send(fileBuffer);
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
