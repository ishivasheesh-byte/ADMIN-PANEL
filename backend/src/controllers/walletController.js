const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse, generateTransactionId } = require('../utils/helpers');
const goBackendClient = require('../services/goBackend/client');

const TX_SELECT = `
  t.id,
  t.customer_phone AS "customerPhone",
  t.type,
  t.amount,
  t.balance_after AS "balanceAfter",
  t.description,
  COALESCE(t.razorpay_payment_id, 'TXN-' || t.id) AS "transactionId",
  t.status,
  t.created_at AS "createdAt",
  u.id AS "customerId",
  u.full_name AS "customerName",
  u.email AS "customerEmail"
`;

const TX_FROM = `
  FROM customer_wallet_transactions t
  LEFT JOIN users u ON u.phone = t.customer_phone
`;

function buildTxRow(row) {
  if (!row) return row;
  return { ...row, customer: { id: row.customerId, name: row.customerName, email: row.customerEmail, phone: row.customerPhone } };
}

exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { type } = req.query;

    const where = ['1=1'];
    const params = [];
    if (type) { params.push(type); where.push(`t.type = $${params.length}`); }

    const [data, countRes] = await Promise.all([
      query(`SELECT ${TX_SELECT} ${TX_FROM} WHERE ${where.join(' AND ')} ORDER BY t.created_at DESC LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${TX_FROM} WHERE ${where.join(' AND ')}`, params),
    ]);

    res.json({ success: true, data: data.rows.map(buildTxRow), pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT COALESCE(SUM(balance), 0)::float8 FROM customer_wallets) AS "totalBalance",
        (SELECT COALESCE(SUM(amount), 0)::float8 FROM customer_wallet_transactions
          WHERE status = 'completed' AND type IN ('credit','topup') AND created_at >= date_trunc('day', NOW())) AS "topupsToday",
        (SELECT COALESCE(SUM(amount), 0)::float8 FROM customer_wallet_transactions
          WHERE status = 'completed' AND type IN ('debit','withdrawal') AND created_at >= date_trunc('day', NOW())) AS "withdrawalsToday",
        (SELECT count(*)::int FROM customer_wallet_transactions WHERE status = 'pending') AS "pendingCredits"
    `);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

exports.getByCustomer = async (req, res, next) => {
  try {
    const customer = await q1(`SELECT phone FROM users WHERE id = $1`, [req.params.customerId]);
    if (!customer) throw new AppError('Customer not found.', 404);

    const [wallet, txRows] = await Promise.all([
      q1(`SELECT * FROM customer_wallets WHERE customer_phone = $1`, [customer.phone]),
      query(`SELECT id, type, amount, balance_after AS "balanceAfter", description, status, razorpay_payment_id AS "razorpayPaymentId", created_at AS "createdAt" FROM customer_wallet_transactions WHERE customer_phone = $1 ORDER BY created_at DESC LIMIT 20`, [customer.phone]),
    ]);

    if (!wallet) throw new AppError('Wallet not found.', 404);
    res.json({ success: true, data: { ...wallet, transactions: txRows.rows } });
  } catch (error) {
    next(error);
  }
};

exports.topUp = async (req, res, next) => {
  try {
    const { customerId, amount, method } = req.body;

    const customer = await q1(`SELECT id, phone FROM users WHERE id = $1`, [customerId]);
    if (!customer) throw new AppError('Customer not found.', 404);

    const txRef = generateTransactionId();
    const goRes = await goBackendClient.creditCustomerWallet({
      customerId: Number(customer.id),
      phone: customer.phone,
      amount: parseFloat(amount),
      reason: `Wallet top-up via ${method || 'admin'}`,
      paymentId: txRef,
    });

    const resultData = goRes?.data || {};

    await prisma.payment.create({
      data: {
        transactionId: String(resultData.transactionId || txRef),
        customerId: String(customerId),
        type: 'wallet_topup',
        amount: parseFloat(amount),
        fee: 0,
        netAmount: parseFloat(amount),
        method: method || 'platform',
        status: 'completed',
        description: 'Wallet top-up',
      },
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Wallet topped up',
      data: {
        id: resultData.transactionId || txRef,
        type: 'credit',
        amount: parseFloat(amount),
        balanceAfter: resultData.balanceAfter,
        description: `Wallet top-up via ${method || 'admin'}`,
        razorpayPaymentId: txRef,
        status: 'completed',
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.withdraw = async (req, res, next) => {
  try {
    const { customerId, amount } = req.body;

    const customer = await q1(`SELECT id, phone FROM users WHERE id = $1`, [customerId]);
    if (!customer) throw new AppError('Customer not found.', 404);

    const goRes = await goBackendClient.debitCustomerWallet({
      customerId: Number(customer.id),
      phone: customer.phone,
      amount: parseFloat(amount),
      reason: 'Wallet withdrawal',
    });

    const resultData = goRes?.data || {};

    res.json({
      success: true,
      message: 'Withdrawal processed',
      data: {
        id: resultData.transactionId,
        type: 'debit',
        amount: parseFloat(amount),
        balanceAfter: resultData.balanceAfter,
        description: 'Wallet withdrawal',
        status: 'completed',
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
};

