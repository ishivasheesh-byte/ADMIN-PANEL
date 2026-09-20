const prisma = require('../config/database');
const { query, q1, tx } = require('../config/pg');
const { getRazorpay } = require('../config/razorpay');

let intervalId = null;
const CHECK_INTERVAL_MS = 60 * 1000;

async function processAutoRecharge() {
  try {
    const razorpay = getRazorpay();
    if (!razorpay) return;

    const enabledSettings = await query(`
      SELECT s.*, d.full_name AS "driverName"
      FROM auto_recharge_settings s
      LEFT JOIN drivers d ON d.id::text = s.driver_id
      WHERE s.is_enabled = TRUE AND s.mandate_status = 'active'
    `);

    for (const setting of enabledSettings.rows) {
      try {
        const wallet = await q1(`SELECT * FROM driver_wallets WHERE driver_id = $1`, [setting.driverId]);

        if (!wallet) continue;
        if (parseFloat(wallet.balance) >= parseFloat(setting.threshold)) continue;

        if (!setting.razorpayCustomerId || !setting.razorpayPaymentMethodId) {
          console.error(`Auto-recharge: Driver ${setting.driverId} missing Razorpay mandate credentials`);
          continue;
        }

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

        const receipt = `ar_${String(setting.driverId).slice(0, 8)}_${Date.now()}`;
        const order = await razorpay.orders.create({
          amount: parseFloat(setting.rechargeAmount) * 100,
          currency: 'INR',
          receipt,
          payment_capture: 1,
          notes: { driverId: setting.driverId, type: 'auto_recharge', rechargeAmount: setting.rechargeAmount },
        });

        let payment;
        try {
          payment = await razorpay.payments.fetch(order.id);
        } catch {}

        if (!payment || payment.status !== 'captured') {
          console.error(`Auto-recharge: Order created but payment not captured for driver ${setting.driverId}`);
          continue;
        }

        const newBalance = parseFloat(wallet.balance) + parseFloat(setting.rechargeAmount);

        await tx(async (c) => {
          await c.query(`UPDATE driver_wallets SET balance = $1 WHERE wallet_id = $2`, [newBalance, wallet.walletId]);
          await prisma.driverWalletTransaction.create({
            data: {
              walletId: String(wallet.walletId),
              driverId: String(setting.driverId),
              type: 'topup',
              amount: parseFloat(setting.rechargeAmount),
              balanceAfter: newBalance,
              method: 'auto_recharge',
              status: 'completed',
              description: `Auto-debit recharge: ₹${setting.rechargeAmount} (balance was ${wallet.balance})`,
              reference: order.id,
            },
          });
          await prisma.autoRechargeSetting.update({
            where: { id: setting.id },
            data: { lastRechargedAt: new Date() },
          });
        });

        console.log(
          `Auto-recharge: ${setting.driverName || setting.driverId} ` +
          `debited ₹${setting.rechargeAmount} via Razorpay (balance: ${wallet.balance} → ${newBalance})`
        );
      } catch (err) {
        console.error(`Auto-recharge failed for driver ${setting.driverId}:`, err.message);
      }
    }
  } catch (err) {
    console.error('Auto-recharge scheduler error:', err.message);
  }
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

module.exports = { startAutoRechargeScheduler, stopAutoRechargeScheduler };
