const router = require('express').Router();
const { body } = require('express-validator');
const settingsController = require('../controllers/settingsController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('settings.read'), settingsController.getSettings);
router.put('/', authorizePermission('settings.update'), [
  body('settings').isArray({ min: 1 }).withMessage('settings must be a non-empty array'),
  body('settings.*.key').trim().notEmpty().withMessage('Each setting must have a key'),
  body('settings.*.value').exists().withMessage('Each setting must have a value'),
  validate,
], settingsController.updateSettings);

router.get('/profile', authorizePermission('settings.read'), settingsController.getProfile);
router.put('/profile', authorizePermission('settings.update'), [
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
  body('phone').optional({ values: 'null' }),
  validate,
], settingsController.updateProfile);
router.put('/password', authorizePermission('settings.update'), [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  validate,
], settingsController.changePassword);

router.put('/preferences', authorizePermission('settings.update'), [
  body('theme').optional().isIn(['light', 'dark', 'system']),
  body('emailNotifications').optional().isBoolean(),
  body('pushNotifications').optional().isBoolean(),
  validate,
], settingsController.updatePreferences);

module.exports = router;
