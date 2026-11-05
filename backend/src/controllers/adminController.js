const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const { logActivity } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { disconnectAdminSessions } = require('../config/socket');

exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, search, roleId, isActive } = req.query;
    const { skip, page: p, limit: l } = calculatePagination(page, limit);

    const where = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (roleId) where.roleId = roleId;
    if (isActive !== undefined) where.isActive = isActive === 'true';

    const [admins, total] = await Promise.all([
      prisma.admin.findMany({
        where,
        skip,
        take: l,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, email: true, name: true, phone: true, avatarUrl: true,
          isActive: true, lastLoginAt: true, lastLoginIp: true, createdAt: true,
          role: { select: { id: true, name: true, description: true } },
        },
      }),
      prisma.admin.count({ where }),
    ]);

    res.json({
      success: true,
      data: admins,
      pagination: formatPaginationResponse(total, p, l),
    });
  } catch (error) {
    next(error);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const admin = await prisma.admin.findUnique({
      where: { id: req.params.id },
      select: {
        id: true, email: true, name: true, phone: true, avatarUrl: true,
        isActive: true, lastLoginAt: true, lastLoginIp: true, createdAt: true,
        role: {
          select: {
            id: true, name: true, description: true,
            rolePermissions: { select: { permission: { select: { name: true, module: true } } } },
          },
        },
        activityLogs: {
          take: 20,
          orderBy: { createdAt: 'desc' },
          select: { id: true, action: true, resource: true, resourceId: true, ipAddress: true, createdAt: true },
        },
      },
    });

    if (!admin) throw new AppError('Admin not found.', 404);

    res.json({
      success: true,
      data: {
        ...admin,
        role: admin.role.name,
        roleDescription: admin.role.description,
        roleId: admin.role.id,
        permissions: admin.role.rolePermissions.map((rp) => rp.permission.name),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { email, password, name, roleId, phone } = req.body;

    const exists = await prisma.admin.findUnique({ where: { email } });
    if (exists) throw new AppError('Email already registered.', 409);

    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new AppError('Invalid role.', 400);

    if (role.name === 'support_executive' && password.length < 12) {
      throw new AppError('Support agent passwords must be at least 12 characters.', 400);
    }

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
      message: 'Admin created successfully',
      data: { id: admin.id, email: admin.email, name: admin.name, role: admin.role.name },
    });
  } catch (error) {
    next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, email, phone, roleId, isActive } = req.body;

    const admin = await prisma.admin.findUnique({
      where: { id },
      include: { role: { select: { name: true } } },
    });
    if (!admin) throw new AppError('Admin not found.', 404);

    const superAdminRole = await prisma.role.findUnique({ where: { name: 'super_admin' } });

    if (admin.roleId === superAdminRole?.id && req.admin.id === id) {
      throw new AppError('Cannot modify your own super_admin account.', 400);
    }

    if (admin.roleId === superAdminRole?.id && req.admin.role !== 'super_admin') {
      throw new AppError('Only super_admin can modify a super_admin account.', 403);
    }

    let nextRoleName = admin.role.name;
    if (roleId) {
      const role = await prisma.role.findUnique({ where: { id: roleId } });
      if (!role) throw new AppError('Invalid role.', 400);
      nextRoleName = role.name;

      if (role.name === 'super_admin' && req.admin.role !== 'super_admin') {
        throw new AppError('Only super_admin can assign the super_admin role.', 403);
      }
    }

    if (email && email !== admin.email) {
      const emailExists = await prisma.admin.findUnique({ where: { email } });
      if (emailExists) throw new AppError('Email already in use.', 409);
    }

    const activeStatusChanged = typeof isActive === 'boolean' && admin.isActive !== isActive;
    const roleChanged = Boolean(roleId && roleId !== admin.roleId);
    const invalidateSessions = activeStatusChanged || roleChanged;
    const releaseSupportTickets = admin.role.name === 'support_executive'
      && (isActive === false || (roleChanged && nextRoleName !== 'support_executive'));
    const updateData = {
      ...(name && { name }),
      ...(email && { email }),
      ...(phone !== undefined && { phone }),
      ...(roleId && { roleId }),
      ...(isActive !== undefined && { isActive }),
      ...(invalidateSessions && { authVersion: { increment: 1 } }),
    };
    const operations = [prisma.admin.update({
      where: { id },
      data: updateData,
      include: { role: { select: { name: true } } },
    })];
    if (invalidateSessions) operations.push(prisma.refreshToken.deleteMany({ where: { adminId: id } }));
    if (releaseSupportTickets) {
      operations.push(prisma.supportTicket.updateMany({
        where: { assignedToId: id, status: { in: ['open', 'in_progress'] } },
        data: { assignedToId: null, status: 'open' },
      }));
    }
    const [updated] = await prisma.$transaction(operations);
    if (invalidateSessions) disconnectAdminSessions(updated.id);

    await logActivity(req.admin.id, 'update', 'admins', id, req);

    res.json({
      success: true,
      message: 'Admin updated successfully',
      data: { id: updated.id, email: updated.email, name: updated.name, role: updated.role.name, isActive: updated.isActive },
    });
  } catch (error) {
    next(error);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const { id } = req.params;

    const admin = await prisma.admin.findUnique({ where: { id }, include: { role: { select: { name: true } } } });
    if (!admin) throw new AppError('Admin not found.', 404);

    if (admin.role.name === 'super_admin') throw new AppError('Cannot delete a super admin.', 400);
    if (id === req.admin.id) throw new AppError('Cannot delete your own account.', 400);

    await prisma.refreshToken.deleteMany({ where: { adminId: id } });
    disconnectAdminSessions(id);
    await prisma.admin.delete({ where: { id } });

    await logActivity(req.admin.id, 'delete', 'admins', id, req);

    res.json({ success: true, message: 'Admin deleted successfully' });
  } catch (error) {
    next(error);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { password } = req.body;

    const admin = await prisma.admin.findUnique({
      where: { id },
      include: { role: { select: { name: true } } },
    });
    if (!admin) throw new AppError('Admin not found.', 404);

    if (admin.role?.name === 'support_executive' && password.length < 12) {
      throw new AppError('Support agent passwords must be at least 12 characters.', 400);
    }

    const superAdminRole = await prisma.role.findUnique({ where: { name: 'super_admin' } });
    if (admin.roleId === superAdminRole?.id && req.admin.role !== 'super_admin') {
      throw new AppError('Only super_admin can reset password for a super_admin account.', 403);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.admin.update({
      where: { id },
      data: { passwordHash, authVersion: { increment: 1 } },
    });
    // Delete every refresh token so the refresh endpoint's concurrent-rotation grace
    // cannot revive a token just invalidated by a password reset.
    await prisma.refreshToken.deleteMany({ where: { adminId: id } });
    disconnectAdminSessions(id);

    await logActivity(req.admin.id, 'reset_password', 'admins', id, req);

    res.json({ success: true, message: 'Password reset successfully. All sessions were revoked.' });
  } catch (error) {
    next(error);
  }
};

exports.getRoles = async (req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        rolePermissions: { select: { permission: { select: { id: true, name: true, description: true, module: true } } } },
        _count: { select: { admins: true } },
      },
    });

    res.json({
      success: true,
      data: roles.map((r) => ({
        id: r.id, name: r.name, description: r.description, isSystem: r.isSystem,
        permissions: r.rolePermissions.map((rp) => rp.permission),
        adminCount: r._count.admins,
      })),
    });
  } catch (error) {
    next(error);
  }
};

exports.updateRolePermissions = async (req, res, next) => {
  try {
    const { id } = req.params;
    const permissionIds = [...new Set(req.body.permissionIds)];

    const role = await prisma.role.findUnique({ where: { id } });
    if (!role) throw new AppError('Role not found.', 404);
    if (role.isSystem && req.admin.role !== 'super_admin') {
      throw new AppError('Only super_admin can modify a system role.', 403);
    }

    if (permissionIds.length > 0) {
      const existingPermissions = await prisma.permission.findMany({
        where: { id: { in: permissionIds } },
        select: { id: true },
      });
      if (existingPermissions.length !== permissionIds.length) {
        throw new AppError('One or more permissions are invalid.', 400);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
        });
      }
    });

    const roleAdminIds = await prisma.admin.findMany({ where: { roleId: id }, select: { id: true } });
    roleAdminIds.forEach(({ id: adminId }) => disconnectAdminSessions(adminId));

    await logActivity(req.admin.id, 'update', 'roles', id, req);

    res.json({ success: true, message: 'Role permissions updated successfully' });
  } catch (error) {
    next(error);
  }
};

exports.getPermissions = async (req, res, next) => {
  try {
    const permissions = await prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { name: 'asc' }] });
    res.json({ success: true, data: permissions });
  } catch (error) {
    next(error);
  }
};

exports.getActivityLogs = async (req, res, next) => {
  try {
    const { page, limit, adminId, action, resource } = req.query;
    const { skip, page: p, limit: l } = calculatePagination(page, limit);

    const where = {};
    if (adminId) where.adminId = adminId;
    if (action) where.action = action;
    if (resource) where.resource = resource;

    const [logs, total] = await Promise.all([
      prisma.adminActivityLog.findMany({
        where,
        skip,
        take: l,
        orderBy: { createdAt: 'desc' },
        include: { admin: { select: { id: true, name: true, email: true } } },
      }),
      prisma.adminActivityLog.count({ where }),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: formatPaginationResponse(total, p, l),
    });
  } catch (error) {
    next(error);
  }
};
