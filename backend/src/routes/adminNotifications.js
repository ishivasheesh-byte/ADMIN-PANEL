const router = require('express').Router();
const { param, query } = require('express-validator');
const controller = require('../controllers/adminNotificationController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/unread-count', authorizePermission('notifications.read'), controller.getUnreadCount);

router.get('/', authorizePermission('notifications.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
  query('type').optional().isString(),
  query('priority').optional().isIn(['low', 'normal', 'high', 'critical']),
  query('read').optional().isIn(['true', 'false']),
  query('dateFilter').optional().isIn(['today', 'yesterday', '7days', '30days']),
  validate,
], controller.getNotifications);

router.patch('/read-all', authorizePermission('notifications.read'), controller.markAllAsRead);

router.patch('/:id/read', authorizePermission('notifications.read'), [
  param('id').notEmpty(),
  validate,
], controller.markAsRead);

router.delete('/:id', authorizePermission('notifications.read'), [
  param('id').notEmpty(),
  validate,
], controller.deleteNotification);

module.exports = router;
