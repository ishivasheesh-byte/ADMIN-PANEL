const router = require('express').Router();
const { param, body } = require('express-validator');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');
const chatController = require('../controllers/chatController');

router.use(authenticate);

router.get('/conversations', authorizePermission('support.read'), chatController.getConversations);
router.get('/:id/history', authorizePermission('support.read'), [param('id').isUUID(), validate], chatController.getHistory);
router.post('/:id/assign', authorizePermission('support.update'), [param('id').isUUID(), validate], chatController.assignConversation);
router.post('/:id/message', authorizePermission('support.reply'), [
  param('id').isUUID(),
  body('message').isString().trim().notEmpty().withMessage('Message is required.'),
  validate,
], chatController.sendMessage);
router.post('/:id/close', authorizePermission('support.update'), [param('id').isUUID(), validate], chatController.closeConversation);

module.exports = router;
