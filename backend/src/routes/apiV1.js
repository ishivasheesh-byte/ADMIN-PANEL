const router = require('express').Router();
const { body, param, query } = require('express-validator');
const apiV1Controller = require('../controllers/apiV1Controller');
const { authenticate, authorizePermission } = require('../middleware/auth');
const {
  authenticateDriverOrAdmin,
  authorizeAdminPermission,
  enforceDriverOwnership,
} = require('../middleware/trackingAuth');
const validate = require('../middleware/validate');

// ─── 1. Driver Location Ingestion (Authenticated driver or admin) ─────
// POST /api/v1/drivers/:driverId/location
router.post(
  '/drivers/:driverId/location',
  [
    authenticateDriverOrAdmin,
    authorizeAdminPermission('drivers.update'),
    param('driverId').notEmpty().withMessage('driverId parameter is required'),
    body('lat').isFloat({ min: -90, max: 90 }).withMessage('lat must be between -90 and 90'),
    body('lng').isFloat({ min: -180, max: 180 }).withMessage('lng must be between -180 and 180'),
    body('accuracy').optional().isFloat({ min: 0 }).withMessage('accuracy must be >= 0'),
    body('speed').optional().isFloat({ min: 0 }).withMessage('speed must be >= 0'),
    body('heading').optional().isFloat({ min: 0, max: 360 }).withMessage('heading must be between 0 and 360'),
    body('timestamp').optional(),
    body('rideId').optional(),
    validate,
    enforceDriverOwnership,
  ],
  apiV1Controller.ingestDriverLocation
);

// ─── Admin Endpoints (Require Admin Authentication & RBAC) ───────────
router.use(authenticate);

// ─── 2. Active Rides (Operations Hub) ────────────────────────────────
// GET /api/v1/rides/active
router.get(
  '/rides/active',
  authorizePermission('rides.read', 'tracking.read'),
  [
    query('status').optional().trim(),
    query('vehicleType').optional().trim(),
    query('search').optional().trim(),
    query('includePreDispatch').optional().isBoolean(),
    validate,
  ],
  apiV1Controller.getActiveRides
);

// ─── 3. Single Ride Operations Detail ────────────────────────────────
// GET /api/v1/rides/:rideId
router.get(
  '/rides/:rideId',
  authorizePermission('rides.read', 'tracking.read'),
  [
    param('rideId').notEmpty().withMessage('rideId is required'),
    validate,
  ],
  apiV1Controller.getRideOperationsDetail
);

// ─── 4. Emergency SOS Trigger ────────────────────────────────────────
// POST /api/v1/rides/:rideId/sos
router.post(
  '/rides/:rideId/sos',
  authorizePermission('sos.manage', 'rides.update'),
  [
    param('rideId').notEmpty().withMessage('rideId is required'),
    body('reason').optional().trim(),
    body('lat').optional().isFloat(),
    body('lng').optional().isFloat(),
    body('address').optional().trim(),
    validate,
  ],
  apiV1Controller.triggerRideSos
);

// ─── 5. AI Safety Alerts Endpoints ───────────────────────────────────
// GET /api/v1/alerts
router.get(
  '/alerts',
  authorizePermission('rides.read', 'alerts.read', 'tracking.read'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('status').optional().isIn(['active', 'acknowledged', 'assigned', 'resolved', 'escalated']),
    query('severity').optional().isIn(['info', 'warning', 'high', 'critical']),
    query('type').optional().trim(),
    query('rideId').optional().isInt(),
    query('driverId').optional().isInt(),
    validate,
  ],
  apiV1Controller.getAlerts
);

// GET /api/v1/alerts/:alertId
router.get(
  '/alerts/:alertId',
  authorizePermission('rides.read', 'alerts.read', 'tracking.read'),
  [
    param('alertId').notEmpty().withMessage('alertId is required'),
    validate,
  ],
  apiV1Controller.getAlertById
);

// POST /api/v1/alerts/:alertId/acknowledge
router.post(
  '/alerts/:alertId/acknowledge',
  authorizePermission('rides.update', 'alerts.manage', 'sos.manage'),
  [
    param('alertId').notEmpty().withMessage('alertId is required'),
    validate,
  ],
  apiV1Controller.acknowledgeAlert
);

// POST /api/v1/alerts/:alertId/assign
router.post(
  '/alerts/:alertId/assign',
  authorizePermission('rides.update', 'alerts.manage', 'sos.manage'),
  [
    param('alertId').notEmpty().withMessage('alertId is required'),
    body('assignedTo').optional().trim(),
    validate,
  ],
  apiV1Controller.assignAlert
);

// POST /api/v1/alerts/:alertId/resolve
router.post(
  '/alerts/:alertId/resolve',
  authorizePermission('rides.update', 'alerts.manage', 'sos.manage'),
  [
    param('alertId').notEmpty().withMessage('alertId is required'),
    body('resolutionNotes').optional().trim(),
    validate,
  ],
  apiV1Controller.resolveAlert
);

// POST /api/v1/alerts/:alertId/escalate
router.post(
  '/alerts/:alertId/escalate',
  authorizePermission('rides.update', 'alerts.manage', 'sos.manage'),
  [
    param('alertId').notEmpty().withMessage('alertId is required'),
    body('escalationReason').optional().trim(),
    validate,
  ],
  apiV1Controller.escalateAlert
);

module.exports = router;
