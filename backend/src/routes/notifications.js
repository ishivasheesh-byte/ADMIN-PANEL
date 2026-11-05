const router = require('express').Router();
const { query, param, body } = require('express-validator');
const notificationController = require('../controllers/notificationController');
const weatherController = require('../controllers/weatherController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

// ─── Static routes (must be before /:id) ─────────────────────
router.get('/stats', authorizePermission('notifications.read'), notificationController.getStats);
router.get('/weather', authorizePermission('notifications.read'), [
  query('latitude').isFloat({ min: -90, max: 90 }),
  query('longitude').isFloat({ min: -180, max: 180 }),
  validate,
], weatherController.getCurrent);
router.get('/weather/status', authorizePermission('notifications.read'), weatherController.getStatus);
router.get('/weather/context-rules', authorizePermission('notifications.read'), weatherController.getContextRules);
router.put('/weather/context-rules', authorizePermission('notifications.create'), [
  body('locationEnabled').isBoolean(),
  body('weatherEnabled').isBoolean(),
  body('dailyLimit').isInt({ min: 1, max: 10 }),
  body('quietHoursStart').matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('quietHoursEnd').matches(/^([01]\d|2[0-3]):[0-5]\d$/).custom((value, { req }) => value !== req.body.quietHoursStart).withMessage('Quiet hours start and end must be different.'),
  body('arrivalMessage').trim().notEmpty().isLength({ max: 280 }),
  body('arrivalRainMessage').trim().notEmpty().isLength({ max: 280 }),
  body('weatherRainMessage').trim().notEmpty().isLength({ max: 280 }),
  body('weatherClearMessage').trim().notEmpty().isLength({ max: 280 }),
  validate,
], weatherController.updateContextRules);
router.get('/weather/geocode', authorizePermission('notifications.read'), [query('name').trim().isLength({ min: 2, max: 120 }), validate], weatherController.geocode);
router.get('/weather/zones', authorizePermission('notifications.read'), weatherController.getZones);
router.post('/weather/zones', authorizePermission('notifications.create'), [
  body('name').trim().notEmpty().isLength({ max: 120 }),
  body('latitude').isFloat({ min: -90, max: 90 }),
  body('longitude').isFloat({ min: -180, max: 180 }),
  body('radiusKm').isInt({ min: 1, max: 50 }),
  body('notifyCustomers').isBoolean(),
  body('notifyDrivers').isBoolean(),
  body('notifyOnArrival').isBoolean(),
  body('arrivalMessage').optional().trim().isLength({ max: 280 }),
  body('cooldownMinutes').isInt({ min: 15, max: 360 }),
  validate,
], weatherController.createZone);
router.patch('/weather/zones/:id', authorizePermission('notifications.create'), [
  param('id').isInt({ min: 1 }), body('isEnabled').isBoolean(), validate,
], weatherController.setZoneEnabled);
router.delete('/weather/zones/:id', authorizePermission('notifications.create'), [param('id').isInt({ min: 1 }), validate], weatherController.deleteZone);
router.post('/weather/send', authorizePermission('notifications.create'), [
  body('latitude').isFloat({ min: -90, max: 90 }),
  body('longitude').isFloat({ min: -180, max: 180 }),
  body('radiusKm').isFloat({ min: 1, max: 50 }),
  body('audience').isIn(['customers', 'drivers']),
  body('areaName').trim().notEmpty().isLength({ max: 100 }),
  validate,
], weatherController.sendNearbyAlert);
router.get('/dashboard', authorizePermission('notifications.read'), notificationController.getDashboard);
router.get('/logs', authorizePermission('notifications.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['queued', 'sent', 'delivered', 'failed']),
  validate,
], notificationController.getLogs);
router.get('/unread-count', authorizePermission('notifications.read'), notificationController.getUnreadCount);
router.post('/read-all', authorizePermission('notifications.read'), notificationController.markAllAsRead);
router.get('/email-status', authorizePermission('notifications.read'), notificationController.getEmailStatus);
router.post('/test-email', authorizePermission('notifications.create'), notificationController.sendTestEmail);


// ─── List / Create ───────────────────────────────────────────
router.get('/', authorizePermission('notifications.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['draft', 'scheduled', 'sent', 'failed']),
  query('targetAudience').optional().isIn(['all_customers', 'all_drivers', 'customers', 'drivers', 'online_drivers', 'offline_drivers']),
  query('channel').optional().isIn(['push', 'email', 'in_app']),
  validate,
], notificationController.getAll);

router.post('/', authorizePermission('notifications.create'), [
  body('title').trim().notEmpty(),
  body('message').trim().notEmpty(),
  body('channel').isIn(['push', 'email', 'in_app']),
  body('targetAudience').isIn(['all_customers', 'all_drivers', 'customers', 'drivers', 'online_drivers', 'offline_drivers']),
  validate,
], notificationController.create);

// ─── Send / Schedule (create + action in one step) ───────────
router.post('/send', authorizePermission('notifications.create'), [
  body('title').trim().notEmpty(),
  body('message').trim().notEmpty(),
  body('channel').isIn(['push', 'email', 'in_app']),
  body('targetAudience').isIn(['all_customers', 'all_drivers', 'customers', 'drivers', 'online_drivers', 'offline_drivers']),
  validate,
], notificationController.sendNow);

router.post('/schedule', authorizePermission('notifications.create'), [
  body('title').trim().notEmpty(),
  body('message').trim().notEmpty(),
  body('channel').isIn(['push', 'email', 'in_app']),
  body('targetAudience').isIn(['all_customers', 'all_drivers', 'customers', 'drivers', 'online_drivers', 'offline_drivers']),
  body('sendAt').isISO8601(),
  validate,
], notificationController.schedule);

// ─── Parameterized routes ────────────────────────────────────
router.get('/:id', authorizePermission('notifications.read'), [param('id').notEmpty(), validate], notificationController.getById);
router.post('/:id/send', authorizePermission('notifications.send'), [param('id').notEmpty(), validate], notificationController.sendExisting);
router.put('/:id', authorizePermission('notifications.update'), [param('id').notEmpty(), validate], notificationController.update);
router.post('/:id/read', authorizePermission('notifications.read'), [param('id').notEmpty(), validate], notificationController.markAsRead);

module.exports = router;
