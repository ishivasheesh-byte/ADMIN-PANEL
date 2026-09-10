const router = require('express').Router();
const { query, body } = require('express-validator');
const trackingController = require('../controllers/trackingController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

// ─── Driver location updates (called by driver app — no auth) ───
router.post('/driver-location', [
  body('driverId').notEmpty(),
  body('lat').isFloat({ min: -90, max: 90 }),
  body('lng').isFloat({ min: -180, max: 180 }),
  body('speed').optional().isFloat({ min: 0 }),
  body('heading').optional().isFloat({ min: 0, max: 360 }),
  body('accuracy').optional().isFloat({ min: 0 }),
  validate,
], trackingController.updateDriverLocation);

// Device token registration (called by mobile apps — no auth)
router.post('/device-token', [
  body('token').trim().notEmpty(),
  body('userType').isIn(['customer', 'driver']),
  body('userId').trim().notEmpty(),
  body('platform').optional().isIn(['android', 'ios', 'web']),
  validate,
], trackingController.registerDeviceToken);

router.post('/telemetry', [
  body('driverId').notEmpty(),
  body('battery').optional().isInt({ min: 0, max: 100 }),
  body('speed').optional().isFloat({ min: 0 }),
  body('accuracy').optional().isFloat({ min: 0 }),
  body('heading').optional().isFloat({ min: 0, max: 360 }),
  body('network').optional().isString(),
  body('signalStrength').optional().isInt({ min: 0, max: 100 }),
  body('lat').optional().isFloat({ min: -90, max: 90 }),
  body('lng').optional().isFloat({ min: -180, max: 180 }),
  body('rideId').optional().trim(),
  validate,
], trackingController.updateTelemetry);

// ─── Admin endpoints ─────────────────────────────────────────────
router.use(authenticate);

// Live locations
router.get('/driver/:driverId', authorizePermission('tracking.read'), trackingController.getDriverLocation);
router.get('/driver/:driverId/telemetry', authorizePermission('tracking.read'), trackingController.getLatestTelemetry);
router.get('/drivers/online', authorizePermission('tracking.read'), trackingController.getAllOnlineLocations);
router.get('/drivers/nearby', authorizePermission('tracking.read'), [
  query('lat').isFloat(),
  query('lng').isFloat(),
  query('radiusKm').optional().isFloat({ min: 0.1, max: 100 }),
  query('customerId').optional().trim(),
  validate,
], trackingController.findNearbyDrivers);

// Ride tracking
router.post('/ride/:rideId/start', authorizePermission('tracking.read'), trackingController.startTracking);
router.post('/ride/:rideId/stop', authorizePermission('tracking.read'), trackingController.stopTracking);
router.get('/ride/:rideId', authorizePermission('tracking.read'), trackingController.getTrackingState);

// Google Maps proxy endpoints
router.get('/geocode', authorizePermission('tracking.read'), [
  query('address').trim().notEmpty(),
  validate,
], trackingController.geocode);

router.get('/reverse-geocode', authorizePermission('tracking.read'), [
  query('lat').isFloat(),
  query('lng').isFloat(),
  validate,
], trackingController.reverseGeocode);

router.get('/places', authorizePermission('tracking.read'), [
  query('input').trim().notEmpty(),
  validate,
], trackingController.placesSearch);

router.get('/route', authorizePermission('tracking.read'), [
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
