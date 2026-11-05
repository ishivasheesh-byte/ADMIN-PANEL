const router = require('express').Router();
const { body, param } = require('express-validator');
const paymentGatewayController = require('../controllers/paymentGatewayController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.post('/create-order', authorizePermission('subscriptions.create'), [
  body('driverId').notEmpty().withMessage('Driver ID is required'),
  body('vehicleType').notEmpty().withMessage('Vehicle type is required'),
  body('planType').notEmpty().withMessage('Plan type is required'),
  validate,
], paymentGatewayController.createOrder);

router.post('/verify', authorizePermission('subscriptions.create'), [
  body('razorpay_order_id').notEmpty(),
  body('razorpay_payment_id').notEmpty(),
  body('razorpay_signature').notEmpty(),
  body('paymentRecordId').isString().trim().notEmpty(),
  validate,
], paymentGatewayController.verifyPayment);

router.get('/orders', authorizePermission('subscriptions.read'), paymentGatewayController.getOrders);

router.get('/orders/:id', authorizePermission('subscriptions.read'), [
  param('id').notEmpty(),
  validate,
], paymentGatewayController.getOrderById);

module.exports = router;
