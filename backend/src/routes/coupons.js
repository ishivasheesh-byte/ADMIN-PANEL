const router = require('express').Router();
const { query, param, body } = require('express-validator');
const couponController = require('../controllers/couponController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/stats', authorizePermission('coupons.read'), couponController.getStats);

router.get('/export', authorizePermission('coupons.read'), [
  query('status').optional().isIn(['active', 'expired', 'disabled']),
  query('search').optional().trim(),
  validate,
], couponController.exportCsv);

router.get('/', authorizePermission('coupons.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['active', 'expired', 'disabled']),
  query('sortBy').optional().isIn(['createdAt', 'code', 'expiry', 'usage']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  validate,
], couponController.getAll);

router.get('/analytics/:id', authorizePermission('coupons.read'), [param('id').notEmpty(), validate], couponController.getAnalytics);

router.get('/:id', authorizePermission('coupons.read'), [param('id').notEmpty(), validate], couponController.getById);

router.post('/', authorizePermission('coupons.create'), [
  body('code').trim().notEmpty().withMessage('Coupon code required'),
  body('description').trim().notEmpty(),
  body('discountType').isIn(['percentage', 'fixed']),
  body('discountValue').isFloat({ min: 0.01 }),
  body('maxUsage').isInt({ min: 1 }),
  body('validFrom').isISO8601(),
  body('validUntil').isISO8601(),
  validate,
], couponController.create);

router.post('/validate', authorizePermission('coupons.read'), [
  body('code').trim().notEmpty().withMessage('Coupon code required'),
  validate,
], couponController.validateCoupon);

router.put('/:id', authorizePermission('coupons.update'), [
  param('id').notEmpty(),
  body('description').optional().trim(),
  body('discountType').optional().isIn(['percentage', 'fixed']),
  body('discountValue').optional().isFloat({ min: 0.01 }),
  body('maxDiscount').optional().isFloat({ min: 0 }),
  body('minFare').optional().isFloat({ min: 0 }),
  body('applicableCity').optional({ values: 'null' }).trim(),
  validate,
], couponController.update);

router.patch('/:id/status', authorizePermission('coupons.update'), [
  param('id').notEmpty(),
  body('status').isIn(['active', 'disabled', 'expired']),
  validate,
], couponController.toggleStatus);

router.delete('/:id', authorizePermission('coupons.delete'), [param('id').notEmpty(), validate], couponController.remove);

module.exports = router;
