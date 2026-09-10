const router = require('express').Router();
const { query, param, body } = require('express-validator');
const rideHistoryController = require('../controllers/rideHistoryController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/stats', authorizePermission('rides.read'), rideHistoryController.getStats);

router.get('/export', authorizePermission('rides.read'), [
  query('search').optional().trim(),
  query('status').optional().isIn(['completed', 'cancelled', 'expired']),
  query('city').optional().trim(),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601(),
  query('customerRating').optional().trim(),
  validate,
], rideHistoryController.exportCsv);

router.get('/', authorizePermission('rides.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim(),
  query('status').optional().isIn(['completed', 'cancelled', 'expired']),
  query('city').optional().trim(),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601(),
  query('customerRating').optional().trim(),
  query('sortBy').optional().isIn(['completedAt', 'fareFinal', 'distance', 'duration', 'rating', 'createdAt']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  validate,
], rideHistoryController.getAll);

router.get('/:id', authorizePermission('rides.read'), [param('id').notEmpty(), validate], rideHistoryController.getById);

router.post('/manual-entry', authorizePermission('rides.create'), [
  body('customerId').notEmpty(),
  body('originAddress').trim().notEmpty(),
  body('destAddress').trim().notEmpty(),
  body('originCity').optional().trim().notEmpty(),
  body('destCity').optional().trim().notEmpty(),
  body('fareFinal').optional().isFloat({ min: 0 }),
  body('paymentMethod').optional().isIn(['cash', 'wallet', 'upi', 'card']),
  body('status').optional().isIn(['completed', 'cancelled', 'expired']),
  validate,
], rideHistoryController.manualEntry);

module.exports = router;
