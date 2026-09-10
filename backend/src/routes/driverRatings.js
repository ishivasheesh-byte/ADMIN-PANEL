const router = require('express').Router();
const { query, param, body } = require('express-validator');
const driverRatingController = require('../controllers/driverRatingController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('drivers.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('driverId').optional().trim(),
  validate,
], driverRatingController.getRatings);

router.get('/driver/:driverId', authorizePermission('drivers.read'), [
  param('driverId').notEmpty(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate,
], driverRatingController.getByDriver);

router.post('/', authorizePermission('rides.update'), [
  body('driverId').notEmpty(),
  body('customerId').notEmpty(),
  body('rideId').notEmpty(),
  body('rating').isInt({ min: 1, max: 5 }),
  body('feedback').optional().trim(),
  validate,
], driverRatingController.create);

module.exports = router;
