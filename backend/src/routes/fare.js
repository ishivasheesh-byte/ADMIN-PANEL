const router = require('express').Router();
const { body } = require('express-validator');
const fareController = require('../controllers/fareController');
const fareCalculatorController = require('../controllers/fareCalculatorController');
const tollRouteController = require('../controllers/tollRouteController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('fare.read'), fareController.getFare);

router.put('/', authorizePermission('fare.update'), [
  body('vehicleFares').isArray({ min: 1 }).withMessage('vehicleFares array is required'),
  body('regionSettings').optional().isObject().withMessage('regionSettings must be an object'),
  validate,
], fareController.updateFare);

router.get('/history', authorizePermission('fare.read'), fareController.getFareHistory);

// Fare estimation
router.post('/estimate', authorizePermission('fare.read'), [
  body('vehicleType').notEmpty().withMessage('vehicleType is required'),
  body('distanceKm').isFloat({ min: 0 }).withMessage('distanceKm must be >= 0'),
  body('waitingMinutes').optional().isFloat({ min: 0 }),
  body('pickupCity').optional().trim().notEmpty(),
  body('dropCity').optional().trim().notEmpty(),
  validate,
], fareCalculatorController.estimate);

// Toll Routes CRUD
router.get('/toll-routes', authorizePermission('fare.read'), tollRouteController.getAll);

router.post('/toll-routes', authorizePermission('fare.update'), [
  body('fromCity').notEmpty().withMessage('fromCity is required'),
  body('toCity').notEmpty().withMessage('toCity is required'),
  body('tollAmount').optional().isFloat({ min: 0 }).withMessage('tollAmount cannot be negative'),
  validate,
], tollRouteController.create);

router.put('/toll-routes/:id', authorizePermission('fare.update'), [
  body('tollAmount').optional().isFloat({ min: 0 }).withMessage('tollAmount cannot be negative'),
  validate,
], tollRouteController.update);

router.delete('/toll-routes/:id', authorizePermission('fare.update'), tollRouteController.remove);

module.exports = router;
