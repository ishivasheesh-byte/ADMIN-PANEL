const router = require('express').Router();
const { query, param, body } = require('express-validator');
const subscriptionController = require('../controllers/subscriptionController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/plans', subscriptionController.getAvailablePlans);

router.get('/', authorizePermission('subscriptions.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().trim(),
  query('vehicleType').optional().trim(),
  query('planType').optional().trim(),
  query('search').optional().trim(),
  validate,
], subscriptionController.getAll);

router.get('/stats', authorizePermission('subscriptions.read'), subscriptionController.getStats);

router.get('/driver/:driverId', authorizePermission('subscriptions.read'), [
  param('driverId').notEmpty(),
  validate,
], subscriptionController.getByDriver);

router.post('/', authorizePermission('subscriptions.create'), [
  body('driverId').notEmpty(),
  body('vehicleType').notEmpty(),
  body('planType').notEmpty(),
  body('paymentMethod').optional().trim(),
  body('autoRenew').optional().isBoolean(),
  validate,
], subscriptionController.create);

router.post('/:id/renew', authorizePermission('subscriptions.update'), [
  param('id').notEmpty(),
  validate,
], subscriptionController.renew);

router.post('/:id/cancel', authorizePermission('subscriptions.update'), [
  param('id').notEmpty(),
  validate,
], subscriptionController.cancel);

module.exports = router;
