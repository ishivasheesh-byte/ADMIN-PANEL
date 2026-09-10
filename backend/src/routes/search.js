const router = require('express').Router();
const { query } = require('express-validator');
const searchController = require('../controllers/searchController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorizePermission('rides.read', 'customers.read', 'drivers.read', 'support.read'), [
  query('q').trim().isLength({ min: 2 }),
  validate,
], searchController.globalSearch);

module.exports = router;
