const router = require('express').Router();
const { query, param, body } = require('express-validator');
const supportController = require('../controllers/supportController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('support.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('offset').optional().isInt({ min: 0 }),
  query('status').optional().customSanitizer((value) => String(value).toLowerCase()).isIn(['open', 'in_progress', 'resolved', 'closed']),
  query('priority').optional().customSanitizer((value) => String(value).toLowerCase()).isIn(['critical', 'high', 'medium', 'low']),
  query('category').optional().customSanitizer((value) => String(value).toLowerCase()).trim().notEmpty(),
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
  body('priority').optional().isIn(['critical', 'high', 'medium', 'low']),
  body('customerType').isIn(['customer', 'driver']),
  body('customerId').optional(),
  body('driverId').optional(),
  validate,
], supportController.create);

router.put('/assign', authorizePermission('support.assign'), [
  body('ticketIds').isArray({ min: 1 }),
  body('ticketIds.*').isString().trim().notEmpty(),
  body('adminId').notEmpty(),
  validate,
], supportController.assignBatch);

router.put('/:id/assign', authorizePermission('support.assign'), [
  param('id').notEmpty(),
  body('adminId').notEmpty(),
  validate,
], supportController.assign);

router.post('/:id/claim', authorizePermission('support.claim'), [
  param('id').notEmpty(),
  validate,
], supportController.claim);

router.put('/:id/status', authorizePermission('support.update'), [
  param('id').notEmpty(),
  body('status').isIn(['open', 'in_progress', 'resolved', 'closed']),
  body('adminNotes').optional().isString(),
  body('resolutionSummary').optional().isString(),
  body('notify').optional().isBoolean(),
  validate,
], supportController.updateStatus);

// The support integration guide specifies PATCH for status changes.
router.patch('/:id/status', authorizePermission('support.update'), [
  (req, res, next) => {
    if (typeof req.body.status === 'string') req.body.status = req.body.status.toLowerCase();
    next();
  },
  param('id').notEmpty(),
  body('status').isIn(['open', 'in_progress', 'resolved', 'closed']),
  body('admin_notes').optional().isString(),
  body('resolution_summary').optional().isString(),
  body('notify').optional().isBoolean(),
  validate,
], (req, res, next) => {
  req.body.adminNotes = req.body.admin_notes ?? req.body.adminNotes;
  req.body.resolutionSummary = req.body.resolution_summary ?? req.body.resolutionSummary;
  supportController.updateStatus(req, res, next);
});

router.post('/:id/respond', authorizePermission('support.reply'), [
  param('id').notEmpty(),
  body('message').trim().notEmpty(),
  validate,
], supportController.respond);

module.exports = router;
