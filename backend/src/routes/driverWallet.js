const router = require('express').Router();
const { query, param, body } = require('express-validator');
const driverWalletController = require('../controllers/driverWalletController');
const autoRechargeController = require('../controllers/autoRechargeController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/auto-recharge/settings', authorizePermission('wallet.read'), autoRechargeController.getAllEnabled);

router.get('/export', authorizePermission('wallet.read'), [
  query('type').optional().trim(),
  validate,
], driverWalletController.exportTransactions);

router.get('/', authorizePermission('wallet.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('type').optional().trim(),
  validate,
], driverWalletController.getAll);

router.get('/stats', authorizePermission('wallet.read'), driverWalletController.getStats);

router.get('/:driverId', authorizePermission('wallet.read'), [param('driverId').notEmpty(), validate], driverWalletController.getByDriver);

router.post('/topup', authorizePermission('wallet.topup'), [
  body('driverId').notEmpty(),
  body('amount').isFloat({ min: 1 }),
  body('method').optional().isIn(['bank_transfer', 'upi', 'cash', 'wallet', 'platform']),
  body('type').optional().isIn(['topup', 'bonus', 'earning', 'refund', 'cashback']),
  validate,
], driverWalletController.topUp);

router.post('/penalty', authorizePermission('wallet.withdraw'), [
  body('driverId').notEmpty(),
  body('amount').isFloat({ min: 1 }),
  body('description').optional().trim(),
  body('method').optional().trim(),
  validate,
], driverWalletController.penalty);

router.post('/withdraw', authorizePermission('wallet.withdraw'), [
  body('driverId').notEmpty(),
  body('amount').isFloat({ min: 1 }),
  validate,
], driverWalletController.withdraw);

module.exports = router;
