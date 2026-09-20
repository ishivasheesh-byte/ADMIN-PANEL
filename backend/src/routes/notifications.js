const router = require('express').Router();
const { query, param, body } = require('express-validator');
const notificationController = require('../controllers/notificationController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

// ─── Static routes (must be before /:id) ─────────────────────
router.get('/stats', authorizePermission('notifications.read'), notificationController.getStats);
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
router.delete('/:id', authorizePermission('notifications.delete'), [param('id').notEmpty(), validate], notificationController.remove);
router.post('/:id/read', authorizePermission('notifications.read'), [param('id').notEmpty(), validate], notificationController.markAsRead);

module.exports = router;
