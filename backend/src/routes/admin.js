const router = require('express').Router();
const { body, param } = require('express-validator');
const adminController = require('../controllers/adminController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/admins', authorizePermission('admins.read'), adminController.getAll);
router.get('/admins/:id', authorizePermission('admins.read'), adminController.getById);
router.post('/admins', authorizePermission('admins.create'), [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('roleId').notEmpty().withMessage('Role is required'),
  validate,
], adminController.create);
router.put('/admins/:id', authorizePermission('admins.update'), adminController.update);
router.delete('/admins/:id', authorizePermission('admins.delete'), adminController.remove);
router.post('/admins/:id/reset-password', authorizePermission('admins.update'), [
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  validate,
], adminController.resetPassword);

router.get('/roles', authorizePermission('roles.read'), adminController.getRoles);
router.put('/roles/:id/permissions', authorizePermission('roles.manage'), [
  param('id').notEmpty(),
  body('permissionIds').isArray().withMessage('permissionIds must be an array'),
  body('permissionIds.*').isString().trim().notEmpty(),
  validate,
], adminController.updateRolePermissions);
router.get('/permissions', authorizePermission('roles.read'), adminController.getPermissions);

router.get('/logs', authorizePermission('logs.read'), adminController.getActivityLogs);

module.exports = router;
