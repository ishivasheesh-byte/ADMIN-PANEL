const router = require('express').Router();
const { query, body } = require('express-validator');
const trackingController = require('../controllers/trackingController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const {
  authenticateDriverOrAdmin,
  authorizeAdminPermission,
  enforceDriverOwnership,
  enforceDeviceTokenOwnership,
} = require('../middleware/trackingAuth');
const validate = require('../middleware/validate');

// Driver-owned updates remain available to driver apps; admins need drivers.update.
router.post('/driver-location', [
  authenticateDriverOrAdmin,
  authorizeAdminPermission('drivers.update'),
  body('driverId').notEmpty().withMessage('driverId is required'),
  body('lat').isFloat({ min: -90, max: 90 }).withMessage('lat must be between -90 and 90'),
  body('lng').isFloat({ min: -180, max: 180 }).withMessage('lng must be between -180 and 180'),
  body('speed').optional().isFloat({ min: 0 }).withMessage('speed must be >= 0'),
  body('heading').optional().isFloat({ min: 0, max: 360 }).withMessage('heading must be between 0 and 360'),
  body('accuracy').optional().isFloat({ min: 0 }).withMessage('accuracy must be >= 0'),
  validate,
  enforceDriverOwnership,
], trackingController.updateDriverLocation);

// Drivers register their own token; admins need the dedicated notifications.tokens permission.
router.post('/device-token', [
  authenticateDriverOrAdmin,
  authorizeAdminPermission('notifications.tokens'),
  body('token').trim().notEmpty().isLength({ max: 512 }).withMessage('token is required and must not exceed 512 characters'),
  body('userType').isIn(['customer', 'driver']).withMessage('userType must be customer or driver'),
  body('userId').trim().notEmpty().withMessage('userId is required'),
  body('platform').optional().isIn(['android', 'ios', 'web']).withMessage('platform must be android, ios, or web'),
  validate,
  enforceDeviceTokenOwnership,
], trackingController.registerDeviceToken);

router.post('/telemetry', [
  authenticateDriverOrAdmin,
  authorizeAdminPermission('drivers.update'),
  body('driverId').notEmpty().withMessage('driverId is required'),
  body('battery').optional().isInt({ min: 0, max: 100 }).withMessage('battery must be an integer between 0 and 100'),
  body('speed').optional().isFloat({ min: 0 }).withMessage('speed must be >= 0'),
  body('accuracy').optional().isFloat({ min: 0 }).withMessage('accuracy must be >= 0'),
  body('heading').optional().isFloat({ min: 0, max: 360 }).withMessage('heading must be between 0 and 360'),
  body('network').optional().isString(),
  body('signalStrength').optional().isInt({ min: 0, max: 100 }).withMessage('signalStrength must be between 0 and 100'),
  body('lat').optional().isFloat({ min: -90, max: 90 }).withMessage('lat must be between -90 and 90'),
  body('lng').optional().isFloat({ min: -180, max: 180 }).withMessage('lng must be between -180 and 180'),
  body('rideId').optional().trim(),
  validate,
  enforceDriverOwnership,
], trackingController.updateTelemetry);

// ─── Admin endpoints ─────────────────────────────────────────────
router.use(authenticate);

// Live locations
router.get('/operational-location', authorizePermission('tracking.read', 'rides.read'), trackingController.getOperationalLocation);
router.get('/driver/:driverId', authorizePermission('tracking.read', 'rides.read'), trackingController.getDriverLocation);
router.get('/driver/:driverId/telemetry', authorizePermission('tracking.read', 'rides.read'), trackingController.getLatestTelemetry);
router.get('/drivers/online', authorizePermission('tracking.read', 'rides.read'), trackingController.getAllOnlineLocations);
router.get('/drivers/nearby', authorizePermission('tracking.read', 'rides.read'), [
  query('lat').isFloat(),
  query('lng').isFloat(),
  query('radiusKm').optional().isFloat({ min: 0.1, max: 100 }),
  query('radius').optional().isFloat({ min: 0.1, max: 100 }),
  query('customerId').optional().trim(),
  validate,
], trackingController.findNearbyDrivers);

// Ride tracking
router.post('/ride/:rideId/start', authorizePermission('tracking.read', 'rides.read'), trackingController.startTracking);
router.post('/ride/:rideId/stop', authorizePermission('tracking.read', 'rides.read'), trackingController.stopTracking);
router.get('/ride/:rideId', authorizePermission('tracking.read', 'rides.read'), trackingController.getTrackingState);

// Google Maps proxy endpoints
router.get('/geocode', authorizePermission('tracking.read', 'rides.read'), [
  query('address').trim().notEmpty(),
  validate,
], trackingController.geocode);

router.get('/reverse-geocode', authorizePermission('tracking.read', 'rides.read'), [
  query('lat').isFloat(),
  query('lng').isFloat(),
  validate,
], trackingController.reverseGeocode);

router.get('/places', authorizePermission('tracking.read', 'rides.read'), [
  query('input').trim().notEmpty(),
  validate,
], trackingController.placesSearch);

router.get('/route', authorizePermission('tracking.read', 'rides.read'), [
  query('originLat').isFloat(),
  query('originLng').isFloat(),
  query('destLat').isFloat(),
  query('destLng').isFloat(),
  validate,
], trackingController.route);

// Testing: simulate driver movement
router.post('/simulate', authorizePermission('tracking.simulate'), [
  body('driverId').notEmpty(),
  body('originLat').isFloat(),
  body('originLng').isFloat(),
  body('destLat').isFloat(),
  body('destLng').isFloat(),
  validate,
], trackingController.simulateDriverLocation);

module.exports = router;
