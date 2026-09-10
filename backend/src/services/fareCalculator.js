const prisma = require('../config/database');

const DEFAULT_REGION = 'Delhi NCR';

/**
 * Calculate full fare breakdown for a ride.
 * @param {Object} params
 * @param {string} params.vehicleType - 'Bike' | 'Auto' | 'Cab' | 'Cab XL' | 'Cab XXL'
 * @param {number} params.distanceKm - Ride distance in km
 * @param {number} params.waitingMinutes - Waiting time in minutes
 * @param {boolean} params.isNight - Whether night charge applies
 * @param {string} [params.pickupCity] - Origin city for toll lookup
 * @param {string} [params.dropCity] - Destination city for toll lookup
 * @param {string} [params.region] - Region (defaults to 'Delhi NCR')
 * @param {number} [params.platformFeePercent] - Override platform fee %
 * @returns {Promise<Object>} Fare breakdown
 */
async function calculateFare({ vehicleType, distanceKm, waitingMinutes, isNight, pickupCity, dropCity, region, platformFeePercent }) {
  const r = region || DEFAULT_REGION;

  const [vf, rs] = await Promise.all([
    prisma.vehicleFare.findUnique({
      where: { region_vehicleType: { region: r, vehicleType } },
    }),
    prisma.regionFareSettings.findUnique({ where: { region: r } }),
  ]);

  if (!vf || !vf.isActive) {
    throw new Error(`No active fare config for ${vehicleType} in ${r}`);
  }
  if (!rs) {
    throw new Error(`No region settings for ${r}`);
  }

  const dist = Math.max(0, distanceKm || 0);
  const wait = Math.max(0, waitingMinutes || 0);

  // Step 1: Base fare + per-km with special rule
  let baseFare, perKm;
  if (vf.specialRuleEnabled && dist <= (vf.specialDistance || 0)) {
    baseFare = vf.specialBaseFare;
    perKm = vf.specialPerKm;
  } else {
    baseFare = vf.baseFare;
    perKm = vf.perKm;
  }

  const rideFare = baseFare + (perKm * dist);

  // Step 2: Waiting charge
  const freeWait = rs.freeWaitingMinutes || 4;
  const waitingCharge = Math.max(0, wait - freeWait) * (rs.waitingCharge || 1);

  // Step 3: Night charge
  const nightCharge = isNight ? Math.round(rideFare * ((rs.nightPercentage || 10) / 100)) : 0;

  // Step 4: Platform fee (clamped between min and max)
  const feePercent = platformFeePercent || 20;
  const platFee = Math.round(Math.min(Math.max(rideFare * (feePercent / 100), rs.platformFeeMin || 21), rs.platformFeeMax || 23));

  // Step 5: Toll — route-based lookup
  let toll = 0;
  let tollRouteInfo = null;
  if (pickupCity && dropCity && pickupCity.toLowerCase() !== dropCity.toLowerCase()) {
    const matched = await prisma.tollRoute.findUnique({
      where: { region_fromCity_toCity: { region: r, fromCity: pickupCity, toCity: dropCity } },
    });
    if (matched && matched.isActive && matched.isTollApplicable) {
      toll = Number(matched.tollAmount);
      tollRouteInfo = { id: matched.id, tollAmount: matched.tollAmount, fromCity: matched.fromCity, toCity: matched.toCity };
    }
  }

  const total = rideFare + waitingCharge + nightCharge + platFee + toll;

  return {
    breakdown: {
      baseFare,
      perKm,
      rideFare,
      waitingCharge,
      nightCharge,
      platformFee: platFee,
      toll,
    },
    total: Math.round(total),
    tollRoute: tollRouteInfo,
    config: {
      specialRuleApplied: vf.specialRuleEnabled && dist <= (vf.specialDistance || 0),
      freeWaitingMinutes: freeWait,
      nightPercentage: rs.nightPercentage || 10,
      platformFeePercent: feePercent,
      platformFeeMin: rs.platformFeeMin || 21,
      platformFeeMax: rs.platformFeeMax || 23,
    },
  };
}

module.exports = { calculateFare };
