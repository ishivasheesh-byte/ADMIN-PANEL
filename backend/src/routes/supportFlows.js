const router = require('express').Router();
const { param, body, query } = require('express-validator');
const controller = require('../controllers/supportFlowController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(authenticate);
router.get('/nodes', authorizePermission('support.manage_flows'), [query('category').optional().isIn(['PARCEL', 'RIDE', 'PASS', 'COINS', 'SAFETY', 'GENERAL']), validate], controller.list);
router.post('/nodes', authorizePermission('support.manage_flows'), [body('category').isIn(['PARCEL', 'RIDE', 'PASS', 'COINS', 'SAFETY', 'GENERAL']), body('title').trim().notEmpty(), validate], controller.create);
router.post('/nodes/:id/options', authorizePermission('support.manage_flows'), [param('id').notEmpty(), body('label').trim().notEmpty(), validate], controller.addOption);
router.put('/nodes/:id', authorizePermission('support.manage_flows'), [param('id').notEmpty(), body('category').isIn(['PARCEL', 'RIDE', 'PASS', 'COINS', 'SAFETY', 'GENERAL']), body('title').trim().notEmpty(), validate], controller.update);
router.delete('/nodes/:id', authorizePermission('support.manage_flows'), [param('id').notEmpty(), validate], controller.remove);
router.delete('/options/:id', authorizePermission('support.manage_flows'), [param('id').notEmpty(), validate], controller.deleteOption);
router.post('/publish', authorizePermission('support.manage_flows'), controller.publish);

module.exports = router;
