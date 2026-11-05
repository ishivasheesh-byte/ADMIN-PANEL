const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../config/database');
const { isTokenBlacklisted } = require('../config/redis');

const JWT_ISSUER = 'torkk-admin';
const JWT_AUDIENCE = 'torkk-admin-api';

const parseDuration = (str) => {
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return 0;
  const val = parseInt(match[1], 10);
  switch (match[2]) {
    case 's': return val;
    case 'm': return val * 60;
    case 'h': return val * 3600;
    case 'd': return val * 86400;
    default: return 0;
  }
};

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    if (!decoded.jti || !decoded.id || !decoded.email) {
      return res.status(401).json({ success: false, message: 'Invalid token payload.' });
    }

    const blacklisted = await isTokenBlacklisted(decoded.jti);
    if (blacklisted) {
      return res.status(401).json({ success: false, message: 'Token has been revoked.' });
    }

    const admin = await prisma.admin.findUnique({
      where: { id: decoded.id },
      select: {
        id: true, email: true, name: true, phone: true, avatarUrl: true, isActive: true, authVersion: true,
        role: {
          select: {
            name: true,
            rolePermissions: {
              select: { permission: { select: { name: true, module: true } } },
            },
          },
        },
      },
    });

    if (!admin || !admin.isActive) {
      return res.status(401).json({ success: false, message: 'Account not found or disabled.' });
    }

    if ((decoded.authVersion ?? 0) !== (admin.authVersion ?? 0)) {
      return res.status(401).json({ success: false, message: 'Session has been revoked. Please sign in again.' });
    }

    const permissions = admin.role.rolePermissions.map((rp) => rp.permission.name);
    const modules = [...new Set(admin.role.rolePermissions.map((rp) => rp.permission.module))];

    req.admin = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      phone: admin.phone,
      avatarUrl: admin.avatarUrl,
      role: admin.role.name,
      permissions,
      modules,
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired.', expired: true });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ success: false, message: 'Invalid token.' });
    }
    next(error);
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient role permissions.' });
    }
    next();
  };
};

const authorizePermission = (...requiredPermissions) => {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (req.admin.role === 'super_admin' || req.admin.permissions?.includes('*')) {
      return next();
    }
    if (!req.admin.permissions) {
      return res.status(403).json({ success: false, message: 'No permissions loaded.' });
    }

    const hasPermission = requiredPermissions.some((p) => req.admin.permissions.includes(p));
    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: `Missing required permission: ${requiredPermissions.join(' or ')}`,
      });
    }

    next();
  };
};

const logActivity = async (adminId, action, resource, resourceId, req) => {
  try {
    await prisma.adminActivityLog.create({
      data: {
        adminId: String(adminId),
        action,
        resource,
        resourceId: resourceId ? String(resourceId) : null,
        ipAddress: req?.ip || null,
        userAgent: req?.headers?.['user-agent'] || null,
      },
    });
  } catch {
    // Don't let logging failures break the request
  }
};

const generateTokens = (admin, permissions = []) => {
  const accessJti = crypto.randomUUID();
  const refreshJti = crypto.randomUUID();

  const accessToken = jwt.sign(
    { id: admin.id, email: admin.email, name: admin.name, role: admin.role || admin.roleId, permissions, authVersion: admin.authVersion ?? 0, jti: accessJti },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '15m',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );

  const refreshToken = jwt.sign(
    { id: admin.id, authVersion: admin.authVersion ?? 0, jti: refreshJti },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );

  const accessTtl = parseDuration(process.env.JWT_EXPIRES_IN || '15m');
  const refreshTtl = parseDuration(process.env.JWT_REFRESH_EXPIRES_IN || '7d');

  return { accessToken, refreshToken, accessTtl, refreshTtl, accessJti, refreshJti };
};

const REFRESH_COOKIE_NAME = 'refreshToken';

const setRefreshCookie = (res, token, maxAgeMs) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: maxAgeMs,
    path: '/',
  });
};

const clearRefreshCookie = (res) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  });
};

module.exports = {
  authenticate,
  authorize,
  authorizePermission,
  logActivity,
  generateTokens,
  setRefreshCookie,
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  JWT_ISSUER,
  JWT_AUDIENCE,
  parseDuration,
};
