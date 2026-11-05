const router = require('express').Router();
const { query, param, body } = require('express-validator');
const driverController = require('../controllers/driverController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.post('/', authorizePermission('drivers.create'), [
  body('name').trim().notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('phone').trim().notEmpty(),
  body('password').isLength({ min: 6 }),
  body('city').trim().notEmpty(),
  body('gender').optional().isIn(['male', 'female', 'other']),
  body('vehicleType').optional().isIn(['bike', 'auto', 'cab', 'cab_ev', 'cab_xl']),
  body('vehicleMake').optional().trim(),
  body('vehicleModel').optional().trim(),
  body('vehicleYear').optional().isInt({ min: 2000, max: 2030 }),
  body('vehicleColor').optional().trim(),
  body('vehiclePlate').optional().trim(),
  validate,
], driverController.create);

router.get('/', authorizePermission('drivers.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim(),
  query('city').optional().trim(),
  query('status').optional().isIn(['online', 'offline', 'suspended']),
  query('isVerified').optional().isBoolean(),
  query('gender').optional().isIn(['male', 'female', 'other']),
  validate,
], driverController.getAll);

router.get('/stats', authorizePermission('drivers.read'), driverController.getStats);
router.get('/export', authorizePermission('drivers.read'), driverController.exportCsv);
router.get('/pending-verification', authorizePermission('drivers.read'), driverController.getPendingVerification);

router.get('/:id/bank-account', authorizePermission('drivers.read'), [
  param('id').isInt({ min: 1 }),
  validate,
], driverController.getBankAccount);

router.patch('/:id/bank-account/status', authorizePermission('drivers.update'), [
  param('id').isInt({ min: 1 }),
  body('status').isIn(['verified', 'rejected', 'pending']).withMessage("Status must be 'verified', 'rejected', or 'pending'"),
  validate,
], driverController.updateBankAccountStatus);

router.put('/:id/bank-account', authorizePermission('drivers.update'), [
  param('id').isInt({ min: 1 }),
  body('accountHolderName').trim().notEmpty().withMessage('Account holder name is required'),
  body('accountNumber').trim().notEmpty().withMessage('Account number is required'),
  body('ifscCode').trim().notEmpty().withMessage('IFSC code is required'),
  body('bankName').optional().trim(),
  body('branchName').optional().trim(),
  body('accountType').optional().isIn(['savings', 'current', 'salary', 'other']),
  body('verificationStatus').optional().isIn(['verified', 'pending', 'rejected']),
  validate,
], driverController.saveBankAccount);

router.get('/:id/emergency-contacts', authorizePermission('drivers.read'), [
  param('id').isInt({ min: 1 }),
  validate,
], driverController.getEmergencyContacts);

router.get('/:id', authorizePermission('drivers.read'), [
  param('id').notEmpty(),
  validate,
], driverController.getById);

router.put('/:id', authorizePermission('drivers.update'), [
  param('id').notEmpty(),
  body('name').optional().trim().notEmpty(),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional().trim(),
  body('city').optional().trim(),
  body('status').optional().isIn(['online', 'offline', 'suspended', 'active']),
  validate,
], driverController.update);

router.post('/:id/suspend', authorizePermission('drivers.suspend'), [param('id').notEmpty(), validate], driverController.suspend);
router.post('/:id/activate', authorizePermission('drivers.suspend'), [param('id').notEmpty(), validate], driverController.activate);
router.post('/:id/pause', authorizePermission('drivers.update'), [param('id').notEmpty(), validate], driverController.pause);
router.post('/:id/deactivate', authorizePermission('drivers.update'), [param('id').notEmpty(), validate], driverController.deactivate);
router.post('/:id/send-email', authorizePermission('drivers.update'), [
  param('id').notEmpty(),
  body('recipientEmail').optional().trim().isEmail().withMessage('Please enter a valid email address'),
  body('subject').trim().notEmpty().withMessage('Subject is required'),
  body('message').trim().notEmpty().withMessage('Message is required'),
  validate,
], driverController.sendEmailToDriver);
router.delete('/:id', authorizePermission('drivers.delete'), [param('id').notEmpty(), validate], driverController.remove);

module.exports = router;
