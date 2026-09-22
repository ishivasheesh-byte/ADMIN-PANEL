const router = require('express').Router();
const { query, param, body } = require('express-validator');
const subscriptionController = require('../controllers/subscriptionController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/plans', authorizePermission('subscriptions.read'), subscriptionController.getAvailablePlans);

router.put('/plans/:vehicleType', authorizePermission('subscriptions.update'), [
  param('vehicleType').trim().notEmpty(),
  body('dailyPrice').optional().isFloat({ min: 0 }),
  body('weeklyPrice').optional().isFloat({ min: 0 }),
  body('monthlyPrice').optional().isFloat({ min: 0 }),
  body('status').optional().isIn(['active', 'inactive']),
  body('label').optional().trim(),
  validate,
], subscriptionController.updatePlan);

router.post('/plans', authorizePermission('subscriptions.create'), [
  body('vehicleType').trim().notEmpty(),
  body('dailyPrice').isFloat({ min: 0 }),
  body('weeklyPrice').isFloat({ min: 0 }),
  body('monthlyPrice').isFloat({ min: 0 }),
  body('status').optional().isIn(['active', 'inactive']),
  body('label').optional().trim(),
  validate,
], subscriptionController.createPlan);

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
