const router = require('express').Router();
const { param, body, query } = require('express-validator');
const sosController = require('../controllers/sosController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('rides.read'), sosController.getAll);
router.get('/stats', authorizePermission('rides.read'), sosController.getStats);
router.post('/:id/acknowledge', authorizePermission('rides.update'), [param('id').notEmpty(), validate], sosController.acknowledge);
router.post('/:id/resolve', authorizePermission('rides.update'), [
  param('id').notEmpty(),
  body('resolution').optional().trim(),
  validate,
], sosController.resolve);
router.post('/:id/false-alarm', authorizePermission('rides.update'), [param('id').notEmpty(), validate], sosController.falseAlarm);
router.post('/:id/respond', authorizePermission('sos.manage'), [
  param('id').notEmpty(),
  body('action').isIn(['call_customer', 'call_driver', 'send_notification', 'assign_officer', 'notify_emergency_contacts', 'record_incident', 'end_incident']),
  body('message').optional().trim(),
  body('notes').optional().trim(),
  body('assignToId').optional().trim(),
  validate,
], sosController.respond);

module.exports = router;
