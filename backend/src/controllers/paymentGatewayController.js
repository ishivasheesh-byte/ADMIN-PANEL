const crypto = require('crypto');
const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { getRazorpay } = require('../config/razorpay');
const { AppError } = require('../middleware/errorHandler');
const { generateTransactionId, calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { logActivity } = require('../middleware/auth');
const { broadcastToAdmins } = require('../config/socket');
const { getDynamicPlanCatalog } = require('./subscriptionController');
const goBackendClient = require('../services/goBackend/client');
const { getSubscriptionExpiryDate } = require('../utils/subscriptionDates');
const { handleAutoRechargeWebhook } = require('../services/autoRechargeScheduler');

const PLAN_CATALOG = [
  { vehicleType: 'bike', planType: 'daily', price: 35 },
  { vehicleType: 'bike', planType: 'weekly', price: 99 },
  { vehicleType: 'bike', planType: 'monthly', price: 249 },
  { vehicleType: 'auto', planType: 'daily', price: 49 },
  { vehicleType: 'auto', planType: 'weekly', price: 149 },
  { vehicleType: 'auto', planType: 'monthly', price: 329 },
  { vehicleType: 'cab_ev', planType: 'daily', price: 89 },
  { vehicleType: 'cab_ev', planType: 'weekly', price: 249 },
  { vehicleType: 'cab_ev', planType: 'monthly', price: 579 },
  { vehicleType: 'cab', planType: 'daily', price: 129 },
  { vehicleType: 'cab', planType: 'weekly', price: 329 },
  { vehicleType: 'cab', planType: 'monthly', price: 749 },
  { vehicleType: 'cab_xl', planType: 'daily', price: 149 },
  { vehicleType: 'cab_xl', planType: 'weekly', price: 499 },
  { vehicleType: 'cab_xl', planType: 'monthly', price: 999 },
];

async function findPendingSubscriptionPayment(razorpayOrderId, status = 'pending') {
  if (!razorpayOrderId) return null;
  const candidates = await prisma.payment.findMany({
    where: { type: 'subscription', status, metadata: { contains: razorpayOrderId } },
    select: { id: true, metadata: true },
  });
  return candidates.find((candidate) => {
    try {
      const metadata = typeof candidate.metadata === 'string' ? JSON.parse(candidate.metadata) : candidate.metadata;
      return metadata?.razorpayOrderId === razorpayOrderId;
    } catch {
      return false;
    }
  }) || null;
}

// ─── POST /razorpay/create-order ─────────────────────────────────
// Creates a Razorpay order for a subscription purchase
exports.createOrder = async (req, res, next) => {
  try {
    const razorpay = getRazorpay();
    if (!razorpay) throw new AppError('Payment gateway not configured.', 503);

    const { driverId, vehicleType, planType } = req.body;

    const driver = await q1(`SELECT id, full_name AS "name", phone FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const catalog = await getDynamicPlanCatalog();
    const plan = catalog.find((p) => p.vehicleType === vehicleType && p.planType === planType) || PLAN_CATALOG.find((p) => p.vehicleType === vehicleType && p.planType === planType);
    if (!plan) throw new AppError('Invalid vehicle type or plan type.', 400);

    const receiptId = `sub_${String(driverId).slice(0, 8)}_${Date.now()}`;

    const order = await razorpay.orders.create({
      amount: plan.price * 100, // Razorpay expects paise
      currency: 'INR',
      receipt: receiptId,
      notes: {
        driverId,
        vehicleType,
        planType,
        type: 'subscription',
      },
    });

    // Store pending order in metadata
    const pendingRecord = await prisma.payment.create({
      data: {
        transactionId: generateTransactionId(),
        driverId: String(driverId),
        type: 'subscription',
        amount: plan.price,
        fee: 0,
        netAmount: plan.price,
        method: 'razorpay',
        status: 'pending',
        description: `Subscription: ${vehicleType} ${planType} for driver ${driver.name}`,
        metadata: JSON.stringify({
          razorpayOrderId: order.id,
          driverId: String(driverId),
          vehicleType,
          planType,
          price: plan.price,
        }),
      },
    });

    await logActivity(req.admin.id, 'create', 'razorpay_orders', pendingRecord.id, req);

    res.status(201).json({
      success: true,
      data: {
        orderId: order.id,
        amount: plan.price * 100,
        currency: 'INR',
        key: process.env.RAZORPAY_KEY,
        driverName: driver.name,
        driverPhone: driver.phone,
        planLabel: `${vehicleType.replace('_', ' ').toUpperCase()} ${planType}`,
        planPrice: plan.price,
        paymentRecordId: pendingRecord.id,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /razorpay/verify ──────────────────────────────────────
// Verifies payment signature after checkout (called from frontend)
exports.verifyPayment = async (req, res, next) => {
  try {
    const razorpay = getRazorpay();
    if (!razorpay) throw new AppError('Payment gateway not configured.', 503);

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentRecordId } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !paymentRecordId) {
      throw new AppError('Missing payment verification parameters.', 400);
    }

    // Verify signature
    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) throw new AppError('Payment verification is not configured.', 503);
    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(body)
      .digest('hex');

    const suppliedSignature = String(razorpay_signature);
    if (expectedSignature.length !== suppliedSignature.length
      || !crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(suppliedSignature))) {
      throw new AppError('Payment verification failed. Invalid signature.', 400);
    }

    // Fetch payment details from Razorpay
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (payment.status !== 'captured' || payment.captured !== true) {
      throw new AppError(`Payment not captured. Status: ${payment.status}`, 400);
    }

    const paymentRecord = await prisma.payment.findUnique({ where: { id: paymentRecordId } });
    if (!paymentRecord) throw new AppError('Payment record not found.', 404);
    const paymentMetadata = JSON.parse(paymentRecord.metadata || '{}');
    if (paymentRecord.type !== 'subscription'
      || paymentMetadata.razorpayOrderId !== razorpay_order_id
      || payment.order_id !== razorpay_order_id
      || payment.currency !== 'INR'
      || Number(payment.amount) !== Math.round(Number(paymentRecord.amount) * 100)) {
      throw new AppError('Captured payment does not match the pending subscription order.', 409);
    }

    // Activate subscription
    const result = await activateSubscription(paymentRecordId, razorpay_order_id, razorpay_payment_id);

    res.json({
      success: true,
      message: 'Payment verified and subscription activated',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ─── POST /razorpay/webhook ──────────────────────────────────────
// Razorpay webhook handler (raw body required for signature verification)
exports.handleWebhook = async (req, res, next) => {
  try {
    const webhookSignature = req.headers['x-razorpay-signature'];
    if (!webhookSignature) {
      return res.status(400).json({ error: 'Missing signature header' });
    }

    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
    if (!webhookSecret) {
      console.error('Razorpay webhook secret not configured');
      return res.status(500).json({ error: 'Webhook secret not configured' });
    }

    // Determine raw body buffer (raw body required for byte-accurate HMAC verification)
    let rawPayload;
    if (Buffer.isBuffer(req.body)) {
      rawPayload = req.body;
    } else if (Buffer.isBuffer(req.rawBody)) {
      rawPayload = req.rawBody;
    } else if (typeof req.rawBody === 'string') {
      rawPayload = Buffer.from(req.rawBody, 'utf8');
    } else if (typeof req.body === 'string') {
      rawPayload = Buffer.from(req.body, 'utf8');
    } else {
      rawPayload = Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawPayload)
      .digest('hex');

    const signatureValid =
      typeof webhookSignature === 'string' &&
      expectedSignature.length === webhookSignature.length &&
      crypto.timingSafeEqual(Buffer.from(expectedSignature, 'utf8'), Buffer.from(webhookSignature, 'utf8'));

    if (!signatureValid) {
      console.error('Razorpay webhook signature mismatch');
      return res.status(400).json({ error: 'Invalid signature' });
    }

    let parsedBody;
    try {
      parsedBody = Buffer.isBuffer(req.body)
        ? JSON.parse(req.body.toString('utf8'))
        : (typeof req.body === 'object' && req.body !== null)
          ? req.body
          : JSON.parse(rawPayload.toString('utf8'));
    } catch (parseErr) {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }

    const event = parsedBody.event;
    const payload = parsedBody.payload;

    if (event === 'payment.captured') {
      const paymentEntity = payload?.payment?.entity;
      if (paymentEntity) {
        if (paymentEntity.notes?.type === 'auto_recharge') {
          await handleAutoRechargeWebhook(paymentEntity, event);
        } else {
          const orderId = paymentEntity.order_id;
          const paymentId = paymentEntity.id;

          // Find the pending payment record for this exact Razorpay order.
          const paymentRecord = await findPendingSubscriptionPayment(orderId);

          if (paymentRecord) {
            await activateSubscription(paymentRecord.id, orderId, paymentId, paymentEntity);
            console.log(`Webhook: Subscription activated for order ${orderId}`);
          }
        }
      }
    }

    if (event === 'payment.failed') {
      const paymentEntity = payload?.payment?.entity;
      if (paymentEntity) {
        if (paymentEntity.notes?.type === 'auto_recharge') {
          await handleAutoRechargeWebhook(paymentEntity, event);
          return res.status(200).json({ status: 'ok' });
        }
        const orderId = paymentEntity.order_id;
        const paymentRecord = await findPendingSubscriptionPayment(orderId);

        if (paymentRecord) {
          const existingMetadata = typeof paymentRecord.metadata === 'string'
            ? JSON.parse(paymentRecord.metadata || '{}')
            : paymentRecord.metadata || {};
          await prisma.payment.update({
            where: { id: paymentRecord.id },
            data: {
              status: 'failed',
              metadata: JSON.stringify({
                ...existingMetadata,
                failureReason: paymentEntity.error_description || 'Payment failed',
              }),
            },
          });
          console.log(`Webhook: Payment failed for order ${orderId}`);
        }
      }
    }

    if (event === 'subscription.activated' || event === 'subscription.charged') {
      const subscriptionEntity = payload?.subscription?.entity;
      if (subscriptionEntity?.notes?.type === 'auto_recharge') {
        const driverId = String(subscriptionEntity.notes.driverId);
        const rechargeAmount = parseFloat(subscriptionEntity.notes.rechargeAmount);

        if (driverId && rechargeAmount) {
          const txRef = String(subscriptionEntity.id || generateTransactionId());
          await goBackendClient.creditDriverWallet({
            driverId: Number(driverId),
            amount: rechargeAmount,
            type: 'topup',
            reason: `Auto-debit recharge: ₹${rechargeAmount} (webhook confirmed)`,
            paymentId: 'auto_recharge',
            referenceId: txRef,
          });
          await prisma.autoRechargeSetting.update({
            where: { driverId }, data: { lastRechargedAt: new Date() },
          }).catch(() => {});
          console.log(`Webhook: Auto-recharge completed for driver ${driverId}, ₹${rechargeAmount}`);
        }
      }
    }

    res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ status: 'error' });
  }
};

// ─── GET /razorpay/orders ────────────────────────────────────────
// List all Razorpay payment orders (admin view)
exports.getOrders = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { status, driverId } = req.query;

    const where = ["type = 'subscription'"];
    const params = [];
    if (status) { params.push(status); where.push(`p.status = $${params.length}`); }
    if (driverId) { params.push(String(driverId)); where.push(`p.driver_id = $${params.length}`); }

    const base = `
      FROM payments p
      LEFT JOIN drivers d ON d.id::text = p.driver_id
      WHERE ${where.join(' AND ')}
    `;

    const [data, countRes] = await Promise.all([
      query(`SELECT p.id, p.transaction_id AS "transactionId", p.ride_id AS "rideId", p.customer_id AS "customerId", p.driver_id AS "driverId", p.type, p.amount, p.fee, p.net_amount AS "netAmount", p.method, p.status, p.description, p.metadata, p.created_at AS "createdAt", p.updated_at AS "updatedAt",
        d.full_name AS "driverName", d.phone ${base} ORDER BY p.created_at DESC LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${base}`, params),
    ]);

    const orders = data.rows.map((r) => ({ ...r, driver: { id: r.driverId, name: r.driverName, phone: r.phone, city: null } }));
    orders.forEach((o) => { delete o.driverName; });

    res.json({ success: true, data: orders, pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

// ─── GET /razorpay/orders/:id ────────────────────────────────────
exports.getOrderById = async (req, res, next) => {
  try {
    const order = await q1(`
      SELECT p.id, p.transaction_id AS "transactionId", p.ride_id AS "rideId", p.customer_id AS "customerId", p.driver_id AS "driverId", p.type, p.amount, p.fee, p.net_amount AS "netAmount", p.method, p.status, p.description, p.metadata, p.created_at AS "createdAt", p.updated_at AS "updatedAt",
        d.full_name AS "driverName", d.phone
      FROM payments p
      LEFT JOIN drivers d ON d.id::text = p.driver_id
      WHERE p.id = $1
    `, [req.params.id]);
    if (order) {
      order.driver = { id: order.driverId, name: order.driverName, phone: order.phone };
      delete order.driverName;
    }

    if (!order) throw new AppError('Order not found.', 404);

    // If Razorpay is configured, fetch live status
    let razorpayStatus = null;
    if (order.metadata) {
      try {
        const meta = JSON.parse(order.metadata);
        if (meta.razorpayOrderId) {
          const razorpay = getRazorpay();
          if (razorpay) {
            const rzOrder = await razorpay.orders.fetch(meta.razorpayOrderId);
            razorpayStatus = { status: rzOrder.status, amount_paid: rzOrder.amount_paid };
          }
        }
      } catch {}
    }

    res.json({ success: true, data: { ...order, razorpayStatus } });
  } catch (error) {
    next(error);
  }
};

// ─── Shared: activate subscription after payment confirmation ─────
async function activateSubscription(paymentRecordId, razorpayOrderId, razorpayPaymentId, paymentDetails = null) {
  const paymentRecord = await prisma.payment.findUnique({ where: { id: paymentRecordId } });
  if (!paymentRecord) throw new AppError('Payment record not found.', 404);
  if (paymentRecord.type !== 'subscription') throw new AppError('Payment record is not a subscription order.', 409);

  const meta = JSON.parse(paymentRecord.metadata || '{}');
  if (meta.razorpayOrderId !== razorpayOrderId) {
    throw new AppError('Razorpay order does not match this subscription record.', 409);
  }
  if (paymentDetails && (
    paymentDetails.id !== razorpayPaymentId
    || paymentDetails.order_id !== razorpayOrderId
    || paymentDetails.status !== 'captured'
    || paymentDetails.captured !== true
    || paymentDetails.currency !== 'INR'
    || Number(paymentDetails.amount) !== Math.round(Number(paymentRecord.amount) * 100)
  )) {
    throw new AppError('Captured payment details do not match the subscription order.', 409);
  }

  if (paymentRecord.status === 'completed'
    && meta.razorpayPaymentId === razorpayPaymentId) {
    return { alreadyActivated: true };
  }
  if (paymentRecord.status !== 'pending') throw new AppError('Subscription payment is not pending.', 409);

  const { driverId, vehicleType, planType, price } = meta;

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    // 1. Mark payment as completed
    await tx.payment.update({
      where: { id: paymentRecordId },
      data: {
        status: 'completed',
        metadata: JSON.stringify({
          ...meta,
          razorpayOrderId,
          razorpayPaymentId,
          verifiedAt: now.toISOString(),
        }),
      },
    });

    // 2. Expire any existing active subscription for this driver
    const existingActive = await tx.driverSubscription.findFirst({
      where: { driverId, status: 'active' },
    });

    let startDate = now;
    let expiryDate = getSubscriptionExpiryDate(planType, now);

    if (existingActive) {
      startDate = existingActive.expiryDate > now ? existingActive.expiryDate : now;
      expiryDate = getSubscriptionExpiryDate(planType, startDate);
      await tx.driverSubscription.update({
        where: { id: existingActive.id },
        data: { status: 'expired' },
      });
    }

    // 3. Create new subscription
    const subscription = await tx.driverSubscription.create({
      data: {
        driverId,
        vehicleType,
        planType,
        price,
        startDate,
        expiryDate,
        status: 'active',
        paymentMethod: 'razorpay',
        autoRenew: false,
      },
    });

    // 4. Credit driver wallet via Go Core Backend
    await goBackendClient.creditDriverWallet({
      driverId: Number(driverId),
      amount: price,
      type: 'earning',
      reason: `Subscription payment: ${vehicleType} ${planType}`,
      paymentId: 'razorpay',
      referenceId: razorpayPaymentId || razorpayOrderId,
    });

    return { subscription, paymentRecordId, razorpayOrderId, razorpayPaymentId };
  });

  // Broadcast to admin socket
  broadcastToAdmins('subscription:activated', {
    driverId,
    vehicleType,
    planType,
    price,
    subscriptionId: result.subscription.id,
  });

  return result;
}
