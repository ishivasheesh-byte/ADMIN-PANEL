const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse, generateTransactionId } = require('../utils/helpers');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');
const ExcelJS = require('exceljs');

const PAYMENT_SELECT = `
  p.id,
  p.transaction_id AS "transactionId",
  p.ride_id AS "rideId",
  p.customer_id AS "customerId",
  p.driver_id AS "driverId",
  p.type,
  p.amount,
  p.fee,
  p.net_amount AS "netAmount",
  p.method,
  p.status,
  p.description,
  p.metadata,
  p.created_at AS "createdAt",
  p.updated_at AS "updatedAt",
  c.full_name AS "customerName",
  c.email AS "customerEmail",
  d.full_name AS "driverName",
  CONCAT('RK-', LPAD(rd.id::text, 4, '0')) AS "rideNumber"
`;

function buildPaymentRows(rows) {
  return rows.map((r) => {
    const payment = {
      id: r.id,
      transactionId: r.transactionId,
      rideId: r.rideId,
      customerId: r.customerId,
      driverId: r.driverId,
      type: r.type,
      amount: r.amount,
      fee: r.fee,
      netAmount: r.netAmount,
      method: r.method,
      status: r.status,
      description: r.description,
      metadata: r.metadata,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      customer: r.customerId ? { id: r.customerId, name: r.customerName, email: r.customerEmail } : null,
      driver: r.driverId ? { id: r.driverId, name: r.driverName } : null,
      ride: r.rideId ? { id: r.rideId, rideNumber: r.rideNumber } : null,
    };
    return payment;
  });
}

function buildPaymentWhere(queryParams) {
  const { type, status, dateFrom, dateTo } = queryParams;
  const where = ['1=1'];
  const params = [];
  if (type) { params.push(type); where.push(`p.type = $${params.length}`); }
  if (status) { params.push(status); where.push(`p.status = $${params.length}`); }
  if (dateFrom) { params.push(new Date(dateFrom)); where.push(`p.created_at >= $${params.length}`); }
  if (dateTo) { params.push(new Date(dateTo + 'T23:59:59.000Z')); where.push(`p.created_at <= $${params.length}`); }
  return { where, params };
}

const PAYMENT_BASE = `
  FROM payments p
  LEFT JOIN users c ON c.id::text = p.customer_id
  LEFT JOIN drivers d ON d.id::text = p.driver_id
  LEFT JOIN rides rd ON rd.id::text = p.ride_id
`;

exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { where, params } = buildPaymentWhere(req.query);

    const [data, countRes] = await Promise.all([
      query(`SELECT ${PAYMENT_SELECT} ${PAYMENT_BASE} WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC LIMIT ${limit} OFFSET ${skip}`, params),
      query(`SELECT count(*)::int AS total ${PAYMENT_BASE} WHERE ${where.join(' AND ')}`, params),
    ]);

    res.json({ success: true, data: buildPaymentRows(data.rows), pagination: formatPaginationResponse(countRes.rows[0].total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [revenue, totalCompletedRevenue, pendingPayouts, completedTx, refunds, pendingCount] = await Promise.all([
      prisma.payment.aggregate({
        where: { status: 'completed', createdAt: { gte: today } },
        _sum: { netAmount: true },
      }),
      prisma.payment.aggregate({
        where: { status: 'completed' },
        _sum: { netAmount: true },
      }),
      prisma.payment.aggregate({
        where: { type: 'withdrawal', status: 'pending' },
        _sum: { amount: true },
      }),
      prisma.payment.count({
        where: { status: 'completed', createdAt: { gte: today } },
      }),
      prisma.payment.aggregate({
        where: { type: 'refund', createdAt: { gte: today } },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.payment.count({
        where: { status: 'pending' },
      }),
    ]);

    res.json({
      success: true,
      data: {
        todayRevenue: revenue._sum.netAmount || 0,
        completedRevenue: totalCompletedRevenue._sum.netAmount || 0,
        pendingPayouts: pendingPayouts._sum.amount || 0,
        completedTransactions: completedTx,
        refundsCount: refunds._count,
        refundsAmount: refunds._sum.amount || 0,
        pendingCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const payment = await q1(`SELECT ${PAYMENT_SELECT} ${PAYMENT_BASE} WHERE p.id = $1`, [req.params.id]);

    if (!payment) throw new AppError('Payment not found.', 404);
    res.json({ success: true, data: buildPaymentRows([payment])[0] });
  } catch (error) {
    next(error);
  }
};

exports.exportPayments = async (req, res, next) => {
  try {
    const { where, params } = buildPaymentWhere(req.query);

    const { rows } = await query(`SELECT ${PAYMENT_SELECT} ${PAYMENT_BASE} WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC`, params);

    if (req.query.format === 'json') {
      return res.json({ success: true, data: buildPaymentRows(rows), count: rows.length });
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Payments');

    sheet.columns = [
      { header: 'Transaction ID', key: 'transactionId', width: 25 },
      { header: 'Ride Number', key: 'rideNumber', width: 18 },
      { header: 'Customer', key: 'customer', width: 25 },
      { header: 'Driver', key: 'driver', width: 20 },
      { header: 'Type', key: 'type', width: 18 },
      { header: 'Amount (₹)', key: 'amount', width: 15 },
      { header: 'Fee (₹)', key: 'fee', width: 12 },
      { header: 'Net Amount (₹)', key: 'netAmount', width: 15 },
      { header: 'Method', key: 'method', width: 12 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Date', key: 'date', width: 20 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };

    const paymentRows = buildPaymentRows(rows);
    paymentRows.forEach((p) => {
      sheet.addRow({
        transactionId: p.transactionId,
        rideNumber: p.ride?.rideNumber || 'N/A',
        customer: p.customer?.name || 'N/A',
        driver: p.driver?.name || 'N/A',
        type: p.type,
        amount: p.amount,
        fee: p.fee,
        netAmount: p.netAmount,
        method: p.method,
        status: p.status,
        date: p.createdAt.toISOString().split('T')[0],
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=payments_export_${Date.now()}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
};

exports.refund = async (req, res, next) => {
  try {
    const original = await prisma.payment.findUnique({ where: { id: req.params.id } });
    if (!original) throw new AppError('Payment not found.', 404);
    if (original.status === 'refunded') throw new AppError('Payment already refunded.', 400);

    const refund = await prisma.$transaction([
      prisma.payment.update({ where: { id: req.params.id }, data: { status: 'refunded' } }),
      prisma.payment.create({
        data: {
          transactionId: generateTransactionId(),
          rideId: original.rideId,
          customerId: original.customerId,
          type: 'refund',
          amount: original.amount,
          fee: 0,
          netAmount: original.amount,
          method: original.method,
          status: 'completed',
          description: `Refund for ${original.transactionId}`,
        },
      }),
    ]);

    createNotificationForAllAdmins({
      type: 'payment_refunded',
      title: 'Refund Processed',
      message: `₹${original.amount} refunded for ${original.transactionId}`,
      metadata: { targetId: original.id },
    });

    res.json({ success: true, message: 'Refund processed', data: refund[1] });
  } catch (error) {
    next(error);
  }
};
