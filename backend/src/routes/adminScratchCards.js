const router = require('express').Router();
const { body, param, query } = require('express-validator');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');
const controller = require('../controllers/scratchCardAdminController');

router.use(authenticate, authorizePermission('coins.rewards'));
router.get('/', [query('page').optional().isInt({ min: 1 }), query('limit').optional().isInt({ min: 1, max: 100 }), validate], controller.list);
router.post('/', [
  body('title').isString().trim().notEmpty().isLength({ max: 128 }),
  body('coin_amount').optional().isInt({ min: 1 }),
  body('coinAmount').optional().isInt({ min: 1 }),
  body('target_type').optional().isIn(['all_users', 'new_users', 'custom_segment']),
  body('target_user_type').optional().isIn(['customer', 'driver', 'both']),
  body('target_user_ids').optional().isArray(),
  validate,
], controller.create);
router.delete('/:id', [param('id').isUUID(), validate], controller.deactivate);

module.exports = router;
