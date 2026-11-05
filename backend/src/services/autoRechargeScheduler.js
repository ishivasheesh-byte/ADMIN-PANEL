const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { getRazorpay } = require('../config/razorpay');
const goBackendClient = require('./goBackend/client');
const { generateTransactionId } = require('../utils/helpers');

let intervalId = null;
const CHECK_INTERVAL_MS = 60 * 1000;
const PENDING_RECHARGE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

async function processAutoRecharge() {
  try {
    const razorpay = getRazorpay();
    if (!razorpay) return;

    const enabledSettings = await query(`
      SELECT s.*, d.full_name AS "driverName", d.phone AS "driverPhone", d.email AS "driverEmail"
      FROM auto_recharge_settings s
      LEFT JOIN drivers d ON d.id::text = s.driver_id
      WHERE s.is_enabled = TRUE AND s.mandate_status = 'active'
    `);

    for (const setting of enabledSettings.rows) {
      try {
        const wallet = await q1(`SELECT * FROM driver_wallets WHERE driver_id = $1`, [setting.driverId]);
        if (!setting.razorpayCustomerId || !setting.razorpayPaymentMethodId) {
          console.error(`Auto-recharge: Driver ${setting.driverId} missing Razorpay mandate credentials`);
          continue;
        }

        // Recover a previously initiated debit before considering a new one.
        const pendingRecord = await prisma.payment.findFirst({
          where: {
            driverId: String(setting.driverId),
            type: 'wallet_topup',
            status: 'pending',
            metadata: { contains: '"autoRecharge":true' },
          },
          orderBy: { createdAt: 'asc' },
        });
        if (pendingRecord) {
          await resolvePendingRecharge(setting, pendingRecord, razorpay, wallet);
          continue;
        }

        if (!wallet || parseFloat(wallet.balance) >= parseFloat(setting.threshold)) continue;

        // Atomically claim this recharge attempt to prevent concurrent double-billing across instances
        const claim = await query(`
          UPDATE auto_recharge_settings
          SET last_recharged_at = NOW()
          WHERE id = $1
            AND is_enabled = TRUE
            AND (last_recharged_at IS NULL OR last_recharged_at < NOW() - INTERVAL '1 hour')
          RETURNING id
        `, [setting.id]);

        if (!claim.rows || claim.rows.length === 0) {
          continue;
        }

        const amount = Number(setting.rechargeAmount);
        const amountInPaise = Math.round(amount * 100);
        if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
          throw new Error('Configured recharge amount is invalid.');
        }
        if (!setting.driverEmail || !setting.driverPhone) {
          console.error(`Auto-recharge: Driver ${setting.driverId} is missing contact details required by Razorpay`);
          continue;
        }

        const receipt = `ar_${String(setting.driverId).slice(0, 8)}_${Date.now()}`;
        const order = await razorpay.orders.create({
          amount: amountInPaise,
          currency: 'INR',
          receipt,
          payment_capture: true,
          notes: { driverId: String(setting.driverId), type: 'auto_recharge', rechargeAmount: String(amount) },
        });

        const paymentRecord = await prisma.payment.create({
          data: {
            transactionId: generateTransactionId(),
            driverId: String(setting.driverId),
            type: 'wallet_topup',
            amount,
            fee: 0,
            netAmount: amount,
            method: 'razorpay',
            status: 'pending',
            description: `Auto-recharge for driver ${setting.driverName || setting.driverId}`,
            metadata: JSON.stringify({ autoRecharge: true, razorpayOrderId: order.id, rechargeAmount: amount }),
          },
        });

        // Razorpay recurring payments require a new order and the token_id
        // returned after the customer's eMandate authorization.
        const recurringPayment = await razorpay.payments.createRecurringPayment({
          email: setting.driverEmail,
          contact: setting.driverPhone,
          amount: amountInPaise,
          currency: 'INR',
          order_id: order.id,
          customer_id: setting.razorpayCustomerId,
          token: setting.razorpayPaymentMethodId,
          recurring: true,
          description: `Driver wallet auto-recharge ${setting.driverId}`,
          notes: {
            type: 'auto_recharge',
            driverId: String(setting.driverId),
            paymentRecordId: paymentRecord.id,
          },
        });
        const paymentId = recurringPayment.razorpay_payment_id || recurringPayment.id;
        if (!paymentId) throw new Error('Razorpay did not return a recurring payment ID.');

        const metadata = { autoRecharge: true, razorpayOrderId: order.id, razorpayPaymentId: paymentId, rechargeAmount: amount };
        await prisma.payment.update({ where: { id: paymentRecord.id }, data: { metadata: JSON.stringify(metadata) } });
        await resolvePendingRecharge(setting, { ...paymentRecord, metadata: JSON.stringify(metadata) }, razorpay, wallet);
      } catch (err) {
        console.error(`Auto-recharge failed for driver ${setting.driverId}:`, err.message);
      }
    }
  } catch (err) {
    console.error('Auto-recharge scheduler error:', err.message);
  }
}

async function resolvePendingRecharge(setting, paymentRecord, razorpay, wallet) {
  let metadata = paymentRecord.metadata || {};
  if (typeof metadata === 'string') {
    try { metadata = JSON.parse(metadata); } catch { metadata = {}; }
  }
  let payment = null;
  let paymentId = metadata.razorpayPaymentId;

  if (paymentId) {
    payment = await razorpay.payments.fetch(paymentId);
  } else if (metadata.razorpayOrderId) {
    const orderPayments = await razorpay.orders.fetchPayments(metadata.razorpayOrderId);
    payment = orderPayments.items?.find((item) => item.order_id === metadata.razorpayOrderId) || null;
    paymentId = payment?.id;
    if (paymentId) {
      metadata.razorpayPaymentId = paymentId;
      await prisma.payment.update({ where: { id: paymentRecord.id }, data: { metadata: JSON.stringify(metadata) } });
    }
  }

  if (!payment) {
    const createdAt = paymentRecord.createdAt ? new Date(paymentRecord.createdAt).getTime() : NaN;
    if (Number.isFinite(createdAt) && Date.now() - createdAt >= PENDING_RECHARGE_MAX_AGE_MS) {
      await prisma.payment.update({
        where: { id: paymentRecord.id },
        data: {
          status: 'failed',
          metadata: JSON.stringify({ ...metadata, failureReason: 'No Razorpay payment was found for this order after 24 hours.' }),
        },
      });
      console.error(`Auto-recharge: Marked stale payment ${paymentRecord.id} failed; no Razorpay payment was found.`);
    }
    return;
  }
  if (payment.status === 'failed' || payment.status === 'refunded') {
    await prisma.payment.update({
      where: { id: paymentRecord.id },
      data: { status: 'failed', metadata: JSON.stringify({ ...metadata, failureReason: payment.error_description || payment.status }) },
    });
    return;
  }
  if (payment.status !== 'captured' || payment.captured !== true) return;

  const expectedAmount = Math.round(Number(setting.rechargeAmount) * 100);
  if (payment.order_id !== metadata.razorpayOrderId
    || payment.currency !== 'INR'
    || Number(payment.amount) !== expectedAmount) {
    throw new Error(`Captured auto-recharge payment ${payment.id} does not match its order.`);
  }

  await goBackendClient.creditDriverWallet({
    driverId: Number(setting.driverId),
    amount: Number(payment.amount) / 100,
    type: 'topup',
    reason: `Auto-debit recharge: ₹${Number(payment.amount) / 100} (balance was ${wallet?.balance ?? 'below threshold'})`,
    paymentId: payment.id,
    referenceId: payment.id,
  });

  await prisma.payment.update({
    where: { id: paymentRecord.id },
    data: { status: 'completed', metadata: JSON.stringify({ ...metadata, completedAt: new Date().toISOString() }) },
  });
  await prisma.autoRechargeSetting.update({ where: { id: setting.id }, data: { lastRechargedAt: new Date() } });
  console.log(`Auto-recharge: ${setting.driverName || setting.driverId} credited ₹${Number(payment.amount) / 100}`);
}

async function handleAutoRechargeWebhook(payment, event) {
  const orderId = payment?.order_id;
  if (!orderId) throw new Error('Auto-recharge webhook is missing its order ID.');
  const row = await q1(`SELECT id FROM payments
    WHERE type = 'wallet_topup' AND status = 'pending'
      AND metadata::jsonb ->> 'autoRecharge' = 'true'
      AND metadata::jsonb ->> 'razorpayOrderId' = $1
    LIMIT 1`, [orderId]);
  const record = row ? await prisma.payment.findUnique({ where: { id: row.id } }) : null;
  if (!record) return false;
  if (event === 'payment.failed') {
    await prisma.payment.update({ where: { id: record.id }, data: { status: 'failed' } });
    return true;
  }
  if (event !== 'payment.captured') return false;

  const metadata = typeof record.metadata === 'string' ? JSON.parse(record.metadata) : record.metadata || {};
  if (metadata.razorpayOrderId !== orderId) throw new Error('Auto-recharge webhook order does not match its payment record.');
  metadata.razorpayPaymentId = payment.id;
  await prisma.payment.update({ where: { id: record.id }, data: { metadata: JSON.stringify(metadata) } });
  const setting = await prisma.autoRechargeSetting.findUnique({ where: { driverId: String(record.driverId) } });
  if (!setting) throw new Error('Auto-recharge settings were not found for the captured payment.');
  await resolvePendingRecharge(setting, { ...record, metadata: JSON.stringify(metadata) }, getRazorpay(), null);
  return true;
}

function startAutoRechargeScheduler() {
  if (intervalId) return;
  console.log('Auto-recharge scheduler started (every 60s)');
  processAutoRecharge();
  intervalId = setInterval(processAutoRecharge, CHECK_INTERVAL_MS);
}

function stopAutoRechargeScheduler() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    console.log('Auto-recharge scheduler stopped');
  }
}

module.exports = { startAutoRechargeScheduler, stopAutoRechargeScheduler, handleAutoRechargeWebhook };
