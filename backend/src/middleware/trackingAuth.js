const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const { q1 } = require('../config/pg');

/**
 * authenticateDriverOrAdmin
 *
 * Secure tracking middleware preserving compatibility with the mobile driver app
 * and existing Socket.IO authentication patterns.
 *
 * 1. Verifies JWT with JWT_SECRET (without restrictive admin-only issuer/audience checks).
 * 2. Resolves candidate ID against actual database records:
 *    - First checks whether candidate ID matches an active driver in `drivers` table.
 *    - Otherwise checks whether candidate ID matches an active admin in `admins` table.
 *    - Rejects with 401 if neither lookup succeeds.
 */
const authenticateDriverOrAdmin = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Token expired.' });
      }
      return res.status(401).json({ success: false, message: 'Invalid token.' });
    }

    // Extract candidate identity from standard token claims
    const candidateId = decoded.id ?? decoded.driverId ?? decoded.driver_id ?? decoded.userId ?? decoded.sub;
    if (candidateId === undefined || candidateId === null) {
      return res.status(401).json({ success: false, message: 'Invalid token: missing subject identity.' });
    }

    // 1. Resolve candidate identity against actual driver records
    let driver = null;
    const parsedDriverId = Number(candidateId);
    if (!isNaN(parsedDriverId) && Number.isInteger(parsedDriverId)) {
      driver = await q1(
        `SELECT id, full_name AS "name", phone, COALESCE(is_active, TRUE) AS "isActive" FROM drivers WHERE id = $1`,
        [parsedDriverId]
      );
    }

    if (driver && driver.isActive) {
      req.auth = {
        type: 'driver',
        driver: {
          id: driver.id,
          name: driver.name,
          phone: driver.phone,
        },
      };
      return next();
    }

    // 2. Otherwise check whether candidate ID matches an active admin
    const admin = await prisma.admin.findUnique({
      where: { id: String(candidateId) },
      select: { id: true, email: true, name: true, role: true, isActive: true },
    });

    if (admin && admin.isActive) {
      req.auth = {
        type: 'admin',
        admin: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: admin.role,
        },
      };
      return next();
    }

    // Neither lookup succeeded or account is inactive
    return res.status(401).json({ success: false, message: 'Account not found or inactive.' });
  } catch (error) {
    next(error);
  }
};

/**
 * enforceDriverOwnership
 *
 * Verifies that an authenticated driver owns the driverId in the request body.
 * If caller is an admin, the request is permitted.
 */
const enforceDriverOwnership = (req, res, next) => {
  if (!req.auth) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  // Admins are permitted to submit on behalf of any driver (for dispatch/testing)
  if (req.auth.type === 'admin') {
    return next();
  }

  if (req.auth.type === 'driver') {
    const requestedDriverId = req.body.driverId;
    if (requestedDriverId == null || requestedDriverId === '') {
      return res.status(400).json({ success: false, message: 'driverId is required.' });
    }

    if (String(req.auth.driver.id) !== String(requestedDriverId)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot submit tracking or telemetry data for another driver.',
      });
    }

    return next();
  }

  return res.status(403).json({ success: false, message: 'Unauthorized account type.' });
};

/**
 * enforceDeviceTokenOwnership
 *
 * Verifies that if userType is 'driver', the authenticated driver owns userId.
 * Admins are permitted.
 */
const enforceDeviceTokenOwnership = (req, res, next) => {
  if (!req.auth) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  if (req.auth.type === 'admin') {
    return next();
  }

  if (req.auth.type === 'driver') {
    const { userType, userId } = req.body;
    if (userType === 'driver' && String(req.auth.driver.id) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot register device tokens for another driver.',
      });
    }
    return next();
  }

  return res.status(403).json({ success: false, message: 'Unauthorized account type.' });
};

module.exports = {
  authenticateDriverOrAdmin,
  enforceDriverOwnership,
  enforceDeviceTokenOwnership,
};
