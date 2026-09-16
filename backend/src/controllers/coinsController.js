const service = require('../services/coinsService');
const { logActivity } = require('../middleware/auth');

const send = (fn) => async (req, res, next) => {
  try {
    res.json({ success: true, data: await fn(req) });
  } catch (error) {
    if (error.name === 'CoinsTablesUnavailableError') {
      return res.status(503).json({ success: false, message: error.message, code: 'COINS_SCHEMA_UNAVAILABLE' });
    }
    if (error.name === 'CoinsValidationError') {
      return res.status(error.status || 400).json({ success: false, message: error.message, code: 'COINS_VALIDATION_ERROR' });
    }
    if (error.status === 404) {
      return res.status(404).json({ success: false, message: error.message });
    }
    next(error);
  }
};

exports.dashboard = send(() => service.dashboard());
exports.customerAccounts = send((req) => service.accounts('customer', req));
exports.driverAccounts = send((req) => service.accounts('driver', req));
exports.accounts = send((req) => service.accounts(null, req));
exports.accountDetail = send(async (req) => {
  const data = await service.accountDetail(req.params.accountId);
  if (!data) {
    const error = new Error('Coin account not found.');
    error.status = 404;
    throw error;
  }
  return data;
});
exports.accountLedger = send((req) => service.accountLedger(req.params.accountId, req));
exports.ledger = send((req) => service.ledger(req));
exports.rules = send((req) => service.rules(req));
exports.levels = send((req) => service.levels(req));
exports.rewards = send((req) => service.rewards(req));
exports.redemptions = send((req) => service.redemptions(req));
exports.rewardEvents = send((req) => service.rewardEvents(req));
exports.analytics = send(() => service.analytics());
exports.adjustments = send((req) => service.getAdjustments(req));
exports.adjust = async (req, res, next) => {
  try {
    const data = await service.adjust(req.body, req.admin);
    await logActivity(req.admin.id, 'manual_adjustment', 'coin_accounts', req.body.accountId, req);
    res.status(201).json({ success: true, data });
  } catch (error) {
    if (error.name === 'CoinsTablesUnavailableError') {
      return res.status(503).json({ success: false, message: error.message, code: 'COINS_SCHEMA_UNAVAILABLE' });
    }
    if (error.name === 'CoinsValidationError') {
      return res.status(error.status || 400).json({ success: false, message: error.message, code: 'COINS_VALIDATION_ERROR' });
    }
    next(error);
  }
};
exports.fraudFlags = send((req) => service.getFraudFlags(req));
exports.fraudAction = async (req, res, next) => {
  try {
    const data = await service.takeFraudAction(req.params.id, req.body, req.admin);
    await logActivity(req.admin.id, 'fraud_action', 'coin_fraud_flags', req.params.id, req);
    res.json({ success: true, data });
  } catch (error) {
    if (error.name === 'CoinsTablesUnavailableError') {
      return res.status(503).json({ success: false, message: error.message, code: 'COINS_SCHEMA_UNAVAILABLE' });
    }
    if (error.name === 'CoinsValidationError') {
      return res.status(error.status || 400).json({ success: false, message: error.message, code: 'COINS_VALIDATION_ERROR' });
    }
    next(error);
  }
};
exports.matchRewards = send((req) => service.getMatchRewards(req));
exports.toggleRule = async (req, res, next) => {
  try {
    const data = await service.toggleRule(req.params.id, req.body.isEnabled);
    await logActivity(req.admin.id, 'toggle_rule', 'coin_rules', req.params.id, req);
    res.json({ success: true, data });
  } catch (error) {
    if (error.name === 'CoinsTablesUnavailableError') {
      return res.status(503).json({ success: false, message: error.message, code: 'COINS_SCHEMA_UNAVAILABLE' });
    }
    if (error.name === 'CoinsValidationError') {
      return res.status(error.status || 400).json({ success: false, message: error.message, code: 'COINS_VALIDATION_ERROR' });
    }
    next(error);
  }
};

const management = (kind, action) => async (req, res, next) => {
  try {
    const data = await service.createManagementResource(kind, req.body);
    await logActivity(req.admin.id, action, `coin_${kind}`, data?.id, req);
    res.status(201).json({ success: true, data });
  } catch (error) {
    if (error.name === 'CoinsTablesUnavailableError') {
      return res.status(503).json({ success: false, message: error.message, code: 'COINS_SCHEMA_UNAVAILABLE' });
    }
    if (error.name === 'CoinsValidationError') {
      return res.status(error.status || 400).json({ success: false, message: error.message, code: 'COINS_VALIDATION_ERROR' });
    }
    next(error);
  }
};

const updateManagement = (kind, action) => async (req, res, next) => {
  try {
    const data = await service.updateManagementResource(kind, req.params.id, req.body);
    if (!data) return res.status(404).json({ success: false, message: 'Coins resource not found.' });
    await logActivity(req.admin.id, action, `coin_${kind}`, data.id, req);
    res.json({ success: true, data });
  } catch (error) {
    if (error.name === 'CoinsTablesUnavailableError') {
      return res.status(503).json({ success: false, message: error.message, code: 'COINS_SCHEMA_UNAVAILABLE' });
    }
    if (error.name === 'CoinsValidationError') {
      return res.status(error.status || 400).json({ success: false, message: error.message, code: 'COINS_VALIDATION_ERROR' });
    }
    next(error);
  }
};

exports.createLevel = management('levels', 'create');
exports.updateLevel = updateManagement('levels', 'update');
exports.createRule = management('rules', 'create');
exports.updateRule = updateManagement('rules', 'update');
exports.createReward = management('rewards', 'create');
exports.updateReward = updateManagement('rewards', 'update');

exports.updateRedemptionStatus = async (req, res, next) => {
  try {
    const data = await service.updateRedemptionStatus(req.params.id, {
      ...req.body,
      reviewedByType: 'admin',
      reviewedById: String(req.admin.id),
    });
    if (!data) return res.status(404).json({ success: false, message: 'Redemption not found.' });
    await logActivity(req.admin.id, 'status_update', 'coin_redemptions', data.id, req);
    res.json({ success: true, data });
  } catch (error) {
    if (error.name === 'CoinsTablesUnavailableError') {
      return res.status(503).json({ success: false, message: error.message, code: 'COINS_SCHEMA_UNAVAILABLE' });
    }
    if (error.name === 'CoinsValidationError') {
      return res.status(error.status || 400).json({ success: false, message: error.message, code: 'COINS_VALIDATION_ERROR' });
    }
    next(error);
  }
};
