const router = require('express').Router();
const { body, param } = require('express-validator');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');
const controller = require('../controllers/serviceAreaController');

router.use(authenticate);
router.get('/', authorizePermission('service_areas.read'), controller.list);
router.post('/', authorizePermission('service_areas.manage'), [
  body('name').trim().notEmpty().isLength({ max: 120 }),
  body('city').trim().notEmpty().isLength({ max: 100 }),
  body('latitude').isFloat({ min: -90, max: 90 }),
  body('longitude').isFloat({ min: -180, max: 180 }),
  body('radiusKm').isFloat({ gt: 0, max: 500 }),
  validate,
], controller.create);
router.patch('/:id/activate', authorizePermission('service_areas.manage'), [
  param('id').isInt({ min: 1 }), validate,
], controller.activate);
router.patch('/:id/deactivate', authorizePermission('service_areas.manage'), [
  param('id').isInt({ min: 1 }), validate,
], controller.deactivate);
router.delete('/:id', authorizePermission('service_areas.manage'), [
  param('id').isInt({ min: 1 }), validate,
], controller.remove);

module.exports = router;
