const bcrypt = require('bcryptjs');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const { generateTokens, setRefreshCookie, clearRefreshCookie, REFRESH_COOKIE_NAME, JWT_ISSUER, JWT_AUDIENCE, logActivity } = require('../middleware/auth');
const { blacklistToken, isTokenBlacklisted } = require('../config/redis');
const { disconnectAdminSession } = require('../config/socket');
const { AppError } = require('../middleware/errorHandler');

const REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
async function getAdminPermissions(roleName) {
  const role = await prisma.role.findUnique({
    where: { name: roleName },
    select: { rolePermissions: { select: { permission: { select: { name: true } } } } },
  });
  return role ? role.rolePermissions.map((rp) => rp.permission.name) : [];
}

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const admin = await prisma.admin.findUnique({
      where: { email },
      include: { role: { select: { name: true } } },
    });
    if (!admin) throw new AppError('Invalid email or password.', 401);

    const isValid = await bcrypt.compare(password, admin.passwordHash);
    if (!isValid) throw new AppError('Invalid email or password.', 401);

    if (!admin.isActive) throw new AppError('Account is disabled. Contact super admin.', 403);

    const permissions = await getAdminPermissions(admin.role.name);

    const tokens = generateTokens({ id: admin.id, email: admin.email, name: admin.name, role: admin.role.name, authVersion: admin.authVersion }, permissions);

    await prisma.refreshToken.create({
      data: {
        jti: tokens.refreshJti,
        adminId: admin.id,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        expiresAt: new Date(Date.now() + REFRESH_MAX_AGE),
      },
    });

    await prisma.admin.update({
      where: { id: admin.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: req.ip,
      },
    });

    setRefreshCookie(res, tokens.refreshToken, REFRESH_MAX_AGE);

    await logActivity(admin.id, 'login', 'auth', null, req);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        admin: {
          id: admin.id, email: admin.email, name: admin.name,
          role: admin.role.name, avatarUrl: admin.avatarUrl, permissions,
        },
        accessToken: tokens.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.register = async (req, res, next) => {
  try {
    const { email, password, name, roleId, phone } = req.body;

    const exists = await prisma.admin.findUnique({ where: { email } });
    if (exists) throw new AppError('Email already registered.', 409);

    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new AppError('Invalid role.', 400);

    if (role.name === 'super_admin' && req.admin.role !== 'super_admin') {
      throw new AppError('Only super_admin can create super_admin accounts.', 403);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const admin = await prisma.admin.create({
      data: { email, passwordHash, name, roleId, phone },
      include: { role: { select: { name: true } } },
    });

    await logActivity(req.admin.id, 'create', 'admins', admin.id, req);

    res.status(201).json({
      success: true,
      message: 'Admin registered successfully',
      data: {
        admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role.name },
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies[REFRESH_COOKIE_NAME];
    if (!token) throw new AppError('Refresh token required.', 401);

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET, {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
    } catch {
      clearRefreshCookie(res);
      throw new AppError('Invalid or expired refresh token.', 401);
    }

    if (!decoded.jti) {
      clearRefreshCookie(res);
      throw new AppError('Invalid refresh token.', 401);
    }

    const storedToken = await prisma.refreshToken.findUnique({ where: { jti: decoded.jti } });
    if (!storedToken) {
      clearRefreshCookie(res);
      throw new AppError('Invalid refresh token.', 401);
    }

    // Logout blacklists the refresh JTI. Check it before the concurrent
    // rotation grace period so an already-revoked token cannot rotate again.
    if (await isTokenBlacklisted(decoded.jti)) {
      clearRefreshCookie(res);
      throw new AppError('Refresh token has been revoked.', 401);
    }

    if (storedToken.revokedAt) {
      const revokedAgo = Date.now() - new Date(storedToken.revokedAt).getTime();
      if (revokedAgo > 10000) {
        clearRefreshCookie(res);
        await prisma.refreshToken.updateMany({
          where: { adminId: storedToken.adminId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new AppError('Refresh token has been revoked.', 401);
      }
      // Within 10s grace period: concurrent rotation in flight, do not revoke all sessions
    } else {
      await prisma.refreshToken.update({ where: { jti: decoded.jti }, data: { revokedAt: new Date() } });
    }

    const admin = await prisma.admin.findUnique({
      where: { id: decoded.id },
      include: { role: { select: { name: true } } },
    });
    if (!admin || !admin.isActive) {
      clearRefreshCookie(res);
      throw new AppError('Account not found or disabled.', 401);
    }

    if ((decoded.authVersion ?? 0) !== (admin.authVersion ?? 0)) {
      clearRefreshCookie(res);
      throw new AppError('Session has been revoked. Please sign in again.', 401);
    }

    const permissions = await getAdminPermissions(admin.role.name);
    const tokens = generateTokens({ id: admin.id, email: admin.email, name: admin.name, role: admin.role.name, authVersion: admin.authVersion }, permissions);

    await prisma.refreshToken.create({
      data: {
        jti: tokens.refreshJti,
        adminId: admin.id,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        expiresAt: new Date(Date.now() + REFRESH_MAX_AGE),
      },
    });

    setRefreshCookie(res, tokens.refreshToken, REFRESH_MAX_AGE);

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
      },
    });
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      clearRefreshCookie(res);
      return next(new AppError('Invalid or expired refresh token.', 401));
    }
    next(error);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const admin = await prisma.admin.findUnique({
      where: { id: req.admin.id },
      select: {
        id: true, email: true, name: true, phone: true, avatarUrl: true,
        lastLoginAt: true, lastLoginIp: true, createdAt: true,
        role: {
          select: {
            name: true, description: true,
            rolePermissions: { select: { permission: { select: { name: true, module: true } } } },
          },
        },
      },
    });

    const permissions = admin.role.rolePermissions.map((rp) => rp.permission.name);

    res.json({
      success: true,
      data: {
        ...admin,
        role: admin.role.name,
        roleDescription: admin.role.description,
        permissions,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.logout = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
      const decoded = jwt.decode(token);
      if (decoded?.jti) {
        const ttl = decoded.exp ? decoded.exp - Math.floor(Date.now() / 1000) : 900;
        await blacklistToken(decoded.jti, Math.max(ttl, 0));
        disconnectAdminSession(req.admin.id, decoded.jti);
      }
    }

    const refreshCookie = req.cookies[REFRESH_COOKIE_NAME];
    if (refreshCookie) {
      const decoded = jwt.decode(refreshCookie);
      if (decoded?.jti) {
        const ttl = decoded.exp ? decoded.exp - Math.floor(Date.now() / 1000) : 604800;
        // Publish the revocation before marking the DB row, so a racing refresh
        // request sees the blacklist even while the row is in its grace period.
        await blacklistToken(decoded.jti, Math.max(ttl, 0));
        await prisma.refreshToken.updateMany({
          where: { jti: decoded.jti, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }

    await logActivity(req.admin.id, 'logout', 'auth', null, req);

    clearRefreshCookie(res);
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

exports.googleAuth = async (req, res, next) => {
  try {
    const { credential } = req.body;
    if (!credential) throw new AppError('Google credential required.', 400);

    let googleUser;
    try {
      const { data } = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
        params: { id_token: credential },
      });
      googleUser = data;
    } catch {
      throw new AppError('Invalid Google credential.', 401);
    }

    if (!googleUser || !googleUser.email) {
      throw new AppError('Could not verify Google identity.', 401);
    }

    const expectedGoogleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!expectedGoogleClientId) {
      throw new AppError('Google sign-in is not configured.', 503);
    }
    if (googleUser.aud !== expectedGoogleClientId
      || String(googleUser.email_verified).toLowerCase() !== 'true') {
      throw new AppError('Google credential is not valid for this application.', 401);
    }

    const { email } = googleUser;

    const admin = await prisma.admin.findUnique({
      where: { email },
      include: { role: { select: { name: true } } },
    });
    if (!admin) throw new AppError('No admin account found for this Google account. Contact super admin.', 401);
    if (!admin.isActive) throw new AppError('Account is disabled. Contact super admin.', 403);

    const permissions = await getAdminPermissions(admin.role.name);
    const tokens = generateTokens({ id: admin.id, email: admin.email, name: admin.name, role: admin.role.name, authVersion: admin.authVersion }, permissions);

    await prisma.refreshToken.create({
      data: {
        jti: tokens.refreshJti,
        adminId: admin.id,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        expiresAt: new Date(Date.now() + REFRESH_MAX_AGE),
      },
    });

    await prisma.admin.update({
      where: { id: admin.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: req.ip,
        ...(googleUser.picture ? { avatarUrl: googleUser.picture } : {}),
      },
    });

    setRefreshCookie(res, tokens.refreshToken, REFRESH_MAX_AGE);

    await logActivity(admin.id, 'login', 'auth', null, req);

    res.json({
      success: true,
      message: 'Google login successful',
      data: {
        admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role.name, avatarUrl: admin.avatarUrl, permissions },
        accessToken: tokens.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};
