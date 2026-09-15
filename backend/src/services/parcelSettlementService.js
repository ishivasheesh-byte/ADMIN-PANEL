const { tx, query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { roundPaisa } = require('./parcelPricingService');
const { broadcastToAdmins } = require('../config/socket');

const SETTLEABLE_STATUSES = ['DELIVERED', 'COMPLETED', 'RETURNED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED'];

/**
 * Idempotent, application-level transactional financial settlement for parcels.
 * Strictly avoids PostgreSQL triggers for financial side effects.
 *
 * @param {number|string} parcelId - Target parcel ID
 * @param {Object} [options]
 * @param {boolean} [options.isRetry=false]
 * @returns {Promise<Object>} Settlement result
 */
async function settleParcel(parcelId, options = {}) {
  const { isRetry = false } = options;

  return tx(async (client) => {
    // 1. Pessimistic lock on parcel row to prevent double-settlement races
    const parcel = await client.q1(`SELECT * FROM parcels WHERE id = $1 FOR UPDATE`, [parcelId]);
    if (!parcel) {
      throw new AppError(`Parcel #${parcelId} not found`, 404);
    }

    // 2. Idempotency check: If already settled, exit cleanly without duplicate transactions
    if (parcel.settlementStatus === 'settled') {
      return {
        success: true,
        alreadySettled: true,
        settledAt: parcel.settledAt,
        parcel,
        message: 'Parcel is already settled.',
      };
    }

    // 3. Status eligibility guard
    if (!SETTLEABLE_STATUSES.includes(parcel.status)) {
      throw new AppError(
        `Cannot settle parcel #${parcelId} in status "${parcel.status}". Settlement requires completion, delivery, or terminal cancellation.`,
        400
      );
    }

    try {
      const isReturned = parcel.status === 'RETURNED';
      const isCancelled = parcel.status.includes('CANCELLED');

      // Calculate final financial components
      let finalCustomerPayable = Number(parcel.totalFare);
      let finalDriverEarnings = Number(parcel.driverEarnings);
      let finalPlatformRevenue = Number(parcel.platformRevenue);

      if (isReturned) {
        // Add return fee to total payable and driver compensation
        const returnFee = Number(parcel.returnFee || 0);
        finalCustomerPayable = roundPaisa(finalCustomerPayable + returnFee);
        finalDriverEarnings = roundPaisa(finalDriverEarnings + (returnFee * 0.7)); // Driver gets 70% of return fee
        finalPlatformRevenue = roundPaisa(finalCustomerPayable - finalDriverEarnings);
      } else if (isCancelled) {
        // For cancellations, customer owes cancellation fee, driver gets cancellation compensation if dispatched
        const cancelFee = Number(parcel.cancellationFee || 0);
        finalCustomerPayable = cancelFee;
        finalDriverEarnings = parcel.driverId ? roundPaisa(cancelFee * 0.7) : 0.00;
        finalPlatformRevenue = roundPaisa(finalCustomerPayable - finalDriverEarnings);
      }

      const transactionId = `parcel_pay_${parcel.id}`;
      const earningReference = `parcel_earn_${parcel.id}`;

      // 4. Record customer payment ledger in payments table (Idempotent via ON CONFLICT)
      if (finalCustomerPayable > 0) {
        const paymentId = `pmt_parcel_${parcel.id}`;
        await client.query(`
          INSERT INTO payments (
            id,
            transaction_id,
            ride_id,
            customer_id,
            driver_id,
            type,
            amount,
            fee,
            net_amount,
            method,
            status,
            description,
            created_at,
            updated_at
          ) VALUES (
            $1, $2, NULL, $3, $4, 'parcel_delivery',
            $5, $6, $7, $8, 'completed', $9, NOW(), NOW()
          )
          ON CONFLICT (transaction_id) DO UPDATE SET
            amount = EXCLUDED.amount,
            fee = EXCLUDED.fee,
            net_amount = EXCLUDED.net_amount,
            status = 'completed',
            updated_at = NOW()
        `, [
          paymentId,
          transactionId,
          parcel.senderId ? String(parcel.senderId) : null,
          parcel.driverId ? String(parcel.driverId) : null,
          finalCustomerPayable,
          finalPlatformRevenue,
          finalDriverEarnings,
          parcel.paymentMethod || 'cash',
          `Payment for parcel ${parcel.trackingNumber}`,
        ]);
      }

      // 5. Credit Driver Wallet (Idempotent via unique reference check)
      if (parcel.driverId && finalDriverEarnings > 0) {
        // Lock driver wallet row
        const wallet = await client.q1(`
          SELECT * FROM driver_wallets 
          WHERE driver_id = $1 
          FOR UPDATE
        `, [parcel.driverId]);

        if (wallet) {
          // Check if wallet transaction was already created for this parcel
          const existingDwt = await client.q1(`
            SELECT id FROM driver_wallet_transactions 
            WHERE reference = $1
          `, [earningReference]);

          if (!existingDwt) {
            const currentBalance = Number(wallet.balance || 0);
            const currentTotalEarnings = Number(wallet.totalEarnings || 0);
            const newBalance = roundPaisa(currentBalance + finalDriverEarnings);
            const newTotalEarnings = roundPaisa(currentTotalEarnings + finalDriverEarnings);

            // Update driver_wallets
            await client.query(`
              UPDATE driver_wallets
              SET 
                balance = $1,
                total_earnings = $2,
                last_settled_at = NOW()
              WHERE wallet_id = $3
            `, [newBalance, newTotalEarnings, wallet.walletId]);

            // Insert into driver_wallet_transactions
            const dwtId = `dwt_parcel_${parcel.id}_${Date.now()}`;
            await client.query(`
              INSERT INTO driver_wallet_transactions (
                id,
                wallet_id,
                driver_id,
                type,
                amount,
                balance_after,
                method,
                status,
                reference,
                description,
                created_at
              ) VALUES ($1, $2, $3, 'earning', $4, $5, $6, 'completed', $7, $8, NOW())
            `, [
              dwtId,
              String(wallet.walletId),
              String(parcel.driverId),
              finalDriverEarnings,
              newBalance,
              parcel.paymentMethod || 'wallet',
              earningReference,
              `Earnings for delivering parcel ${parcel.trackingNumber}`,
            ]);
          }
        }
      }

      // 6. Mark parcel successfully settled
      const updatedParcel = await client.q1(`
        UPDATE parcels
        SET 
          payment_status = 'paid',
          settlement_status = 'settled',
          settled_at = NOW(),
          settlement_error = NULL,
          driver_earnings = $1,
          platform_revenue = $2,
          updated_at = NOW()
        WHERE id = $3
        RETURNING *
      `, [finalDriverEarnings, finalPlatformRevenue, parcelId]);

      broadcastToAdmins('parcel:settled', {
        parcelId: parcel.id,
        trackingNumber: parcel.trackingNumber,
        settledAt: updatedParcel.settledAt,
        totalFare: finalCustomerPayable,
        driverEarnings: finalDriverEarnings,
        platformRevenue: finalPlatformRevenue,
      });

      return {
        success: true,
        settlementStatus: 'settled',
        settledAt: updatedParcel.settledAt,
        totalCustomerPayable: finalCustomerPayable,
        driverEarnings: finalDriverEarnings,
        platformRevenue: finalPlatformRevenue,
        parcel: updatedParcel,
      };

    } catch (settleErr) {
      console.error('SETTLEMENT ORIGINAL ERROR:', settleErr.message);
      throw settleErr;
    }
  }).catch(async (err) => {
    // Record settlement failure status on parcel after transaction rollback
    try {
      await query(`
        UPDATE parcels
        SET 
          settlement_status = 'failed',
          settlement_error = $1,
          updated_at = NOW()
        WHERE id = $2
      `, [err.message, parcelId]);
    } catch (recordErr) {
      console.error('Failed to record settlement error:', recordErr.message);
    }
    throw new AppError(`Parcel #${parcelId} settlement failed: ${err.message}`, 500);
  });
}

/**
 * Retry settlement for a previously failed parcel
 */
async function retrySettlement(parcelId) {
  return settleParcel(parcelId, { isRetry: true });
}

module.exports = {
  settleParcel,
  retrySettlement,
  SETTLEABLE_STATUSES,
};
