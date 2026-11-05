const goBackendClient = require('../services/goBackend/client');

function goOptions(req) {
  return {
    adminContext: {
      id: req.admin.id,
      role: req.admin.role,
      email: req.admin.email,
    },
  };
}

function sendGoError(res, error) {
  const status = Number.isInteger(error.status) ? error.status : 502;
  return res.status(status).json({
    success: false,
    message: error.message || 'Go chat API request failed.',
    ...(error.code && { code: error.code }),
    ...(error.requestId && { requestId: error.requestId }),
  });
}

exports.getConversations = async (req, res) => {
  try {
    return res.json(await goBackendClient.getChatConversations(goOptions(req)));
  } catch (error) {
    return sendGoError(res, error);
  }
};

exports.getHistory = async (req, res) => {
  try {
    return res.json(await goBackendClient.getChatHistory(req.params.id, goOptions(req)));
  } catch (error) {
    return sendGoError(res, error);
  }
};

exports.assignConversation = async (req, res) => {
  try {
    return res.json(await goBackendClient.assignChatConversation(req.params.id, goOptions(req)));
  } catch (error) {
    return sendGoError(res, error);
  }
};

exports.sendMessage = async (req, res) => {
  const message = req.body?.message;
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ success: false, message: 'Message is required.' });
  }

  try {
    return res.json(await goBackendClient.sendChatMessage(req.params.id, message.trim(), goOptions(req)));
  } catch (error) {
    return sendGoError(res, error);
  }
};

exports.closeConversation = async (req, res) => {
  try {
    return res.json(await goBackendClient.closeChatConversation(req.params.id, goOptions(req)));
  } catch (error) {
    return sendGoError(res, error);
  }
};
