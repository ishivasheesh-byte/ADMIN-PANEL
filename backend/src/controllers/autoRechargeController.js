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

    const driver = await q1(`SELECT id, full_name AS name, phone, email FROM drivers WHERE id = $1`, [driverId]);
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
    const driver = await q1(`SELECT id, full_name AS name, phone, email FROM drivers WHERE id = $1`, [driverId]);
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

    const authorizationMaxAmount = Math.max(500, Math.round(Number(setting.rechargeAmount) * 100));
    const expireAt = Math.floor(Date.now() / 1000) + (10 * 365 * 24 * 60 * 60);
    const receipt = `ar_mandate_${driverId.slice(0, 8)}_${Date.now()}`;

    const order = await razorpay.orders.create({
      amount: 0,
      currency: 'INR',
      receipt,
      method: 'emandate',
      customer_id: customerId,
      payment_capture: true,
      token: {
        auth_type: 'netbanking',
        max_amount: authorizationMaxAmount,
        expire_at: expireAt,
        notes: { driverId: String(driverId), purpose: 'driver_wallet_auto_recharge' },
      },
      notes: { driverId: String(driverId), type: 'auto_recharge_mandate', threshold: String(setting.threshold), rechargeAmount: String(setting.rechargeAmount) },
    });

    await prisma.autoRechargeSetting.update({
      where: { driverId },
      data: { mandateStatus: 'pending', mandateId: order.id, razorpayPaymentMethodId: null },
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
        recurring: true,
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

    const suppliedSignature = String(razorpay_signature);
    if (expectedSignature.length !== suppliedSignature.length
      || !crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(suppliedSignature))) {
      throw new AppError('Payment signature mismatch.', 400);
    }

    const setting = await prisma.autoRechargeSetting.findUnique({ where: { driverId } });
    if (!setting || setting.mandateId !== razorpay_order_id || !setting.razorpayCustomerId) {
      throw new AppError('Mandate order does not match this driver.', 409);
    }

    const order = await razorpay.orders.fetch(razorpay_order_id);
    if (order.id !== setting.mandateId
      || String(order.notes?.driverId) !== String(driverId)
      || (order.customer_id && order.customer_id !== setting.razorpayCustomerId)
      || order.currency !== 'INR'
      || Number(order.amount) !== 0) {
      throw new AppError('Mandate authorization order does not match this driver.', 409);
    }

    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    if (payment.status !== 'captured' && payment.status !== 'authorized') {
      throw new AppError(`Payment not captured: ${payment.status}`, 400);
    }
    if (payment.id !== razorpay_payment_id
      || payment.order_id !== razorpay_order_id
      || payment.customer_id !== setting.razorpayCustomerId
      || payment.currency !== 'INR'
      || Number(payment.amount) !== 0
      || !payment.token_id) {
      throw new AppError('Mandate payment details do not match the authorization order.', 409);
    }

    const tokenCollection = await razorpay.customers.fetchTokens(setting.razorpayCustomerId);
    const token = tokenCollection.items?.find((item) => item.id === payment.token_id);
    const tokenIsActive = token?.recurring === true && token?.recurring_details?.status === 'confirmed';

    await prisma.autoRechargeSetting.update({
      where: { driverId },
      data: {
        mandateStatus: tokenIsActive ? 'active' : 'pending',
        razorpayPaymentMethodId: tokenIsActive ? payment.token_id : null,
      },
    });

    res.json({
      success: true,
      data: { mandateStatus: tokenIsActive ? 'active' : 'pending' },
      message: tokenIsActive
        ? 'Mandate verified and activated.'
        : 'Authorization received; recurring mandate approval is still pending.',
    });
  } catch (error) {
    next(error);
  }
};
