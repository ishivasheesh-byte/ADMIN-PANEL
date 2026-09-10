const router = require('express').Router();
const { query, param, body } = require('express-validator');
const walletController = require('../controllers/walletController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('wallet.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('type').optional().trim(),
  validate,
], walletController.getAll);

router.get('/stats', authorizePermission('wallet.read'), walletController.getStats);

router.get('/:customerId', authorizePermission('wallet.read'), [param('customerId').notEmpty(), validate], walletController.getByCustomer);

router.post('/topup', authorizePermission('wallet.topup'), [
  body('customerId').notEmpty(),
  body('amount').isFloat({ min: 1 }),
  body('method').isIn(['upi', 'card', 'net_banking', 'cash']),
  validate,
], walletController.topUp);

router.post('/withdraw', authorizePermission('wallet.withdraw'), [
  body('customerId').notEmpty(),
  body('amount').isFloat({ min: 1 }),
  validate,
], walletController.withdraw);

module.exports = router;
