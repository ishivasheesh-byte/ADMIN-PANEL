const prisma = require('../config/database');
const { q1, query } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { getRazorpay } = require('../config/razorpay');

exports.getSetting = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const setting = await prisma.autoRechargeSetting.findUnique({
      where: { driverId },
      select: {
        id: true, driverId: true, isEnabled: true, threshold: true, rechargeAmount: true,
        mandateStatus: true, lastRechargedAt: true, updatedAt: true,
      },
    });

    res.json({
      success: true,
      data: setting || { driverId, isEnabled: false, threshold: 100, rechargeAmount: 500, mandateStatus: 'inactive', lastRechargedAt: null },
    });
  } catch (error) {
    next(error);
  }
};

exports.upsertSetting = async (req, res, next) => {
  try {
    const { driverId } = req.params;
    const { isEnabled, threshold, rechargeAmount } = req.body;

    const driver = await q1(`SELECT id, full_name AS name, phone FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const setting = await prisma.autoRechargeSetting.upsert({
      where: { driverId },
      create: {
        driverId,
        isEnabled: isEnabled ?? false,
        threshold: threshold ?? 100,
        rechargeAmount: rechargeAmount ?? 500,
      },
      update: {
        ...(isEnabled !== undefined && { isEnabled }),
        ...(threshold !== undefined && { threshold }),
        ...(rechargeAmount !== undefined && { rechargeAmount }),
      },
      select: {
        id: true, driverId: true, isEnabled: true, threshold: true, rechargeAmount: true,
        mandateStatus: true, lastRechargedAt: true, updatedAt: true,
      },
    });

    res.json({ success: true, data: setting });
  } catch (error) {
    next(error);
  }
};

exports.getAllEnabled = async (req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT s.id, s.driver_id AS "driverId", s.is_enabled AS "isEnabled", s.threshold,
        s.recharge_amount AS "rechargeAmount", s.razorpay_customer_id AS "razorpayCustomerId",
        s.razorpay_payment_method_id AS "razorpayPaymentMethodId", s.mandate_id AS "mandateId",
        s.mandate_status AS "mandateStatus", s.last_recharged_at AS "lastRechargedAt",
        s.created_at AS "createdAt", s.updated_at AS "updatedAt",
        d.full_name AS "driverName", d.phone AS "driverPhone"
      FROM auto_recharge_settings s
      LEFT JOIN drivers d ON d.id::text = s.driver_id
      WHERE s.is_enabled = TRUE
      ORDER BY s.updated_at DESC
    `);

    const settings = rows.map((r) => ({
      ...r,
      driver: { id: r.driverId, name: r.driverName, phone: r.driverPhone },
    }));
    settings.forEach((s) => { delete s.driverName; delete s.driverPhone; });

    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};

exports.createMandateOrder = async (req, res, next) => {
  try {
    const razorpay = getRazorpay();
    if (!razorpay) throw new AppError('Payment gateway not configured.', 503);

    const { driverId } = req.params;
    const driver = await q1(`SELECT id, full_name AS name, phone FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const setting = await prisma.autoRechargeSetting.findUnique({ where: { driverId } });
    if (!setting) throw new AppError('Auto-recharge not configured for this driver.', 400);

    let customerId = setting.razorpayCustomerId;

    if (!customerId) {
      const customer = await razorpay.customers.create({
        name: driver.name || `Driver ${driverId.slice(0, 8)}`,
        email: driver.email || undefined,
        contact: driver.phone || undefined,
        notes: { driverId, source: 'auto-recharge-mandate' },
      });
      customerId = customer.id;

      await prisma.autoRechargeSetting.update({
        where: { driverId },
        data: { razorpayCustomerId: customerId },
      });
    }

    const amount = setting.rechargeAmount;
    const receipt = `ar_mandate_${driverId.slice(0, 8)}_${Date.now()}`;

    const order = await razorpay.orders.create({
      amount: amount * 100,
      currency: 'INR',
      receipt,
      method: 'emandate',
      payment_capture: 1,
      notes: { driverId, type: 'auto_recharge_mandate', threshold: setting.threshold, rechargeAmount: amount },
    });

    await prisma.autoRechargeSetting.update({
      where: { driverId },
      data: { mandateStatus: 'pending' },
    });

    res.json({
      success: true,
      data: {
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        razorpayKey: process.env.RAZORPAY_KEY,
        customerId,
        driverId,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.verifyMandate = async (req, res, next) => {
  try {
    const razorpay = getRazorpay();
    if (!razorpay) throw new AppError('Payment gateway not configured.', 503);

    const { driverId } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new AppError('Missing required payment verification fields.', 400);
    }

    const crypto = require('crypto');
    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      await prisma.autoRechargeSetting.update({
        where: { driverId },
        data: { mandateStatus: 'failed' },
      });
      throw new AppError('Payment signature mismatch.', 400);
    }

    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    if (payment.status !== 'captured' && payment.status !== 'authorized') {
      await prisma.autoRechargeSetting.update({
        where: { driverId },
        data: { mandateStatus: 'failed' },
      });
      throw new AppError(`Payment not captured: ${payment.status}`, 400);
    }

    const paymentMethodId = payment.method === 'upi' ? payment.upi?.vpa : null;

    await prisma.autoRechargeSetting.update({
      where: { driverId },
      data: {
        mandateStatus: 'active',
        razorpayPaymentMethodId: razorpay_payment_id,
      },
    });

    res.json({ success: true, message: 'Mandate verified and activated.' });
  } catch (error) {
    next(error);
  }
};
