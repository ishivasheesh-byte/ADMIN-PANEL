const router = require('express').Router();
const { param, body } = require('express-validator');
const autoRechargeController = require('../controllers/autoRechargeController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/enabled', authorizePermission('wallet.read'), autoRechargeController.getAllEnabled);

router.get('/:driverId', authorizePermission('wallet.read'), [
  param('driverId').notEmpty(),
  validate,
], autoRechargeController.getSetting);

router.put('/:driverId', authorizePermission('wallet.topup'), [
  param('driverId').notEmpty(),
  body('isEnabled').optional().isBoolean(),
  body('threshold').optional().isFloat({ min: 0 }),
  body('rechargeAmount').optional().isFloat({ min: 1 }),
  validate,
], autoRechargeController.upsertSetting);

router.post('/:driverId/mandate', authorizePermission('wallet.topup'), [
  param('driverId').notEmpty(),
  validate,
], autoRechargeController.createMandateOrder);

router.post('/:driverId/mandate/verify', authorizePermission('wallet.topup'), [
  param('driverId').notEmpty(),
  body('razorpay_order_id').notEmpty(),
  body('razorpay_payment_id').notEmpty(),
  body('razorpay_signature').notEmpty(),
  validate,
], autoRechargeController.verifyMandate);

module.exports = router;
