const router = require('express').Router();
const { authenticate, authorizePermission } = require('../middleware/auth');
const supportController = require('../controllers/supportController');
const ticketRoutes = require('./support');

router.get('/stats', authenticate, authorizePermission('support.read'), supportController.getStats);
router.get('/assignees', authenticate, authorizePermission('support.assign'), supportController.getAssignees);
router.use('/tickets', ticketRoutes);

module.exports = router;
