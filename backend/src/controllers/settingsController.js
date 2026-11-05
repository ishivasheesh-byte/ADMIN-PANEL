const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const { logActivity } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { DEFAULT_OPERATIONAL_REGION } = require('../config/constants');

const configuredRainPercent = (key, fallback) => {
  const value = Number(process.env[key]);
  return Number.isInteger(value) && value >= 0 && value <= 30 ? String(value) : String(fallback);
};

const CITY_COORDINATES = {
  'delhi ncr': { lat: 28.6139, lng: 77.2090, label: 'Delhi NCR' },
  'delhi': { lat: 28.6139, lng: 77.2090, label: 'Delhi' },
  'new delhi': { lat: 28.6139, lng: 77.2090, label: 'New Delhi' },
  'bengaluru': { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
  'bangalore': { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
  'mumbai': { lat: 19.0760, lng: 72.8777, label: 'Mumbai' },
  'hyderabad': { lat: 17.3850, lng: 78.4867, label: 'Hyderabad' },
  'pune': { lat: 18.5204, lng: 73.8567, label: 'Pune' },
  'chennai': { lat: 13.0827, lng: 80.2707, label: 'Chennai' },
  'kolkata': { lat: 22.5726, lng: 88.3639, label: 'Kolkata' },
  'jaipur': { lat: 26.9124, lng: 75.7873, label: 'Jaipur' },
  'lucknow': { lat: 26.8467, lng: 80.9462, label: 'Lucknow' },
  'kochi': { lat: 9.9312, lng: 76.2673, label: 'Kochi' },
  'davangere': { lat: 14.4644, lng: 75.9218, label: 'Davangere' },
  'ahmedabad': { lat: 23.0225, lng: 72.5714, label: 'Ahmedabad' },
  'chandigarh': { lat: 30.7333, lng: 76.7794, label: 'Chandigarh' },
};

function resolveOperationalLocation(settingsList = []) {
  const map = {};
  for (const s of settingsList) {
    if (s && s.key) map[s.key] = s.value;
  }

  let city = (map.platform_city || '').trim();
  let address = (map.platform_address || '').trim();
  let lat = parseFloat(map.platform_latitude);
  let lng = parseFloat(map.platform_longitude);

  if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) {
    const cityKey = city.toLowerCase();
    const cityCoord = CITY_COORDINATES[cityKey];
    if (cityCoord) {
      lat = cityCoord.lat;
      lng = cityCoord.lng;
    }
  }

  // Auto-reconcile coordinate/city mismatches: if coordinates are around Delhi NCR (28.614, 77.209)
  if (!isNaN(lat) && !isNaN(lng)) {
    const distFromDelhi = Math.sqrt((lat - 28.6139) ** 2 + (lng - 77.2090) ** 2);
    if (distFromDelhi < 0.6 && (!city || city.toLowerCase().includes('bengaluru') || city.toLowerCase().includes('bangalore'))) {
      city = 'Delhi NCR';
      if (!address || address.toLowerCase().includes('bengaluru') || address.toLowerCase().includes('karnataka')) {
        address = 'Connaught Place, New Delhi, Delhi NCR, India';
      }
    }
  }

  const isConfigured = Boolean(city || (!isNaN(lat) && !isNaN(lng)));

  return {
    city: city || DEFAULT_OPERATIONAL_REGION.city,
    address: address || (city ? `${city}, India` : DEFAULT_OPERATIONAL_REGION.address),
    latitude: !isNaN(lat) ? lat : DEFAULT_OPERATIONAL_REGION.latitude,
    longitude: !isNaN(lng) ? lng : DEFAULT_OPERATIONAL_REGION.longitude,
    radiusKm: DEFAULT_OPERATIONAL_REGION.radiusKm,
    isConfigured,
  };
}

const DEFAULT_SETTINGS = [
  { key: 'platform_name', value: 'Torkk', category: 'general', label: 'Platform Name', description: 'Display name of the platform', dataType: 'string' },
  { key: 'platform_email', value: 'support@torkk.com', category: 'general', label: 'Support Email', description: 'Public support contact email', dataType: 'string' },
  { key: 'platform_phone', value: '+91 80 4567 8900', category: 'general', label: 'Support Phone', description: 'Public support contact phone', dataType: 'string' },
  { key: 'platform_city', value: DEFAULT_OPERATIONAL_REGION.city, category: 'general', label: 'Primary City', description: 'Default city/region for operations', dataType: 'string' },
  { key: 'platform_address', value: DEFAULT_OPERATIONAL_REGION.address, category: 'general', label: 'Base Operational Address', description: 'Headquarters or central dispatch operations address', dataType: 'string' },
  { key: 'platform_latitude', value: String(DEFAULT_OPERATIONAL_REGION.latitude), category: 'general', label: 'Operational Center Latitude', description: 'Default map center latitude for operations and Live Rides fallback', dataType: 'number' },
  { key: 'platform_longitude', value: String(DEFAULT_OPERATIONAL_REGION.longitude), category: 'general', label: 'Operational Center Longitude', description: 'Default map center longitude for operations and Live Rides fallback', dataType: 'number' },
  { key: 'time_format', value: '12h', category: 'general', label: 'Time Format', description: 'Default time display format for the admin panel', dataType: 'string' },
  { key: 'date_format', value: 'dd/mm/yyyy', category: 'general', label: 'Date Format', description: 'Default date display format for the admin panel', dataType: 'string' },

  { key: 'platform_fee_percent', value: '20', category: 'rides', label: 'Platform Fee (%)', description: 'Percentage commission on each ride', dataType: 'number' },
  { key: 'min_fare', value: '50', category: 'rides', label: 'Minimum Fare (₹)', description: 'Minimum ride fare charged to customers', dataType: 'number' },
  { key: 'max_ride_distance_km', value: '100', category: 'rides', label: 'Max Ride Distance (km)', description: 'Maximum allowed ride distance', dataType: 'number' },
  { key: 'auto_assign_drivers', value: 'true', category: 'rides', label: 'Auto-Assign Drivers', description: 'Automatically assign nearest driver to ride requests', dataType: 'boolean' },
  { key: 'surge_pricing_enabled', value: 'false', category: 'rides', label: 'Surge Pricing', description: 'Enable dynamic pricing during peak hours', dataType: 'boolean' },
  { key: 'rain_car_surcharge_light_percent', value: configuredRainPercent('RAIN_CAR_SURCHARGE_LIGHT_PERCENT', 5), category: 'rides', label: 'Rain Surcharge · Light (%)', description: 'Car/Cab fare increase when light rain is expected (0–30%)', dataType: 'number' },
  { key: 'rain_car_surcharge_moderate_percent', value: configuredRainPercent('RAIN_CAR_SURCHARGE_MODERATE_PERCENT', 10), category: 'rides', label: 'Rain Surcharge · Moderate (%)', description: 'Car/Cab fare increase during moderate rain (0–30%)', dataType: 'number' },
  { key: 'rain_car_surcharge_heavy_percent', value: configuredRainPercent('RAIN_CAR_SURCHARGE_HEAVY_PERCENT', 15), category: 'rides', label: 'Rain Surcharge · Heavy (%)', description: 'Car/Cab fare increase during heavy rain (0–30%)', dataType: 'number' },
  { key: 'rain_bike_discount_percent', value: configuredRainPercent('RAIN_BIKE_DISCOUNT_PERCENT', 5), category: 'rides', label: 'Rain Bike Discount (%)', description: 'Bike fare discount during rain (0–30%)', dataType: 'number' },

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

    const operationalLocation = resolveOperationalLocation(settings);

    res.json({ success: true, data: grouped, operationalLocation });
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

    for (const { key, value } of settings) {
      if (key?.startsWith('rain_')) {
        const percent = Number(value);
        if (!Number.isInteger(percent) || percent < 0 || percent > 30) {
          throw new AppError(`${key} must be a whole percentage from 0 to 30.`, 400);
        }
      }
    }

    const updated = [];
    for (const { key, value } of settings) {
      const u = await prisma.platformSetting.upsert({
        where: { key },
        update: { value: String(value ?? '') },
        create: {
          key,
          value: String(value ?? ''),
          category: key.startsWith('platform_') ? 'general' : 'rides',
          label: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          dataType: key.includes('latitude') || key.includes('longitude') ? 'number' : 'string',
        },
      });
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
    // Delete every refresh token so the concurrent-refresh grace cannot revive
    // sessions invalidated by a password change.
    await prisma.refreshToken.deleteMany({ where: { adminId: req.admin.id } });

    await logActivity(req.admin.id, 'change_password', 'profile', req.admin.id, req);

    res.json({ success: true, message: 'Password changed. Refresh sessions were revoked; already-issued access tokens expire normally.' });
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
