const router = require('express').Router();
const { query, param, body } = require('express-validator');
const supportController = require('../controllers/supportController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('support.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['open', 'in_progress', 'resolved', 'closed']),
  query('priority').optional().isIn(['high', 'medium', 'low']),
  query('assigned').optional().isIn(['me', 'none']),
  query('search').optional().trim(),
  validate,
], supportController.getAll);

router.get('/stats', authorizePermission('support.read'), supportController.getStats);

router.get('/:id', authorizePermission('support.read'), [param('id').notEmpty(), validate], supportController.getById);

router.post('/', authorizePermission('support.create'), [
  body('subject').trim().notEmpty(),
  body('description').trim().notEmpty(),
  body('category').isIn(['app_crash', 'payment_issue', 'ride_issue', 'safety', 'account', 'other']),
  body('priority').optional().isIn(['high', 'medium', 'low']),
  body('customerType').isIn(['customer', 'driver']),
  body('customerId').optional(),
  body('driverId').optional(),
  validate,
], supportController.create);

router.put('/assign', authorizePermission('support.update'), [
  body('ticketIds').isArray({ min: 1 }),
  body('adminId').notEmpty(),
  validate,
], supportController.assignBatch);

router.put('/:id/assign', authorizePermission('support.update'), [
  param('id').notEmpty(),
  body('adminId').notEmpty(),
  validate,
], supportController.assign);

router.put('/:id/status', authorizePermission('support.update'), [
  param('id').notEmpty(),
  body('status').isIn(['open', 'in_progress', 'resolved', 'closed']),
  validate,
], supportController.updateStatus);

router.post('/:id/respond', authorizePermission('support.reply'), [
  param('id').notEmpty(),
  body('message').trim().notEmpty(),
  validate,
], supportController.respond);

module.exports = router;
