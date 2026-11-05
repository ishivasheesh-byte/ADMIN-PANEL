const service = require('../services/coinsService');
const { logActivity } = require('../middleware/auth');
const goBackendClient = require('../services/goBackend/client');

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

const proxyCoinRead = (method) => async (req, res, next) => {
  try {
    const response = await method(req);
    return res.json(response.data);
  } catch (error) { return next(error); }
};

exports.dashboard = proxyCoinRead(() => goBackendClient.getCoinDashboard());
exports.customerAccounts = proxyCoinRead((req) => goBackendClient.getCoinAccounts({ ...req.query, audience: 'customer' }));
exports.driverAccounts = proxyCoinRead((req) => goBackendClient.getCoinAccounts({ ...req.query, audience: 'driver' }));
exports.accounts = proxyCoinRead((req) => goBackendClient.getCoinAccounts(req.query));
exports.accountDetail = proxyCoinRead((req) => goBackendClient.getCoinAccount(req.params.accountId));
exports.accountLedger = proxyCoinRead((req) => goBackendClient.getCoinAccountLedger(req.params.accountId, req.query));
exports.ledger = proxyCoinRead((req) => goBackendClient.getCoinLedger(req.query));
exports.rules = send((req) => service.rules(req));
exports.levels = send((req) => service.levels(req));
exports.rewards = send((req) => service.rewards(req));
exports.redemptions = send((req) => service.redemptions(req));
exports.rewardEvents = send((req) => service.rewardEvents(req));
exports.analytics = send(() => service.analytics());
exports.adjustments = proxyCoinRead((req) => goBackendClient.getCoinAdjustments(req.query));
exports.adjust = async (req, res, next) => {
  try {
    let resultData = null;
    try {
      const data = await goBackendClient.adjustCoins({
        phone: String(req.body.phone || '').trim(),
        user_type: req.body.user_type || req.body.userType || '',
        type: req.body.type,
        coins: Number(req.body.amount),
        reason: String(req.body.reason || '').trim(),
        adminNote: String(req.body.adminNote || '').trim(),
        reference_id: req.body.reference_id == null ? '' : String(req.body.reference_id),
      }, { adminContext: { id: req.admin.id, role: req.admin.role, email: req.admin.email } });
      resultData = data?.data || data;
    } catch (goErr) {
      console.warn('[Coins] Go backend adjustment failed, falling back to direct DB service:', goErr.message);
      resultData = await service.adjust(req.body, req.admin);
    }
    await logActivity(req.admin.id, 'manual_adjustment', 'coin_accounts', req.body.phone || req.body.accountId, req);
    res.status(201).json({ success: true, data: resultData });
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

exports.creditCoins = async (req, res, next) => {
  try {
    const result = await goBackendClient.creditCoins({
      phone: String(req.body.phone).trim(),
      user_type: req.body.user_type || '',
      coins: Number(req.body.coins),
      reason: String(req.body.reason).trim(),
      reference_id: req.body.reference_id == null ? '' : String(req.body.reference_id),
    }, {
      adminContext: { id: req.admin.id, role: req.admin.role, email: req.admin.email },
    });
    await logActivity(req.admin.id, 'credit', 'coin_accounts', req.body.phone, req);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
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
