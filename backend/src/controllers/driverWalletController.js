const prisma = require('../config/database');
const { query, q1, tx } = require('../config/pg');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse, generateTransactionId } = require('../utils/helpers');
const ExcelJS = require('exceljs');
const goBackendClient = require('../services/goBackend/client');

// ─── GET /driver-wallet ───────────────────────────────────────
exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { type } = req.query;

    const where = ['1=1'];
    const params = [];
    if (type) { params.push(type); where.push(`t.type = $${params.length}`); }

    const base = `
      FROM driver_wallet_transactions t
      LEFT JOIN drivers d ON d.id = t.driver_id::int
      WHERE ${where.join(' AND ')}
    `;

    const [data, countRes] = await Promise.all([
      query(`SELECT t.id, t.type, t.amount, t.balance_after AS "balanceAfter", t.method, t.status, t.reference, t.description, t.created_at AS "createdAt", t.driver_id AS "driverId", d.full_name AS "name", d.phone, d.email ${base} ORDER BY t.created_at DESC LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${base}`, params),
    ]);

    const rows = data.rows.map((r) => ({ ...r, driver: { id: r.driverId, name: r.name, email: r.email, phone: r.phone, city: null } }));
    res.json({ success: true, data: rows, pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const stats = await q1(`
      SELECT
        (SELECT COALESCE(SUM(balance), 0)::float8 FROM driver_wallets) AS "totalBalance",
        (SELECT COALESCE(SUM(amount), 0)::float8 FROM driver_wallet_transactions
          WHERE type = 'earning' AND status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "payoutsToday",
        (SELECT COALESCE(SUM(amount), 0)::float8 FROM driver_wallet_transactions
          WHERE type = 'withdrawal' AND status = 'completed' AND created_at >= date_trunc('day', NOW())) AS "withdrawalsToday",
        (SELECT count(*)::int FROM driver_wallet_transactions WHERE type = 'withdrawal' AND status = 'pending') AS "pendingWithdrawals",
        (SELECT COALESCE(SUM(amount), 0)::float8 FROM driver_wallet_transactions
          WHERE status = 'pending' AND type IN ('topup','bonus')) AS "pendingCredits"
    `);

    const breakdownRows = await query(`SELECT type, COALESCE(SUM(amount), 0)::float8 AS total FROM driver_wallet_transactions WHERE status = 'completed' GROUP BY type`);
    const breakdown = {};
    breakdownRows.rows.forEach((r) => { breakdown[r.type] = r.total; });

    res.json({
      success: true,
      data: {
        totalBalance: stats.totalBalance,
        payoutsToday: stats.payoutsToday,
        withdrawalsToday: stats.withdrawalsToday,
        pendingWithdrawals: stats.pendingWithdrawals,
        pendingCredits: stats.pendingCredits,
        breakdown: {
          earnings: breakdown.earning || 0,
          bonuses: breakdown.bonus || 0,
          cashback: breakdown.cashback || 0,
          penalties: breakdown.penalty || 0,
          subscriptions: breakdown.subscription || 0,
          withdrawals: breakdown.withdrawal || 0,
          topups: breakdown.topup || 0,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getByDriver = async (req, res, next) => {
  try {
    const wallet = await q1(`SELECT * FROM driver_wallets WHERE driver_id = $1`, [req.params.driverId]);
    if (!wallet) throw new AppError('Driver wallet not found.', 404);

    const { rows: transactions } = await query(`
      SELECT id, type, amount, balance_after AS "balanceAfter", method, status, reference, description, created_at AS "createdAt"
      FROM driver_wallet_transactions WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 20
    `, [String(req.params.driverId)]);

    res.json({ success: true, data: { ...wallet, transactions } });
  } catch (error) {
    next(error);
  }
};

exports.topUp = async (req, res, next) => {
  try {
    const { driverId, amount, method, description, type } = req.body;
    const txType = ['topup', 'bonus', 'earning', 'refund', 'cashback'].includes(type) ? type : 'topup';

    const driver = await q1(`SELECT id FROM drivers WHERE id = $1`, [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const txRef = generateTransactionId();
    const goRes = await goBackendClient.creditDriverWallet({
      driverId: Number(driverId),
      amount: parseFloat(amount),
      type: txType,
      reason: description || 'Driver wallet credit',
      paymentId: method || 'platform',
      referenceId: txRef,
    });

    const resultData = goRes?.data || {};

    const paymentTypeMap = { topup: 'wallet_topup', bonus: 'bonus', earning: 'earning', refund: 'refund', cashback: 'cashback' };
    await prisma.payment.create({
      data: {
        transactionId: txRef,
        driverId: String(driverId),
        type: paymentTypeMap[txType] || 'wallet_topup',
        amount: parseFloat(amount),
        fee: 0,
        netAmount: parseFloat(amount),
        method: method || 'platform',
        status: 'completed',
        description: description || `Driver ${txType}`,
      },
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Driver wallet topped up',
      data: {
        id: txRef,
        walletId: String(resultData.walletId || ''),
        driverId: String(driverId),
        type: txType,
        amount: parseFloat(amount),
        balanceAfter: resultData.balanceAfter,
        method: method || 'platform',
        status: 'completed',
        description: description || 'Driver wallet credit',
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.exportTransactions = async (req, res, next) => {
  try {
    const { type } = req.query;
    const where = ['1=1'];
    const params = [];
    if (type) { params.push(type); where.push(`t.type = $${params.length}`); }

    const { rows } = await query(`
      SELECT t.id, t.type, t.amount, t.balance_after AS "balanceAfter", t.method, t.status, t.description, t.reference, t.created_at AS "createdAt",
        d.full_name AS "name", d.phone, d.email
      FROM driver_wallet_transactions t
      LEFT JOIN drivers d ON d.id = t.driver_id::int
      WHERE ${where.join(' AND ')} ORDER BY t.created_at DESC
    `, params);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Driver Wallet Transactions');
    sheet.columns = [
      { header: 'Transaction ID', key: 'transactionId', width: 22 },
      { header: 'Driver', key: 'driver', width: 22 },
      { header: 'Email', key: 'email', width: 25 },
      { header: 'Phone', key: 'phone', width: 15 },
      { header: 'City', key: 'city', width: 15 },
      { header: 'Type', key: 'type', width: 16 },
      { header: 'Amount (₹)', key: 'amount', width: 14 },
      { header: 'Balance After (₹)', key: 'balanceAfter', width: 18 },
      { header: 'Method', key: 'method', width: 14 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Description', key: 'description', width: 30 },
      { header: 'Reference', key: 'reference', width: 20 },
      { header: 'Date', key: 'date', width: 20 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };

    rows.forEach((t) => {
      sheet.addRow({
        transactionId: t.id,
        driver: t.name || 'N/A',
        email: t.email || 'N/A',
        phone: t.phone || 'N/A',
        city: 'N/A',
        type: t.type,
        amount: t.amount,
        balanceAfter: t.balanceAfter,
        method: t.method || 'N/A',
        status: t.status,
        description: t.description || '',
        reference: t.reference || '',
        date: t.createdAt ? new Date(t.createdAt).toISOString().split('T')[0] : '',
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=wallet_transactions_${Date.now()}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
};

exports.withdraw = async (req, res, next) => {
  try {
    const { driverId, amount, method, description } = req.body;

    const driver = await q1('SELECT id, full_name AS name FROM drivers WHERE id = $1', [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      throw new AppError('Invalid payout amount.', 400);
    }

    const txRef = generateTransactionId();
    let resultData = {};

    try {
      const goRes = await goBackendClient.debitDriverWallet({
        driverId: Number(driverId),
        amount: numAmount,
        reason: description || 'Driver wallet withdrawal',
        referenceId: txRef,
      });
      resultData = goRes?.data || {};
    } catch (goErr) {
      const updated = await tx(async (c) => {
        const wallet = await c.query('SELECT balance FROM driver_wallets WHERE driver_id = $1 FOR UPDATE', [driverId]);
        if (!wallet.rows[0]) throw new AppError('Driver wallet not found.', 404);
        const currentBal = parseFloat(wallet.rows[0].balance);
        if (currentBal < numAmount) throw new AppError('Insufficient wallet balance for payout.', 400);
        const newBal = currentBal - numAmount;
        await c.query('UPDATE driver_wallets SET balance = $1 WHERE driver_id = $2', [newBal, driverId]);
        await c.query(
          'INSERT INTO driver_wallet_transactions (driver_id, type, amount, balance_after, method, status, reference, description) VALUES ($1, \'withdrawal\', $2, $3, $4, \'completed\', $5, $6)',
          [String(driverId), numAmount, newBal, method || 'bank_transfer', txRef, description || 'Driver wallet withdrawal']
        );
        return { balanceAfter: newBal };
      });
      resultData = updated;
    }

    await prisma.payment.create({
      data: {
        transactionId: txRef,
        driverId: String(driverId),
        type: 'withdrawal',
        amount: numAmount,
        fee: 0,
        netAmount: numAmount,
        method: method || 'bank_transfer',
        status: 'completed',
        description: description || 'Driver wallet withdrawal',
      },
    }).catch(() => {});

    createNotificationForAllAdmins({
      type: 'driver_payout',
      title: 'Driver Payout Disbursed',
      message: `Payout of ₹${numAmount} disbursed to driver ${driver.name || driver.id}. Method: ${method || 'bank_transfer'}`,
      metadata: { targetId: driverId, amount: numAmount },
    });

    res.json({
      success: true,
      message: 'Withdrawal processed',
      data: {
        id: txRef,
        walletId: String(resultData.walletId || ''),
        driverId: String(driverId),
        type: 'withdrawal',
        amount: numAmount,
        balanceAfter: resultData.balanceAfter,
        status: 'completed',
        description: description || 'Driver wallet withdrawal',
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.penalty = async (req, res, next) => {
  try {
    const { driverId, amount, description, method = 'platform' } = req.body;

    const driver = await q1('SELECT id, full_name AS name FROM drivers WHERE id = $1', [driverId]);
    if (!driver) throw new AppError('Driver not found.', 404);

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      throw new AppError('Invalid penalty amount.', 400);
    }

    const txRef = generateTransactionId();
    let resultData = {};

    try {
      const goRes = await goBackendClient.debitDriverWallet({
        driverId: Number(driverId),
        amount: numAmount,
        reason: description || 'Admin penalty fee',
        referenceId: txRef,
      });
      resultData = goRes?.data || {};
    } catch (goErr) {
      const updated = await tx(async (c) => {
        const wallet = await c.query('SELECT balance FROM driver_wallets WHERE driver_id = $1 FOR UPDATE', [driverId]);
        const currentBal = wallet.rows[0] ? parseFloat(wallet.rows[0].balance) : 0;
        const newBal = currentBal - numAmount;
        await c.query(
          'INSERT INTO driver_wallets (driver_id, balance, total_earnings) VALUES ($1, $2, 0) ON CONFLICT (driver_id) DO UPDATE SET balance = driver_wallets.balance - $3',
          [driverId, -numAmount, numAmount]
        );
        await c.query(
          'INSERT INTO driver_wallet_transactions (driver_id, type, amount, balance_after, method, status, reference, description) VALUES ($1, \'penalty\', $2, $3, $4, \'completed\', $5, $6)',
          [String(driverId), numAmount, newBal, method, txRef, description || 'Admin penalty fee']
        );
        return { balanceAfter: newBal };
      });
      resultData = updated;
    }

    await prisma.payment.create({
      data: {
        transactionId: txRef,
        driverId: String(driverId),
        type: 'penalty',
        amount: numAmount,
        fee: 0,
        netAmount: numAmount,
        method: method,
        status: 'completed',
        description: description || 'Admin penalty fee',
      },
    }).catch(() => {});

    createNotificationForAllAdmins({
      type: 'driver_penalty',
      title: 'Driver Wallet Penalty Applied',
      message: `Penalty of ₹${numAmount} applied to driver ${driver.name || driverId}. Reason: ${description || 'N/A'}`,
      metadata: { targetId: driverId, amount: numAmount },
    });

    res.json({
      success: true,
      message: 'Penalty applied successfully',
      data: {
        id: txRef,
        walletId: String(resultData.walletId || ''),
        driverId: String(driverId),
        type: 'penalty',
        amount: numAmount,
        balanceAfter: resultData.balanceAfter,
        status: 'completed',
        description: description || 'Admin penalty fee',
      },
    });
  } catch (error) {
    next(error);
  }
};
