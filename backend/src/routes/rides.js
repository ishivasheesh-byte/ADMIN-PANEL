const router = require('express').Router();
const { query, param, body } = require('express-validator');
const rideController = require('../controllers/rideController');
const sosController = require('../controllers/sosController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('rides.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim(),
  query('status').optional().trim(),
  query('city').optional().trim(),
  query('driverId').optional().trim(),
  query('customerId').optional().trim(),
  query('paymentMethod').optional().trim(),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601(),
  query('minFare').optional().isFloat({ min: 0 }),
  query('maxFare').optional().isFloat({ min: 0 }),
  query('sortBy').optional().isIn(['createdAt', 'fareFinal', 'distance', 'duration', 'status']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  validate,
], rideController.getAll);

router.get('/search', authorizePermission('rides.read'), [
  query('q').trim().isLength({ min: 2 }),
  validate,
], rideController.search);

router.get('/stats', authorizePermission('rides.read'), rideController.getStats);
router.get('/live', authorizePermission('rides.read'), [
  query('city').optional().trim(),
  query('paymentMethod').optional().trim(),
  query('status').optional().trim(),
  query('vehicleType').optional().trim(),
  query('search').optional().trim(),
  validate,
], rideController.getLive);
router.get('/requests/stats', authorizePermission('rides.read'), rideController.getRequestsStats);
router.get('/requests', authorizePermission('rides.read'), [
  query('tab').optional().isIn(['active', 'scheduled', 'cancelled']),
  query('search').optional().trim(),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601(),
  query('city').optional().trim(),
  query('customerId').optional().trim(),
  query('driverId').optional().trim(),
  query('minFare').optional().isFloat({ min: 0 }),
  query('maxFare').optional().isFloat({ min: 0 }),
  query('rideNumber').optional().trim(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('sortBy').optional().isIn(['requestedAt', 'fareEstimate', 'fare', 'distance', 'createdAt', 'date']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  validate,
], rideController.getRequests);

router.get('/offline-drivers', authorizePermission('rides.read'), rideController.getOfflineDrivers);

router.get('/:id', authorizePermission('rides.read'), [param('id').notEmpty(), validate], rideController.getById);
router.get('/:id/live', authorizePermission('rides.read'), [param('id').notEmpty(), validate], rideController.getLiveById);
router.get('/:id/timeline', authorizePermission('rides.read'), [param('id').notEmpty(), validate], rideController.getTimeline);

router.post('/', authorizePermission('rides.create'), [
  body('customerId').notEmpty(),
  body('originAddress').trim().notEmpty(),
  body('destAddress').trim().notEmpty(),
  body('originCity').optional().trim().notEmpty(),
  body('destCity').optional().trim().notEmpty(),
  body('vehicleType').optional().isIn(['Bike', 'Auto', 'Cab', 'Cab XL', 'Cab XXL']),
  body('fareEstimate').optional().isFloat({ min: 0 }).withMessage('fareEstimate must be >= 0'),
  body('paymentMethod').optional().isIn(['cash', 'wallet', 'upi', 'card']),
  validate,
], rideController.create);

router.post('/:id/assign-driver', authorizePermission('rides.update'), [
  param('id').notEmpty(),
  body('driverId').notEmpty(),
  validate,
], rideController.assignDriver);

router.post('/:id/start', authorizePermission('rides.update'), [param('id').notEmpty(), validate], rideController.startRide);
router.post('/:id/complete', authorizePermission('rides.update'), [
  param('id').notEmpty(),
  body('fareFinal').optional().isFloat({ min: 0 }),
  validate,
], rideController.completeRide);
router.post('/:id/cancel', authorizePermission('rides.cancel'), [
  param('id').notEmpty(),
  body('reason').optional().trim(),
  body('cancelledBy').optional().isIn(['customer', 'driver', 'admin', 'system']),
  validate,
], rideController.cancelRide);

router.post('/:id/reassign', authorizePermission('rides.update'), [
  param('id').notEmpty(),
  body('driverId').notEmpty(),
  validate,
], rideController.reassignRide);

router.post('/:id/sos', authorizePermission('rides.update'), [
  param('id').notEmpty(),
  body('reason').optional().trim(),
  body('lat').optional().isFloat(),
  body('lng').optional().isFloat(),
  validate,
], sosController.triggerSos);

router.post('/:id/driver-arriving', authorizePermission('rides.update'), [param('id').notEmpty(), validate], rideController.driverArriving);
router.post('/:id/arrived-pickup', authorizePermission('rides.update'), [param('id').notEmpty(), validate], rideController.arrivedPickup);
router.post('/:id/generate-otp', authorizePermission('rides.update'), [param('id').notEmpty(), validate], rideController.generateOtp);
router.post('/:id/verify-otp', authorizePermission('rides.update'), [
  param('id').notEmpty(),
  body('otp').trim().notEmpty(),
  validate,
], rideController.verifyOtp);

module.exports = router;
