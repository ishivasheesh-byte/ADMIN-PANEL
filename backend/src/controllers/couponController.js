const prisma = require('../config/database');
const { query } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { broadcastToAdmins } = require('../config/socket');
const { escapeCsvField } = require('../utils/csv');

// ─── GET /coupons/stats ──────────────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const now = new Date();
    const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [activeCoupons, totalRedemptions, totalDiscount, expiringSoon, totalCoupons, disabledCoupons] = await Promise.all([
      prisma.coupon.count({ where: { status: 'active' } }),
      prisma.couponRedemption.count(),
      prisma.couponRedemption.aggregate({ _sum: { discountAmount: true } }),
      prisma.coupon.count({
        where: { status: 'active', validUntil: { lte: sevenDays } },
      }),
      prisma.coupon.count(),
      prisma.coupon.count({ where: { status: 'disabled' } }),
    ]);

    res.json({
      success: true,
      data: {
        activeCoupons,
        totalRedemptions,
        totalDiscountGiven: totalDiscount._sum.discountAmount || 0,
        expiringSoon,
        totalCoupons,
        disabledCoupons,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET /coupons ────────────────────────────────────────────
exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { status, search, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

    const where = {};
    if (status) where.status = status;

    if (search) {
      where.OR = [
        { code: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { applicableCity: { contains: search, mode: 'insensitive' } },
      ];
    }

    const sortField = sortBy === 'code' ? 'code' : sortBy === 'expiry' ? 'validUntil' : sortBy === 'usage' ? 'currentUsage' : 'createdAt';

    const [coupons, total] = await Promise.all([
      prisma.coupon.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortField]: sortOrder },
        include: { _count: { select: { redemptions: true } } },
      }),
      prisma.coupon.count({ where }),
    ]);

    const formatted = coupons.map((c) => ({
      ...c,
      redemptions: c._count.redemptions,
      _count: undefined,
    }));

    res.json({ success: true, data: formatted, pagination: formatPaginationResponse(total, page, limit) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /coupons/:id ────────────────────────────────────────
exports.getById = async (req, res, next) => {
  try {
    const coupon = await prisma.coupon.findUnique({
      where: { id: req.params.id },
    });
    if (!coupon) throw new AppError('Coupon not found.', 404);

    const { rows: redemptionRows } = await query(`
      SELECT cr.id, cr.coupon_id AS "couponId", cr.customer_id AS "customerId", cr.ride_id AS "rideId",
        cr.discount_amount AS "discountAmount", cr.created_at AS "createdAt",
        c.full_name AS "customerName", c.email AS "customerEmail", c.phone AS "customerPhone"
      FROM coupon_redemptions cr
      LEFT JOIN users c ON c.id::text = cr.customer_id
      WHERE cr.coupon_id = $1
      ORDER BY cr.created_at DESC
      LIMIT 10
    `, [coupon.id]);

    const redemptions = redemptionRows.map((r) => {
      const redemption = { ...r };
      redemption.customer = r.customerId ? { name: r.customerName, email: r.customerEmail, phone: r.customerPhone } : null;
      delete redemption.customerName;
      delete redemption.customerEmail;
      delete redemption.customerPhone;
      return redemption;
    });

    res.json({ success: true, data: { ...coupon, redemptions } });
  } catch (error) {
    next(error);
  }
};

// ─── POST /coupons ───────────────────────────────────────────
exports.create = async (req, res, next) => {
  try {
    const {
      code, description, discountType, discountValue,
      maxDiscount, minFare, maxUsage, validFrom, validUntil, applicableCity,
    } = req.body;

    if (!code || !description || !discountType || !discountValue || !maxUsage || !validFrom || !validUntil) {
      throw new AppError('Missing required fields: code, description, discountType, discountValue, maxUsage, validFrom, validUntil.', 400);
    }

    const existing = await prisma.coupon.findUnique({ where: { code: code.toUpperCase() } });
    if (existing) throw new AppError('Coupon code already exists.', 409);

    const fromDate = new Date(validFrom);
    const untilDate = new Date(validUntil);
    if (untilDate <= fromDate) throw new AppError('Valid until date must be after valid from date.', 400);

    if (discountType === 'percentage' && discountValue > 100) {
      throw new AppError('Percentage discount cannot exceed 100%.', 400);
    }

    if (discountType === 'percentage' && maxDiscount && maxDiscount <= 0) {
      throw new AppError('Max discount must be greater than 0 for percentage coupons.', 400);
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: code.toUpperCase(),
        description,
        discountType,
        discountValue: parseFloat(discountValue),
        maxDiscount: maxDiscount ? parseFloat(maxDiscount) : null,
        minFare: minFare ? parseFloat(minFare) : null,
        maxUsage: parseInt(maxUsage),
        validFrom: fromDate,
        validUntil: untilDate,
        applicableCity: applicableCity || null,
        status: fromDate <= new Date() ? 'active' : 'disabled',
      },
    });

    broadcastToAdmins('coupon:update', { couponId: coupon.id, action: 'created', coupon });
    res.status(201).json({ success: true, message: 'Coupon created', data: coupon });
  } catch (error) {
    next(error);
  }
};

// ─── PUT /coupons/:id ────────────────────────────────────────
exports.update = async (req, res, next) => {
  try {
    const { description, discountType, discountValue, maxDiscount, minFare, applicableCity } = req.body;

    const existing = await prisma.coupon.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Coupon not found.', 404);

    if (existing.currentUsage > 0) {
      if (discountType && discountType !== existing.discountType) {
        throw new AppError('Cannot change discount type after coupon has been used.', 400);
      }
      if (discountValue && parseFloat(discountValue) !== existing.discountValue) {
        throw new AppError('Cannot change discount value after coupon has been used.', 400);
      }
    }

    const coupon = await prisma.coupon.update({
      where: { id: req.params.id },
      data: {
        ...(description && { description }),
        ...(discountType && { discountType }),
        ...(discountValue !== undefined && { discountValue: parseFloat(discountValue) }),
        ...(maxDiscount !== undefined && { maxDiscount: maxDiscount ? parseFloat(maxDiscount) : null }),
        ...(minFare !== undefined && { minFare: minFare ? parseFloat(minFare) : null }),
        ...(applicableCity !== undefined && { applicableCity: applicableCity || null }),
      },
    });

    broadcastToAdmins('coupon:update', { couponId: coupon.id, action: 'updated', coupon });
    res.json({ success: true, message: 'Coupon updated', data: coupon });
  } catch (error) {
    next(error);
  }
};

// ─── PATCH /coupons/:id/status ───────────────────────────────
exports.toggleStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const validStatuses = ['active', 'disabled', 'expired'];
    if (!validStatuses.includes(status)) {
      throw new AppError(`Invalid status. Must be one of: ${validStatuses.join(', ')}`, 400);
    }

    const existing = await prisma.coupon.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Coupon not found.', 404);

    if (status === 'active' && existing.validUntil < new Date()) {
      throw new AppError('Cannot activate an expired coupon. Update the expiry date first.', 400);
    }

    if (status === 'active' && existing.currentUsage >= existing.maxUsage) {
      throw new AppError('Cannot activate a coupon that has reached its usage limit.', 400);
    }

    const coupon = await prisma.coupon.update({
      where: { id: req.params.id },
      data: { status },
    });

    broadcastToAdmins('coupon:update', { couponId: coupon.id, action: 'status_changed', coupon });
    res.json({ success: true, message: `Coupon ${status === 'active' ? 'activated' : status === 'disabled' ? 'disabled' : 'expired'}`, data: coupon });
  } catch (error) {
    next(error);
  }
};

// ─── DELETE /coupons/:id ─────────────────────────────────────
exports.remove = async (req, res, next) => {
  try {
    const existing = await prisma.coupon.findUnique({
      where: { id: req.params.id },
      include: { _count: { select: { redemptions: true } } },
    });
    if (!existing) throw new AppError('Coupon not found.', 404);

    if (existing._count.redemptions > 0) {
      throw new AppError('Cannot delete a coupon that has been redeemed. Disable it instead.', 400);
    }

    await prisma.coupon.delete({ where: { id: req.params.id } });
    broadcastToAdmins('coupon:update', { couponId: req.params.id, action: 'deleted' });
    res.json({ success: true, message: 'Coupon deleted' });
  } catch (error) {
    next(error);
  }
};

// ─── GET /coupons/export ─────────────────────────────────────
exports.exportCsv = async (req, res, next) => {
  try {
    const { status, search } = req.query;

    const where = {};
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { code: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { applicableCity: { contains: search, mode: 'insensitive' } },
      ];
    }

    const coupons = await prisma.coupon.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { redemptions: true } } },
    });

    const esc = escapeCsvField;
    const header = 'Code,Description,Type,Discount Value,Max Discount,Min Fare,Usage Used,Usage Limit,Valid From,Valid Until,City,Status,Created At\n';
    const rows = coupons.map(c => [
      esc(c.code),
      esc(c.description),
      esc(c.discountType),
      esc(c.discountValue),
      esc(c.maxDiscount || ''),
      esc(c.minFare || ''),
      esc(c._count.redemptions),
      esc(c.maxUsage),
      esc(c.validFrom ? new Date(c.validFrom).toLocaleDateString('en-IN') : ''),
      esc(c.validUntil ? new Date(c.validUntil).toLocaleDateString('en-IN') : ''),
      esc(c.applicableCity || 'All'),
      esc(c.status),
      esc(c.createdAt ? new Date(c.createdAt).toLocaleString('en-IN') : ''),
    ].join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="coupons.csv"');
    res.send(header + rows);
  } catch (error) {
    next(error);
  }
};

// ─── GET /coupons/analytics/:id ──────────────────────────────
exports.getAnalytics = async (req, res, next) => {
  try {
    const coupon = await prisma.coupon.findUnique({ where: { id: req.params.id } });
    if (!coupon) throw new AppError('Coupon not found.', 404);

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [totalRedemptions, totalDiscount, uniqueCustomers, recentRedemptionRows, dailyRedemptions] = await Promise.all([
      prisma.couponRedemption.count({ where: { couponId: coupon.id } }),
      prisma.couponRedemption.aggregate({ where: { couponId: coupon.id }, _sum: { discountAmount: true }, _avg: { discountAmount: true } }),
      prisma.couponRedemption.findMany({
        where: { couponId: coupon.id },
        select: { customerId: true },
        distinct: ['customerId'],
      }),
      query(`
        SELECT cr.id, cr.customer_id AS "customerId", cr.discount_amount AS "discountAmount", cr.created_at AS "createdAt",
          c.full_name AS "customerName", c.phone AS "customerPhone"
        FROM coupon_redemptions cr
        LEFT JOIN users c ON c.id::text = cr.customer_id
        WHERE cr.coupon_id = $1 AND cr.created_at >= $2
        ORDER BY cr.created_at DESC
        LIMIT 50
      `, [coupon.id, thirtyDaysAgo]),
      prisma.$queryRaw`
        SELECT DATE(created_at) as date, COUNT(*) as count, SUM(discount_amount) as discount
        FROM coupon_redemptions
        WHERE coupon_id = ${coupon.id}
        GROUP BY DATE(created_at)
        ORDER BY date DESC
        LIMIT 30
      `,
    ]);

    const recentRedemptions = recentRedemptionRows.rows.map((r) => {
      const redemption = { ...r };
      redemption.customer = r.customerId ? { name: r.customerName, phone: r.customerPhone } : null;
      delete redemption.customerName;
      delete redemption.customerPhone;
      return redemption;
    });

    res.json({
      success: true,
      data: {
        coupon,
        stats: {
          totalRedemptions,
          totalDiscountGiven: totalDiscount._sum.discountAmount || 0,
          avgDiscount: totalDiscount._avg.discountAmount || 0,
          uniqueCustomers: uniqueCustomers.length,
          usagePercentage: coupon.maxUsage > 0 ? Math.round((totalRedemptions / coupon.maxUsage) * 100) : 0,
        },
        dailyRedemptions: dailyRedemptions.map(d => ({
          date: d.date,
          count: Number(d.count),
          discount: Number(d.discount),
        })),
        recentRedemptions,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /coupons/validate ──────────────────────────────────
exports.validateCoupon = async (req, res, next) => {
  try {
    const { code, fareAmount } = req.body;
    if (!code) throw new AppError('Coupon code is required.', 400);

    const coupon = await prisma.coupon.findUnique({ where: { code: code.toUpperCase() } });
    if (!coupon) throw new AppError('Invalid coupon code.', 404);

    const now = new Date();
    if (coupon.status === 'disabled') throw new AppError('This coupon has been disabled.', 400);
    if (coupon.status === 'expired' || coupon.validUntil < now) throw new AppError('This coupon has expired.', 400);
    if (coupon.validFrom > now) throw new AppError('This coupon is not yet active.', 400);
    if (coupon.currentUsage >= coupon.maxUsage) throw new AppError('This coupon has reached its usage limit.', 400);

    if (coupon.minFare && fareAmount && parseFloat(fareAmount) < coupon.minFare) {
      throw new AppError(`Minimum fare of ₹${coupon.minFare} required to use this coupon.`, 400);
    }

    let discount = 0;
    if (coupon.discountType === 'percentage') {
      discount = (parseFloat(fareAmount || 0) * coupon.discountValue) / 100;
      if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
    } else {
      discount = coupon.discountValue;
    }

    res.json({
      success: true,
      data: {
        valid: true,
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        maxDiscount: coupon.maxDiscount,
        minFare: coupon.minFare,
        applicableCity: coupon.applicableCity,
        estimatedDiscount: Math.round(discount * 100) / 100,
      },
    });
  } catch (error) {
    next(error);
  }
};
