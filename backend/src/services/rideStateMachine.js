const { AppError } = require('../middleware/errorHandler');

const VALID_TRANSITIONS = {
  requested:       ['searching', 'driver_assigned', 'accepted', 'cancelled', 'expired'],
  searching:       ['driver_assigned', 'accepted', 'cancelled', 'expired'],
  driver_assigned: ['driver_assigned', 'driver_arriving', 'accepted', 'in_progress', 'cancelled', 'expired'],
  driver_arriving: ['driver_assigned', 'accepted', 'arrived_pickup', 'cancelled'],
  arrived_pickup:  ['waiting_for_otp', 'in_progress', 'cancelled'],
  waiting_for_otp: ['in_progress', 'cancelled'],
  accepted:        ['driver_assigned', 'accepted', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp', 'in_progress', 'cancelled'],
  in_progress:     ['completed', 'cancelled'],
  completed:       [],
  cancelled:       [],
  expired:         [],
};

const CANCELLED_BY_OPTIONS = ['customer', 'driver', 'admin', 'system'];

function canTransition(from, to) {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

function validateTransition(currentStatus, newStatus, data = {}) {
  if (!canTransition(currentStatus, newStatus)) {
    throw new AppError(
      `Invalid ride transition: ${currentStatus} → ${newStatus}. Allowed: [${VALID_TRANSITIONS[currentStatus]?.join(', ') || 'none'}]`,
      400
    );
  }

  if (newStatus === 'cancelled') {
    if (!data.cancelledBy || !CANCELLED_BY_OPTIONS.includes(data.cancelledBy)) {
      throw new AppError(`cancelledBy is required and must be one of: ${CANCELLED_BY_OPTIONS.join(', ')}`, 400);
    }
  }

  return true;
}

module.exports = { VALID_TRANSITIONS, canTransition, validateTransition, CANCELLED_BY_OPTIONS };
