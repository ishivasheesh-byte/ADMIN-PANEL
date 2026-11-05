const router = require('express').Router();
const { param, body, query } = require('express-validator');
const verificationController = require('../controllers/verificationController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { upload } = require('../services/uploadService');

router.use(authenticate);

router.get('/', authorizePermission('kyc.read'), [
  query('status').optional().isIn(['pending', 'approved', 'rejected', 're_upload']),
  query('city').optional().isString(),
  validate,
], verificationController.getAll);

router.get('/stats', authorizePermission('kyc.read'), verificationController.getStats);

router.get('/pending', authorizePermission('kyc.read'), (req, res, next) => {
  req.query.status = 'pending';
  return verificationController.getAll(req, res, next);
});

router.get('/document/:documentId', authorizePermission('kyc.read'), [param('documentId').notEmpty(), validate], verificationController.getDocument);
router.get('/document/:documentId/download', authorizePermission('kyc.read'), [
  param('documentId').notEmpty(),
  query('side').optional().isIn(['front', 'back']),
  validate,
], verificationController.downloadDocument);

router.get('/:driverId', authorizePermission('kyc.read'), [param('driverId').isInt().withMessage('driverId must be an integer'), validate], verificationController.getByDriver);

router.post('/:driverId/documents', authorizePermission('kyc.verify'), upload.single('document'), [
  param('driverId').notEmpty(),
  body('documentType').isIn([
    'license', 'aadhaar', 'rc_book',
    'pan', 'pan_card',
    'insurance', 'vehicle_insurance',
    'vehicle_photo', 'vehicle_photos',
  ]),
  validate,
], verificationController.uploadDocument);

router.put('/:documentId/approve', authorizePermission('kyc.verify'), [param('documentId').notEmpty(), validate], verificationController.approveDocument);
router.put('/:documentId/reject', authorizePermission('kyc.reject'), [
  param('documentId').notEmpty(),
  body('reason').optional().trim(),
  validate,
], verificationController.rejectDocument);
router.put('/:documentId/re-upload', authorizePermission('kyc.reject'), [param('documentId').notEmpty(), validate], verificationController.requestReupload);

router.post('/:driverId/approve-all', authorizePermission('kyc.verify'), [param('driverId').notEmpty(), validate], verificationController.approveDriver);
router.post('/:driverId/reject-all', authorizePermission('kyc.reject'), [
  param('driverId').notEmpty(),
  body('reason').optional().trim(),
  validate,
], verificationController.rejectDriver);

module.exports = router;
