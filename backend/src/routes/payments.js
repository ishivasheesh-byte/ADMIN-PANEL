const router = require('express').Router();
const { query, param } = require('express-validator');
const paymentController = require('../controllers/paymentController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('payments.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('type').optional().trim(),
  query('status').optional().trim(),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601(),
  validate,
], paymentController.getAll);

router.get('/stats', authorizePermission('payments.read'), paymentController.getStats);
router.get('/export', authorizePermission('payments.read'), paymentController.exportPayments);

router.get('/:id', authorizePermission('payments.read'), [param('id').notEmpty(), validate], paymentController.getById);

router.post('/refund/:id', authorizePermission('payments.refund'), [param('id').notEmpty(), validate], paymentController.refund);

module.exports = router;
