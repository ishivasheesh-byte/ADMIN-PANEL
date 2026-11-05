const router = require('express').Router();
const controller = require('../controllers/coinsController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const { body } = require('express-validator');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/dashboard', authorizePermission('coins.read'), controller.dashboard);
router.get('/accounts', authorizePermission('coins.read'), controller.accounts);
router.get('/accounts/customer', authorizePermission('coins.read'), controller.customerAccounts);
router.get('/accounts/driver', authorizePermission('coins.read'), controller.driverAccounts);
router.get('/accounts/:accountId/ledger', authorizePermission('coins.read'), controller.accountLedger);
router.get('/accounts/:accountId', authorizePermission('coins.read'), controller.accountDetail);
router.get('/ledger', authorizePermission('coins.read'), controller.ledger);
router.get('/rules', authorizePermission('coins.read'), controller.rules);
router.get('/levels', authorizePermission('coins.read'), controller.levels);
router.get('/rewards', authorizePermission('coins.read'), controller.rewards);
router.get('/redemptions', authorizePermission('coins.read'), controller.redemptions);
router.get('/reward-events', authorizePermission('coins.read'), controller.rewardEvents);
router.get('/fraud', authorizePermission('coins.read'), controller.fraudFlags);
router.post('/fraud/:id/action', authorizePermission('coins.fraud'), controller.fraudAction);
router.get('/adjustments', authorizePermission('coins.read'), controller.adjustments);
router.post('/adjustments', authorizePermission('coins.adjust'), controller.adjust);
router.post('/credit', authorizePermission('coins.adjust'), [
  body('phone').isString().trim().notEmpty(),
  body('coins').isInt({ min: 1 }),
  body('reason').isString().trim().notEmpty(),
  body('user_type').optional().isIn(['customer', 'driver']),
  body('reference_id').optional().isString().isLength({ max: 120 }),
  validate,
], controller.creditCoins);
router.get('/match-rewards', authorizePermission('coins.read'), controller.matchRewards);
router.get('/analytics', authorizePermission('coins.read'), controller.analytics);
router.post('/levels', authorizePermission('coins.levels'), controller.createLevel);
router.patch('/levels/:id', authorizePermission('coins.levels'), controller.updateLevel);
router.post('/rules', authorizePermission('coins.rules'), controller.createRule);
router.patch('/rules/:id', authorizePermission('coins.rules'), controller.updateRule);
router.patch('/rules/:id/toggle', authorizePermission('coins.rules'), controller.toggleRule);
router.post('/rewards', authorizePermission('coins.rewards'), controller.createReward);
router.patch('/rewards/:id', authorizePermission('coins.rewards'), controller.updateReward);
router.patch('/redemptions/:id/status', authorizePermission('coins.redemptions'), controller.updateRedemptionStatus);


module.exports = router;
