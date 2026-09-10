const { AppError } = require('../middleware/errorHandler');
const { calculateFare } = require('../services/fareCalculator');

const VALID_VEHICLE_TYPES = ['Bike', 'Auto', 'Cab', 'Cab XL', 'Cab XXL'];

exports.estimate = async (req, res, next) => {
  try {
    const { vehicleType, distanceKm, waitingMinutes, isNight, pickupCity, dropCity } = req.body;

    if (!vehicleType || !VALID_VEHICLE_TYPES.includes(vehicleType)) {
      throw new AppError(`vehicleType must be one of: ${VALID_VEHICLE_TYPES.join(', ')}`, 400);
    }

    if (distanceKm === undefined || distanceKm < 0) {
      throw new AppError('distanceKm is required and must be >= 0', 400);
    }

    const result = await calculateFare({
      vehicleType,
      distanceKm: Number(distanceKm),
      waitingMinutes: Number(waitingMinutes || 0),
      isNight: !!isNight,
      pickupCity: pickupCity || null,
      dropCity: dropCity || null,
    });

    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message && (error.message.includes('No active fare') || error.message.includes('No region settings'))) {
      return next(new AppError(error.message, 400));
    }
    next(error);
  }
};
