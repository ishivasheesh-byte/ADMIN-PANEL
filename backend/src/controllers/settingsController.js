const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const { logActivity } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

const DEFAULT_SETTINGS = [
  { key: 'platform_name', value: 'Torkk', category: 'general', label: 'Platform Name', description: 'Display name of the platform', dataType: 'string' },
  { key: 'platform_email', value: 'support@torkk.com', category: 'general', label: 'Support Email', description: 'Public support contact email', dataType: 'string' },
  { key: 'platform_phone', value: '+91 80 4567 8900', category: 'general', label: 'Support Phone', description: 'Public support contact phone', dataType: 'string' },
  { key: 'platform_city', value: 'Bengaluru', category: 'general', label: 'Primary City', description: 'Default city for operations', dataType: 'string' },
  { key: 'time_format', value: '12h', category: 'general', label: 'Time Format', description: 'Default time display format for the admin panel', dataType: 'string' },
  { key: 'date_format', value: 'dd/mm/yyyy', category: 'general', label: 'Date Format', description: 'Default date display format for the admin panel', dataType: 'string' },

  { key: 'platform_fee_percent', value: '20', category: 'rides', label: 'Platform Fee (%)', description: 'Percentage commission on each ride', dataType: 'number' },
  { key: 'min_fare', value: '50', category: 'rides', label: 'Minimum Fare (₹)', description: 'Minimum ride fare charged to customers', dataType: 'number' },
  { key: 'max_ride_distance_km', value: '100', category: 'rides', label: 'Max Ride Distance (km)', description: 'Maximum allowed ride distance', dataType: 'number' },
  { key: 'auto_assign_drivers', value: 'true', category: 'rides', label: 'Auto-Assign Drivers', description: 'Automatically assign nearest driver to ride requests', dataType: 'boolean' },
  { key: 'surge_pricing_enabled', value: 'false', category: 'rides', label: 'Surge Pricing', description: 'Enable dynamic pricing during peak hours', dataType: 'boolean' },

  { key: 'driver_withdrawal_min', value: '500', category: 'wallet', label: 'Min Driver Withdrawal (₹)', description: 'Minimum amount a driver can withdraw', dataType: 'number' },
  { key: 'wallet_topup_max', value: '10000', category: 'wallet', label: 'Max Wallet Top-Up (₹)', description: 'Maximum single wallet top-up amount', dataType: 'number' },
  { key: 'driver_payout_schedule', value: 'weekly', category: 'wallet', label: 'Driver Payout Schedule', description: 'How often driver earnings are paid out', dataType: 'string' },

  { key: 'maintenance_mode', value: 'false', category: 'system', label: 'Maintenance Mode', description: 'Pause all ride operations for maintenance', dataType: 'boolean' },
  { key: 'maintenance_message', value: 'We are currently undergoing scheduled maintenance. Please try again later.', category: 'system', label: 'Maintenance Message', description: 'Message shown to users during maintenance', dataType: 'string' },
  { key: 'force_update_version', value: '', category: 'system', label: 'Force Update Version', description: 'Minimum app version required (empty = disabled)', dataType: 'string' },
  { key: 'driver_approval_required', value: 'true', category: 'system', label: 'Driver Approval Required', description: 'New drivers need admin approval before going online', dataType: 'boolean' },
];

async function seedDefaults() {
  for (const s of DEFAULT_SETTINGS) {
    await prisma.platformSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }
}

exports.getSettings = async (req, res, next) => {
  try {
    const { category } = req.query;
    const where = category ? { category } : {};
    const settings = await prisma.platformSetting.findMany({ where, orderBy: { key: 'asc' } });

    const grouped = {};
    for (const s of settings) {
      if (!grouped[s.category]) grouped[s.category] = [];
      grouped[s.category].push(s);
    }

    res.json({ success: true, data: grouped });
  } catch (error) {
    next(error);
  }
};

exports.updateSettings = async (req, res, next) => {
  try {
    const { settings } = req.body;
    if (!Array.isArray(settings) || settings.length === 0) {
      throw new AppError('settings array is required.', 400);
    }

    const updated = [];
    for (const { key, value } of settings) {
      const existing = await prisma.platformSetting.findUnique({ where: { key } });
      if (!existing) throw new AppError(`Setting "${key}" not found.`, 404);
      const u = await prisma.platformSetting.update({ where: { key }, data: { value } });
      updated.push(u);
    }

    await logActivity(req.admin.id, 'update', 'settings', null, req);

    res.json({ success: true, message: 'Settings updated successfully', data: updated });
  } catch (error) {
    next(error);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const admin = await prisma.admin.findUnique({
      where: { id: req.admin.id },
      select: {
        id: true, email: true, name: true, phone: true, avatarUrl: true,
        lastLoginAt: true, lastLoginIp: true, isActive: true, createdAt: true,
        role: {
          select: {
            id: true, name: true, description: true,
            rolePermissions: { select: { permission: { select: { name: true } } } },
          },
        },
      },
    });

    if (!admin) throw new AppError('Admin not found.', 404);

    res.json({
      success: true,
      data: {
        ...admin,
        role: admin.role.name,
        roleId: admin.role.id,
        roleDescription: admin.role.description,
        permissions: admin.role.rolePermissions.map((rp) => rp.permission.name),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { name, phone, avatarUrl } = req.body;

    const admin = await prisma.admin.update({
      where: { id: req.admin.id },
      data: {
        ...(name && { name }),
        ...(phone !== undefined && { phone }),
        ...(avatarUrl !== undefined && { avatarUrl }),
      },
      select: { id: true, email: true, name: true, phone: true, avatarUrl: true },
    });

    await logActivity(req.admin.id, 'update', 'profile', req.admin.id, req);

    res.json({ success: true, message: 'Profile updated successfully', data: admin });
  } catch (error) {
    next(error);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) throw new AppError('Both current and new password are required.', 400);
    if (newPassword.length < 8) throw new AppError('New password must be at least 8 characters.', 400);

    const admin = await prisma.admin.findUnique({ where: { id: req.admin.id } });
    const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!valid) throw new AppError('Current password is incorrect.', 401);

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.admin.update({ where: { id: req.admin.id }, data: { passwordHash } });
    await prisma.refreshToken.updateMany({ where: { adminId: req.admin.id, revokedAt: null }, data: { revokedAt: new Date() } });

    await logActivity(req.admin.id, 'change_password', 'profile', req.admin.id, req);

    res.json({ success: true, message: 'Password changed successfully. Other sessions have been signed out.' });
  } catch (error) {
    next(error);
  }
};

exports.updatePreferences = async (req, res, next) => {
  try {
    const { theme, emailNotifications, pushNotifications } = req.body;

    const admin = await prisma.admin.update({
      where: { id: req.admin.id },
      data: {
        ...(theme !== undefined && { theme }),
        ...(emailNotifications !== undefined && { emailNotifications }),
        ...(pushNotifications !== undefined && { pushNotifications }),
      },
      select: { id: true, theme: true, emailNotifications: true, pushNotifications: true },
    });

    res.json({ success: true, message: 'Preferences updated', data: admin });
  } catch (error) {
    next(error);
  }
};

exports.initSettings = seedDefaults;
