const router = require('express').Router();
const { query, param, body } = require('express-validator');
const customerController = require('../controllers/customerController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('customers.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim(),
  query('city').optional().trim(),
  query('status').optional().isIn(['active', 'suspended', 'inactive', 'blocked']),
  query('sortBy').optional().isIn(['name', 'email', 'createdAt', 'totalRides', 'avgRating']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  validate,
], customerController.getAll);

router.get('/stats', authorizePermission('customers.read'), customerController.getStats);

router.get('/export', authorizePermission('customers.read'), customerController.exportCsv);

router.get('/:id/emergency-contacts', authorizePermission('customers.read'), [
  param('id').isInt({ min: 1 }),
  validate,
], customerController.getEmergencyContacts);

router.get('/:id', authorizePermission('customers.read'), [
  param('id').notEmpty(),
  validate,
], customerController.getById);

router.put('/:id', authorizePermission('customers.update'), [
  param('id').notEmpty(),
  body('name').optional().trim().notEmpty(),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional().trim(),
  body('city').optional().trim(),
  body('status').optional().isIn(['active', 'suspended', 'inactive', 'blocked']),
  validate,
], customerController.update);

router.post('/:id/suspend', authorizePermission('customers.suspend'), [
  param('id').notEmpty(),
  validate,
], customerController.suspend);

router.post('/:id/block', authorizePermission('customers.suspend'), [
  param('id').notEmpty(),
  validate,
], customerController.block);

router.post('/:id/activate', authorizePermission('customers.suspend'), [
  param('id').notEmpty(),
  validate,
], customerController.activate);

router.delete('/:id', authorizePermission('customers.delete'), [
  param('id').notEmpty(),
  validate,
], customerController.remove);

module.exports = router;
