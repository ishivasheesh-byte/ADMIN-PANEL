const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse, buildSearchFilter, generateTicketNumber } = require('../utils/helpers');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');

exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { status, priority, search, assigned } = req.query;

    const where = {
      ...(status && { status }),
      ...(priority && { priority }),
      ...(search ? {
        OR: [
          { ticketNumber: { contains: search, mode: 'insensitive' } },
          { subject: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      } : {}),
    };

    if (assigned === 'me') {
      where.assignedToId = req.admin.id;
    } else if (assigned === 'none') {
      where.assignedToId = null;
    }

    const [tickets, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          assignedTo: { select: { id: true, name: true } },
          _count: { select: { responses: true } },
        },
      }),
      prisma.supportTicket.count({ where }),
    ]);

    const ticketIds = tickets.map((t) => t.id);
    const nameMap = new Map();
    if (ticketIds.length) {
      const { rows } = await query(`
        SELECT t.id AS "ticketId",
          (SELECT full_name FROM users u WHERE u.id::text = t.customer_id) AS "customerName",
          (SELECT phone FROM users u WHERE u.id::text = t.customer_id) AS "customerPhone",
          (SELECT full_name FROM drivers d WHERE d.id::text = t.driver_id) AS "driverName",
          (SELECT phone FROM drivers d WHERE d.id::text = t.driver_id) AS "driverPhone"
        FROM support_tickets t
        WHERE t.id = ANY($1::text[])
      `, [ticketIds]);
      rows.forEach((r) => nameMap.set(r.ticketId, r));
    }

    const formatted = tickets.map((t) => {
      const n = nameMap.get(t.id) || {};
      const person = t.customerType === 'driver'
        ? { id: t.driverId, name: n.driverName, phone: n.driverPhone }
        : { id: t.customerId, name: n.customerName, phone: n.customerPhone };
      return {
        ...t,
        responseCount: t._count.responses,
        _count: undefined,
        customerName: person.name || 'Unknown',
        customerType: t.customerType,
      };
    });

    res.json({ success: true, data: formatted, pagination: formatPaginationResponse(total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const [open, inProgress, resolvedToday, totalResolved, totalClosed, totalTickets, highPriorityOpen] = await Promise.all([
      prisma.supportTicket.count({ where: { status: 'open' } }),
      prisma.supportTicket.count({ where: { status: 'in_progress' } }),
      prisma.supportTicket.count({
        where: {
          status: 'resolved',
          resolvedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
      prisma.supportTicket.count({ where: { status: 'resolved' } }),
      prisma.supportTicket.count({ where: { status: { in: ['resolved', 'closed'] } } }),
      prisma.supportTicket.count(),
      prisma.supportTicket.count({ where: { priority: 'high', status: { in: ['open', 'in_progress'] } } }),
    ]);

    let avgResponseTime = 'N/A';
    if (totalResolved > 0) {
      const resolvedTickets = await prisma.supportTicket.findMany({
        where: { status: 'resolved', resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
      });
      if (resolvedTickets.length > 0) {
        const totalMs = resolvedTickets.reduce((sum, t) => sum + (new Date(t.resolvedAt) - new Date(t.createdAt)), 0);
        const avgMs = totalMs / resolvedTickets.length;
        const avgMins = Math.round(avgMs / 60000);
        if (avgMins < 60) avgResponseTime = `${avgMins}m`;
        else if (avgMins < 1440) avgResponseTime = `${(avgMins / 60).toFixed(1)}h`;
        else avgResponseTime = `${(avgMins / 1440).toFixed(1)}d`;
      }
    }

    const resolutionRate = totalClosed > 0 ? Math.round((totalResolved / totalClosed) * 1000) / 10 : 0;

    res.json({
      success: true,
      data: {
        openTickets: open,
        inProgressTickets: inProgress,
        totalOpen: open + inProgress,
        resolvedToday,
        avgResponseTime,
        resolutionRate,
        criticalIssues: highPriorityOpen,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.id },
      include: {
        assignedTo: { select: { id: true, name: true, email: true } },
        responses: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!ticket) throw new AppError('Ticket not found.', 404);

    const info = await q1(`
      SELECT
        (SELECT full_name FROM users u WHERE u.id::text = $1) AS "customerName",
        (SELECT phone FROM users u WHERE u.id::text = $1) AS "customerPhone",
        (SELECT full_name FROM drivers d WHERE d.id::text = $2) AS "driverName",
        (SELECT phone FROM drivers d WHERE d.id::text = $2) AS "driverPhone"
    `, [ticket.customerId || '', ticket.driverId || '']);

    ticket.customer = ticket.customerId
      ? { id: ticket.customerId, name: info.customerName, email: null, phone: info.customerPhone }
      : null;
    ticket.driver = ticket.driverId
      ? { id: ticket.driverId, name: info.driverName, email: null, phone: info.driverPhone }
      : null;

    res.json({ success: true, data: ticket });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { subject, description, category, priority, customerType, customerId, driverId, rideId } = req.body;

    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNumber: generateTicketNumber(),
        subject,
        description,
        category,
        priority: priority || 'medium',
        customerType,
        customerId: customerId || null,
        driverId: driverId || null,
        rideId: rideId || null,
        status: 'open',
      },
    });

    createNotificationForAllAdmins({
      type: 'customer_complaint',
      title: 'New Support Ticket',
      message: `#${ticket.ticketNumber}: ${subject}`,
      metadata: { targetId: ticket.id },
    });

    res.status(201).json({ success: true, message: 'Ticket created', data: ticket });
  } catch (error) {
    next(error);
  }
};

exports.assign = async (req, res, next) => {
  try {
    const ticket = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: { assignedToId: req.body.adminId, status: 'in_progress' },
    });
    res.json({ success: true, message: 'Ticket assigned', data: ticket });
  } catch (error) {
    next(error);
  }
};

exports.assignBatch = async (req, res, next) => {
  try {
    const { ticketIds, adminId } = req.body;
    if (!Array.isArray(ticketIds) || ticketIds.length === 0) {
      throw new AppError('ticketIds must be a non-empty array.', 400);
    }
    const result = await prisma.supportTicket.updateMany({
      where: { id: { in: ticketIds } },
      data: { assignedToId: adminId, status: 'in_progress' },
    });
    res.json({ success: true, message: `${result.count} ticket(s) assigned`, data: { updated: result.count } });
  } catch (error) {
    next(error);
  }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const data = { status };

    if (status === 'resolved') data.resolvedAt = new Date();
    if (status === 'closed') data.closedAt = new Date();

    const ticket = await prisma.supportTicket.update({ where: { id: req.params.id }, data });
    res.json({ success: true, message: 'Status updated', data: ticket });
  } catch (error) {
    next(error);
  }
};

exports.respond = async (req, res, next) => {
  try {
    const { message } = req.body;

    const response = await prisma.ticketResponse.create({
      data: {
        ticketId: req.params.id,
        senderType: 'admin',
        senderId: req.admin.id,
        message,
      },
    });

    res.status(201).json({ success: true, message: 'Response added', data: response });
  } catch (error) {
    next(error);
  }
};
