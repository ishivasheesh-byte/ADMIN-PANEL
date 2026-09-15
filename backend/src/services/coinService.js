/**
 * Torkk Coin Service (Phase 1/2 Modular Abstraction)
 *
 * Feature flag PARCEL_COINS_ENABLED is intentionally FALSE in Phase 1/2.
 * Zero independent coin database tables are created; all calls safely return zero discounts.
 */

const PARCEL_COINS_ENABLED = process.env.PARCEL_COINS_ENABLED === 'true'; // Defaults to false

async function getCoinBalance(userId) {
  if (!PARCEL_COINS_ENABLED) {
    return 0;
  }
  // Future Phase: Query coin ledger when enabled
  return 0;
}

async function calculateCoinDiscount(coinsRequested, totalFare) {
  if (!PARCEL_COINS_ENABLED || !coinsRequested || coinsRequested <= 0) {
    return {
      coinsRedeemed: 0,
      coinsDiscount: 0.00,
    };
  }

  // Conversion rate: 10 coins = ₹1.00 (Max 20% of fare)
  const maxDiscountAllowed = Math.round(Number(totalFare) * 0.20 * 100) / 100;
  const rawDiscount = Math.round((coinsRequested / 10) * 100) / 100;
  const finalDiscount = Math.min(rawDiscount, maxDiscountAllowed);
  const actualCoins = Math.round(finalDiscount * 10);

  return {
    coinsRedeemed: actualCoins,
    coinsDiscount: finalDiscount,
  };
}

async function redeemCoins(userId, parcelId, coinsCount) {
  if (!PARCEL_COINS_ENABLED) {
    return {
      success: true,
      redeemed: 0,
      message: 'Coins disabled by platform policy',
    };
  }
  return { success: true, redeemed: 0 };
}

module.exports = {
  PARCEL_COINS_ENABLED,
  getCoinBalance,
  calculateCoinDiscount,
  redeemCoins,
};
