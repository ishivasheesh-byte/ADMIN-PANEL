const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const coinService = require('./coinService');

/**
 * Utility: Round to 2 decimal places safely without floating point drift
 */
function roundPaisa(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0.00;
  return Math.round(num * 100) / 100;
}

/**
 * Fetch pricing rule for given category, region, and vehicle type.
 * Falls back to default 'Delhi NCR' if specific region is not configured.
 */
async function getPricingRule(categoryId, vehicleType = 'Bike', region = 'Delhi NCR') {
  let rule = await q1(`
    SELECT * FROM parcel_pricing_rules
    WHERE category_id = $1 
      AND LOWER(vehicle_type) = LOWER($2)
      AND LOWER(region) = LOWER($3)
      AND is_active = TRUE
  `, [categoryId, vehicleType, region]);

  if (!rule && region.toLowerCase() !== 'delhi ncr') {
    rule = await q1(`
      SELECT * FROM parcel_pricing_rules
      WHERE category_id = $1 
        AND LOWER(vehicle_type) = LOWER($2)
        AND LOWER(region) = 'delhi ncr'
        AND is_active = TRUE
    `, [categoryId, vehicleType]);
  }

  if (!rule) {
    // Attempt to fetch any active rule for this category and vehicle type
    rule = await q1(`
      SELECT * FROM parcel_pricing_rules
      WHERE category_id = $1 
        AND LOWER(vehicle_type) = LOWER($2)
        AND is_active = TRUE
      LIMIT 1
    `, [categoryId, vehicleType]);
  }

  if (!rule) {
    throw new AppError(
      `No active parcel pricing rule found for category #${categoryId}, vehicle "${vehicleType}", region "${region}"`,
      404
    );
  }

  return rule;
}

/**
 * Calculate complete parcel fare breakdown and generate an immutable pricing snapshot.
 *
 * @param {Object} params
 * @param {number} params.categoryId
 * @param {string} params.vehicleType - 'Bike' | 'Auto' | 'Cab'
 * @param {string} [params.region='Delhi NCR']
 * @param {number} params.distanceKm - Estimated or actual delivery distance in km
 * @param {number} params.weightKg - Package weight in kg
 * @param {number} [params.waitingMinutes=0]
 * @param {number} [params.coinsRequested=0]
 * @param {number} [params.couponDiscount=0]
 * @param {boolean} [params.requiresSpecialHandling=false]
 * @returns {Promise<Object>} Calculated fare breakdown and pricing snapshot
 */
async function calculateParcelFare(params) {
  const {
    categoryId,
    vehicleType = 'Bike',
    region = 'Delhi NCR',
    distanceKm = 0,
    weightKg = 1.0,
    waitingMinutes = 0,
    coinsRequested = 0,
    couponDiscount = 0,
    requiresSpecialHandling = false,
  } = params;

  const rule = await getPricingRule(categoryId, vehicleType, region);

  const numDistance = Math.max(0, Number(distanceKm));
  const numWeight = Math.max(0.1, Number(weightKg));
  const numWaiting = Math.max(0, Number(waitingMinutes));

  // 1. Base fare
  const baseFare = roundPaisa(rule.baseFare);

  // 2. Distance fare (charge applied only beyond base_distance_km)
  const baseDist = Number(rule.baseDistanceKm);
  const extraDistance = Math.max(0, numDistance - baseDist);
  const distanceFare = roundPaisa(extraDistance * Number(rule.perKmRate));

  // 3. Weight fare (charge applied only beyond base_weight_kg)
  const baseWeight = Number(rule.baseWeightKg);
  const extraWeight = Math.max(0, numWeight - baseWeight);
  const weightFare = roundPaisa(extraWeight * Number(rule.perKgRate));

  // 4. Special handling fee
  const specialHandlingFee = requiresSpecialHandling ? roundPaisa(rule.specialHandlingFee || 0) : 0.00;

  // 5. Platform fee
  const platformFee = roundPaisa(rule.platformFee);

  // 6. Subtotal before peak
  const subtotalBeforePeak = roundPaisa(baseFare + distanceFare + weightFare + specialHandlingFee);

  // 7. Peak charge
  const peakMultiplier = Math.max(1.00, Number(rule.peakMultiplier || 1.00));
  const peakCharge = peakMultiplier > 1.00
    ? roundPaisa(subtotalBeforePeak * (peakMultiplier - 1.00))
    : 0.00;

  // 8. Waiting charge
  const freeWaiting = Number(rule.freeWaitingMinutes || 0);
  const chargeableWaitingMin = Math.max(0, numWaiting - freeWaiting);
  const waitingFee = roundPaisa(chargeableWaitingMin * Number(rule.waitingChargePerMin || 0));

  // 9. Gross total
  const grossFare = roundPaisa(subtotalBeforePeak + peakCharge + platformFee + waitingFee);

  // 10. Coin and Coupon Discounts
  const { coinsRedeemed, coinsDiscount } = await coinService.calculateCoinDiscount(coinsRequested, grossFare);
  const validCouponDiscount = Math.min(roundPaisa(couponDiscount), grossFare - coinsDiscount);
  const totalDiscount = roundPaisa(coinsDiscount + validCouponDiscount);

  // 11. Net total fare
  const totalFare = Math.max(0.00, roundPaisa(grossFare - totalDiscount));

  // 12. Driver earnings & platform revenue
  // Driver receives fare components minus platform fee and platform commission share
  const driverEarnings = Math.max(0.00, roundPaisa(totalFare - platformFee));
  const platformRevenue = roundPaisa(totalFare - driverEarnings);

  // 13. Cancellation & Return Fees
  const cancellationFee = roundPaisa(rule.cancellationFee);
  const returnFeePercent = Number(rule.returnFeePercent || 50.00);
  const returnFee = roundPaisa(totalFare * (returnFeePercent / 100.0));

  // 14. Freeze applicable pricing configuration snapshot
  const pricingSnapshot = {
    appliedAt: new Date().toISOString(),
    ruleId: rule.id,
    region: rule.region,
    vehicleType: rule.vehicleType,
    rates: {
      baseFare: rule.baseFare,
      baseDistanceKm: rule.baseDistanceKm,
      perKmRate: rule.perKmRate,
      baseWeightKg: rule.baseWeightKg,
      perKgRate: rule.perKgRate,
      platformFee: rule.platformFee,
      waitingChargePerMin: rule.waitingChargePerMin,
      freeWaitingMinutes: rule.freeWaitingMinutes,
      peakMultiplier: rule.peakMultiplier,
      returnFeePercent: rule.returnFeePercent,
      cancellationFee: rule.cancellationFee,
      specialHandlingFee: rule.specialHandlingFee,
    },
    inputs: {
      distanceKm: numDistance,
      weightKg: numWeight,
      waitingMinutes: numWaiting,
      requiresSpecialHandling,
    },
    breakdown: {
      baseFare,
      distanceFare,
      weightFare,
      specialHandlingFee,
      platformFee,
      peakCharge,
      waitingFee,
      grossFare,
      coinsRedeemed,
      coinsDiscount,
      couponDiscount: validCouponDiscount,
      totalDiscount,
      totalFare,
      driverEarnings,
      platformRevenue,
      cancellationFee,
      returnFee,
    },
  };

  return {
    baseFare,
    distanceFare,
    weightFare,
    platformFee,
    waitingFee,
    peakCharge,
    specialHandlingFee,
    coinsRedeemed,
    coinsDiscount,
    discountAmount: totalDiscount,
    totalFare,
    driverEarnings,
    platformRevenue,
    cancellationFee,
    returnFee,
    pricingRegion: rule.region,
    pricingSnapshot,
  };
}

module.exports = {
  roundPaisa,
  getPricingRule,
  calculateParcelFare,
};
