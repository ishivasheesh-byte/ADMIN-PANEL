const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { logActivity } = require('../middleware/auth');
const goBackendClient = require('../services/goBackend/client');

const DEFAULT_PLAN_CATALOG = [
  { vehicleType: 'bike', planType: 'daily', price: 35, label: 'Bike - Daily' },
  { vehicleType: 'bike', planType: 'weekly', price: 99, label: 'Bike - Weekly' },
  { vehicleType: 'bike', planType: 'monthly', price: 249, label: 'Bike - Monthly' },
  { vehicleType: 'auto', planType: 'daily', price: 49, label: 'Auto - Daily' },
  { vehicleType: 'auto', planType: 'weekly', price: 149, label: 'Auto - Weekly' },
  { vehicleType: 'auto', planType: 'monthly', price: 329, label: 'Auto - Monthly' },
  { vehicleType: 'cab_ev', planType: 'daily', price: 89, label: 'Cab EV - Daily' },
  { vehicleType: 'cab_ev', planType: 'weekly', price: 249, label: 'Cab EV - Weekly' },
  { vehicleType: 'cab_ev', planType: 'monthly', price: 579, label: 'Cab EV - Monthly' },
  { vehicleType: 'cab', planType: 'daily', price: 129, label: 'Cab - Daily' },
  { vehicleType: 'cab', planType: 'weekly', price: 329, label: 'Cab - Weekly' },
  { vehicleType: 'cab', planType: 'monthly', price: 749, label: 'Cab - Monthly' },
  { vehicleType: 'cab_xl', planType: 'daily', price: 149, label: 'XL - Daily' },
  { vehicleType: 'cab_xl', planType: 'weekly', price: 499, label: 'XL - Weekly' },
  { vehicleType: 'cab_xl', planType: 'monthly', price: 999, label: 'XL - Monthly' },
];

async function getDynamicPlanCatalog() {
  try {
    const setting = await prisma.platformSetting.findUnique({
      where: { key: 'subscription_plans' },
    });
    if (setting && setting.value) {
      const parsed = JSON.parse(setting.value);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Error fetching subscription plans from settings:', err);
  }
  return DEFAULT_PLAN_CATALOG.map((p) => ({
    ...p,
    status: 'active',
    updatedAt: new Date().toISOString(),
  }));
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function getExpiryDate(planType, startDate) {
  switch (planType) {
    case 'daily': return addDays(startDate, 1);
    case 'weekly': return addDays(startDate, 7);
    case 'monthly': return addDays(startDate, 30);
    default: return addDays(startDate, 1);
  }
}

// ─── GET /subscriptions ────────────────────────────────────────
exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { status, vehicleType, planType, search } = req.query;

    const where = ['1=1'];
    const params = [];
    if (status) { params.push(status); where.push(`s.status = $${params.length}`); }
    if (vehicleType) { params.push(vehicleType); where.push(`s.vehicle_type = $${params.length}`); }
    if (planType) { params.push(planType); where.push(`s.plan_type = $${params.length}`); }

    if (search) {
      params.push(`%${search}%`);
      where.push(`(d.full_name ILIKE $${params.length} OR d.phone ILIKE $${params.length} OR d.id::text = $${params.length})`);
    }

    const base = `
      FROM driver_subscriptions s
      LEFT JOIN drivers d ON d.id::text = s.driver_id
      LEFT JOIN vehicles v ON v.driver_id = d.id
      WHERE ${where.join(' AND ')}
    `;

    const [data, countRes] = await Promise.all([
      query(`SELECT s.id, s.driver_id AS "driverId", s.vehicle_type AS "vehicleType", s.plan_type AS "planType", s.price,
        s.start_date AS "startDate", s.expiry_date AS "expiryDate", s.status, s.payment_method AS "paymentMethod",
        s.auto_renew AS "autoRenew", s.created_at AS "createdAt", s.updated_at AS "updatedAt",
        d.full_name AS "driverName", d.phone, v.plate_number AS "plateNumber", v.model AS "vehicleModel", v.vehicle_type AS "vehicleVehicleType"
        ${base} ORDER BY s.created_at DESC LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${base}`, params),
    ]);

    const subscriptions = data.rows.map((r) => ({
      ...r,
      driver: {
        id: r.driverId,
        name: r.driverName,
        phone: r.phone,
        city: null,
        vehicle: { make: null, model: r.vehicleModel || null, vehicleType: r.vehicleVehicleType || null },
      },
    }));
    subscriptions.forEach((s) => { delete s.driverName; delete s.plateNumber; delete s.vehicleModel; delete s.vehicleVehicleType; });

    res.json({ success: true, data: subscriptions, pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /subscriptions/stats ──────────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const [active, expired, cancelled, revenue, revenueByVehicle] = await Promise.all([
      prisma.driverSubscription.count({ where: { status: 'active' } }),
      prisma.driverSubscription.count({ where: { status: 'expired' } }),
      prisma.driverSubscription.count({ where: { status: 'cancelled' } }),
      prisma.driverSubscription.aggregate({ _sum: { price: true }, where: { status: { in: ['active', 'expired'] } } }),
      prisma.driverSubscription.groupBy({
        by: ['vehicleType'],
        _sum: { price: true },
        _count: true,
        where: { status: { in: ['active', 'expired'] } },
      }),
    ]);

    const totalSubscriptions = active + expired + cancelled;

    res.json({
      success: true,
      data: {
        active,
        expired,
        cancelled,
        totalSubscriptions,
        totalRevenue: revenue._sum.price || 0,
        revenueByVehicle: revenueByVehicle.map((r) => ({
          vehicleType: r.vehicleType,
          revenue: r._sum.price || 0,
          count: r._count,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /subscriptions/driver/:driverId ───────────────────────
exports.getByDriver = async (req, res, next) => {
  try {
    const { driverId } = req.params;

    const driver = await q1(`SELECT id, full_name AS "name", phone FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const [activeSubscription, history] = await Promise.all([
      prisma.driverSubscription.findFirst({
        where: { driverId: String(driverId), status: 'active' },
        orderBy: { expiryDate: 'desc' },
      }),
      prisma.driverSubscription.findMany({
        where: { driverId: String(driverId) },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    res.json({
      success: true,
      data: {
        driver: { id: driver.id, name: driver.name, phone: driver.phone },
        activeSubscription,
        history,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /subscriptions ──────────────────────────────────────
exports.create = async (req, res, next) => {
  try {
    const { driverId, vehicleType, planType, paymentMethod, autoRenew } = req.body;

    const driver = await q1(`SELECT id, full_name AS "name", phone FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const catalog = await getDynamicPlanCatalog();
    const plan = catalog.find((p) => p.vehicleType === vehicleType && p.planType === planType);
    if (!plan) throw new AppError('Invalid vehicle type or plan type.', 400);
    if (plan.status === 'inactive') throw new AppError('This subscription plan is currently inactive.', 400);

    const now = new Date();

    const existingActive = await prisma.driverSubscription.findFirst({
      where: { driverId: String(driverId), status: 'active' },
    });

    let startDate = now;
    let expiryDate = getExpiryDate(planType, now);

    if (existingActive) {
      startDate = existingActive.expiryDate > now ? existingActive.expiryDate : now;
      expiryDate = getExpiryDate(planType, startDate);
    }

    const goRes = await goBackendClient.assignSubscription({
      driverId: Number(driverId),
      vehicleType,
      planType,
      price: plan.price,
      paymentMethod: paymentMethod || 'wallet',
    });

    const subscription = goRes?.data || {
      id: String(Date.now()),
      driverId: String(driverId),
      vehicleType,
      planType,
      price: plan.price,
      startDate,
      expiryDate,
      status: 'active',
      paymentMethod: paymentMethod || 'wallet',
      autoRenew: autoRenew || false,
    };

    await logActivity(req.admin.id, 'create', 'subscriptions', subscription.id, req);

    res.status(201).json({ success: true, message: 'Subscription created', data: subscription });
  } catch (error) {
    next(error);
  }
};

// ─── POST /subscriptions/:id/renew ────────────────────────────
exports.renew = async (req, res, next) => {
  try {
    const subscription = await prisma.driverSubscription.findUnique({ where: { id: req.params.id } });
    if (!subscription) throw new AppError('Subscription not found.', 404);
    if (subscription.status !== 'active') throw new AppError('Only active subscriptions can be renewed.', 400);

    const catalog = await getDynamicPlanCatalog();
    const plan = catalog.find((p) => p.vehicleType === subscription.vehicleType && p.planType === subscription.planType);
    if (!plan) throw new AppError('Plan not found in catalog.', 400);
    if (plan.status === 'inactive') throw new AppError('This subscription plan is currently inactive.', 400);

    const now = new Date();
    const baseDate = subscription.expiryDate > now ? subscription.expiryDate : now;
    const newExpiryDate = getExpiryDate(subscription.planType, baseDate);

    const updated = await prisma.driverSubscription.update({
      where: { id: req.params.id },
      data: { expiryDate: newExpiryDate, price: plan.price },
    });

    await logActivity(req.admin.id, 'update', 'subscriptions', subscription.id, req);

    res.json({ success: true, message: 'Subscription renewed', data: updated });
  } catch (error) {
    next(error);
  }
};

// ─── POST /subscriptions/:id/cancel ───────────────────────────
exports.cancel = async (req, res, next) => {
  try {
    const subscription = await prisma.driverSubscription.findUnique({ where: { id: req.params.id } });
    if (!subscription) throw new AppError('Subscription not found.', 404);
    if (subscription.status === 'cancelled') throw new AppError('Subscription is already cancelled.', 400);

    await goBackendClient.cancelSubscription({
      subscriptionId: String(req.params.id),
      driverId: Number(subscription.driverId),
    });

    const updated = {
      ...subscription,
      status: 'cancelled',
      updatedAt: new Date().toISOString(),
    };

    await logActivity(req.admin.id, 'update', 'subscriptions', subscription.id, req);

    res.json({ success: true, message: 'Subscription cancelled', data: updated });
  } catch (error) {
    next(error);
  }
};

// ─── GET /subscriptions/plans ──────────────────────────────────
exports.getAvailablePlans = async (req, res, next) => {
  try {
    const catalog = await getDynamicPlanCatalog();
    res.json({ success: true, data: catalog });
  } catch (error) {
    next(error);
  }
};

// ─── PUT /subscriptions/plans/:vehicleType ─────────────────────
exports.updatePlan = async (req, res, next) => {
  try {
    const { vehicleType } = req.params;
    const { dailyPrice, weeklyPrice, monthlyPrice, status, label } = req.body;

    const catalog = await getDynamicPlanCatalog();
    const existing = catalog.filter((p) => p.vehicleType === vehicleType);
    if (existing.length === 0) {
      throw new AppError(`Subscription plan for vehicle category '${vehicleType}' not found.`, 404);
    }

    const now = new Date().toISOString();
    const updatedCatalog = catalog.map((p) => {
      if (p.vehicleType !== vehicleType) return p;
      let newPrice = p.price;
      if (p.planType === 'daily' && dailyPrice !== undefined) newPrice = Number(dailyPrice);
      if (p.planType === 'weekly' && weeklyPrice !== undefined) newPrice = Number(weeklyPrice);
      if (p.planType === 'monthly' && monthlyPrice !== undefined) newPrice = Number(monthlyPrice);
      const newStatus = status !== undefined ? status : (p.status || 'active');
      const newLabel = label !== undefined ? label : p.label;
      return {
        ...p,
        price: newPrice,
        status: newStatus,
        label: newLabel,
        updatedAt: now,
      };
    });

    await prisma.platformSetting.upsert({
      where: { key: 'subscription_plans' },
      update: { value: JSON.stringify(updatedCatalog) },
      create: {
        key: 'subscription_plans',
        value: JSON.stringify(updatedCatalog),
        category: 'subscriptions',
        label: 'Subscription Plans',
        dataType: 'json',
      },
    });

    if (req.admin?.id) {
      await logActivity(req.admin.id, 'update', 'subscriptions', `plan_${vehicleType}`, req);
    }

    res.json({
      success: true,
      message: `Subscription plan for ${vehicleType} updated successfully.`,
      data: updatedCatalog,
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /subscriptions/plans ─────────────────────────────────
exports.createPlan = async (req, res, next) => {
  try {
    const { vehicleType, dailyPrice, weeklyPrice, monthlyPrice, status, label } = req.body;
    const normalizedType = vehicleType.toLowerCase().trim().replace(/\s+/g, '_');

    const catalog = await getDynamicPlanCatalog();
    const exists = catalog.some((p) => p.vehicleType === normalizedType);
    if (exists) {
      throw new AppError(`Subscription plan for '${normalizedType}' already exists. Use Edit Plan to update it.`, 400);
    }

    const now = new Date().toISOString();
    const formattedLabel = label?.trim() || normalizedType.replace(/_/g, ' ').toUpperCase();
    const newItems = [
      { vehicleType: normalizedType, planType: 'daily', price: Number(dailyPrice), label: `${formattedLabel} - Daily`, status: status || 'active', updatedAt: now },
      { vehicleType: normalizedType, planType: 'weekly', price: Number(weeklyPrice), label: `${formattedLabel} - Weekly`, status: status || 'active', updatedAt: now },
      { vehicleType: normalizedType, planType: 'monthly', price: Number(monthlyPrice), label: `${formattedLabel} - Monthly`, status: status || 'active', updatedAt: now },
    ];

    const updatedCatalog = [...catalog, ...newItems];

    await prisma.platformSetting.upsert({
      where: { key: 'subscription_plans' },
      update: { value: JSON.stringify(updatedCatalog) },
      create: {
        key: 'subscription_plans',
        value: JSON.stringify(updatedCatalog),
        category: 'subscriptions',
        label: 'Subscription Plans',
        dataType: 'json',
      },
    });

    if (req.admin?.id) {
      await logActivity(req.admin.id, 'create', 'subscriptions', `plan_${normalizedType}`, req);
    }

    res.status(201).json({
      success: true,
      message: `Subscription plan for ${formattedLabel} created successfully.`,
      data: updatedCatalog,
    });
  } catch (error) {
    next(error);
  }
};

exports.getDynamicPlanCatalog = getDynamicPlanCatalog;
exports.PLAN_CATALOG = DEFAULT_PLAN_CATALOG;
