const prisma = require('../config/database');
const { query, q1 } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse, generateTicketNumber } = require('../utils/helpers');
const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');
const { logActivity } = require('../middleware/auth');

const SUPPORT_AGENT_ROLE = 'support_executive';

function isSupportAgent(admin) {
  return admin?.role === SUPPORT_AGENT_ROLE;
}

function ticketScope(admin, assigned) {
  if (!isSupportAgent(admin)) return {};
  if (assigned === 'me') return { assignedToId: admin.id };
  if (assigned === 'none') return { assignedToId: null };
  return { OR: [{ assignedToId: admin.id }, { assignedToId: null }] };
}

function assertTicketVisibleToAgent(ticket, admin, { mustBeAssigned = false } = {}) {
  if (!isSupportAgent(admin)) return;
  if (ticket.assignedToId && ticket.assignedToId !== admin.id) {
    throw new AppError('Ticket not found.', 404);
  }
  if (mustBeAssigned && ticket.assignedToId !== admin.id) {
    throw new AppError('Claim this ticket before working on it.', 409);
  }
}

async function getSupportAssignee(adminId) {
  const admin = await prisma.admin.findUnique({
    where: { id: adminId },
    select: {
      id: true,
      name: true,
      isActive: true,
      role: {
        select: {
          name: true,
          rolePermissions: { select: { permission: { select: { name: true } } } },
        },
      },
    },
  });
  const permissions = admin?.role?.rolePermissions.map((rp) => rp.permission.name) || [];
  if (!admin?.isActive || (admin.role?.name !== 'super_admin' && !permissions.includes('support.read'))) {
    throw new AppError('Choose an active admin with customer support access.', 400);
  }
  return admin;
}

exports.getAll = async (req, res, next) => {
  try {
    const limitValue = Number(req.query.limit) || undefined;
    const offset = Number(req.query.offset);
    const pageFromOffset = req.query.offset !== undefined && limitValue
      ? Math.floor(offset / limitValue) + 1
      : req.query.page;
    const { page, limit, skip: pageSkip } = calculatePagination(pageFromOffset, req.query.limit);
    const skip = req.query.offset !== undefined ? Number(req.query.offset) : pageSkip;
    const { status, priority, search, assigned, category } = req.query;

    let matchingTicketIds;
    if (search) {
      const { rows } = await query(`
        SELECT t.id FROM support_tickets t
        LEFT JOIN users u ON u.id::text = t.customer_id
        LEFT JOIN drivers d ON d.id::text = t.driver_id
        WHERE t.ticket_number ILIKE $1 OR t.subject ILIKE $1 OR t.description ILIKE $1
          OR u.full_name ILIKE $1 OR u.phone ILIKE $1 OR d.full_name ILIKE $1 OR d.phone ILIKE $1
      `, [`%${search}%`]);
      matchingTicketIds = rows.map((row) => row.id);
    }

    const where = {
      ...(status && { status }),
      ...(priority && { priority }),
      ...(category && { category }),
      ...(search && { id: { in: matchingTicketIds } }),
    };

    if (isSupportAgent(req.admin)) {
      const scope = ticketScope(req.admin, assigned);
      if (scope.OR && where.OR) {
        where.AND = [{ OR: where.OR }, { OR: scope.OR }];
        delete where.OR;
      } else {
        Object.assign(where, scope);
      }
    } else if (assigned === 'me') {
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
        customerPhone: person.phone || null,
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
    const requestedAssignment = ['me', 'none'].includes(req.query.assigned) ? req.query.assigned : undefined;
    const scope = ticketScope(req.admin, requestedAssignment);
    const [open, inProgress, resolvedToday, totalResolved, closedTickets, highPriorityOpen, totalToday] = await Promise.all([
      prisma.supportTicket.count({ where: { ...scope, status: 'open' } }),
      prisma.supportTicket.count({ where: { ...scope, status: 'in_progress' } }),
      prisma.supportTicket.count({
        where: {
          ...scope,
          status: 'resolved',
          resolvedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
      prisma.supportTicket.count({ where: { ...scope, status: 'resolved' } }),
      prisma.supportTicket.count({ where: { ...scope, status: 'closed' } }),
      prisma.supportTicket.count({ where: { ...scope, priority: { in: ['high', 'critical'] }, status: { in: ['open', 'in_progress'] } } }),
      prisma.supportTicket.count({ where: { ...scope, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    ]);

    let avgResponseTime = 'N/A';
    if (totalResolved > 0) {
      const resolvedTickets = await prisma.supportTicket.findMany({
        where: { ...scope, status: 'resolved', resolvedAt: { not: null } },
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

    // Closed tickets are excluded; this is the resolved share of non-closed tickets.
    const resolutionDenominator = totalResolved + open + inProgress;
    const resolutionRate = resolutionDenominator > 0
      ? Math.round((totalResolved / resolutionDenominator) * 1000) / 10
      : 0;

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
        totalToday,
        resolvedTickets: totalResolved,
        closedTickets,
        avgResolutionTime: avgResponseTime === 'N/A' ? null : avgResponseTime,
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
    assertTicketVisibleToAgent(ticket, req.admin);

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
    if (isSupportAgent(req.admin) && (customerId || driverId || rideId)) {
      throw new AppError('Support agents can create unlinked tickets only. Link customer records through the authenticated customer handoff.', 403);
    }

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
        status: isSupportAgent(req.admin) ? 'in_progress' : 'open',
        ...(isSupportAgent(req.admin) && { assignedToId: req.admin.id }),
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

exports.getAssignees = async (req, res, next) => {
  try {
    const admins = await prisma.admin.findMany({
      where: {
        isActive: true,
        role: {
          rolePermissions: {
            some: { permission: { name: 'support.read' } },
          },
        },
      },
      select: {
        id: true,
        name: true,
        role: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: admins });
  } catch (error) {
    next(error);
  }
};

exports.assign = async (req, res, next) => {
  try {
    await getSupportAssignee(req.body.adminId);
    const existing = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Ticket not found.', 404);
    if (['resolved', 'closed'].includes(existing.status)) {
      throw new AppError('Reopen this ticket before assigning it.', 409);
    }
    const ticket = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: { assignedToId: req.body.adminId, status: 'in_progress' },
    });
    await logActivity(req.admin.id, 'assign', 'support_ticket', ticket.id, req);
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
    if (ticketIds.length > 100) throw new AppError('Assign at most 100 tickets at a time.', 400);
    await getSupportAssignee(adminId);
    const result = await prisma.supportTicket.updateMany({
      where: { id: { in: [...new Set(ticketIds)] }, status: { in: ['open', 'in_progress'] } },
      data: { assignedToId: adminId, status: 'in_progress' },
    });
    await logActivity(req.admin.id, 'assign_batch', 'support_ticket', null, req);
    res.json({ success: true, message: `${result.count} ticket(s) assigned`, data: { updated: result.count } });
  } catch (error) {
    next(error);
  }
};

exports.claim = async (req, res, next) => {
  try {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) throw new AppError('Ticket not found.', 404);
    if (ticket.assignedToId === req.admin.id) {
      return res.json({ success: true, message: 'Ticket is already assigned to you.', data: ticket });
    }
    if (ticket.assignedToId) throw new AppError('This ticket has already been claimed by another agent.', 409);
    if (!['open', 'in_progress'].includes(ticket.status)) {
      throw new AppError('Only open tickets can be claimed.', 409);
    }

    const result = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, assignedToId: null, status: { in: ['open', 'in_progress'] } },
      data: { assignedToId: req.admin.id, status: 'in_progress' },
    });
    if (!result.count) throw new AppError('This ticket was claimed by another agent. Refresh the queue and try another ticket.', 409);

    const claimed = await prisma.supportTicket.findUnique({ where: { id: ticket.id } });
    await logActivity(req.admin.id, 'claim', 'support_ticket', ticket.id, req);
    res.json({ success: true, message: 'Ticket assigned to you.', data: claimed });
  } catch (error) {
    next(error);
  }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const existing = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Ticket not found.', 404);
    assertTicketVisibleToAgent(existing, req.admin, { mustBeAssigned: true });
    if (status === 'closed' && !req.admin.permissions?.includes('support.close') && req.admin.role !== 'super_admin') {
      throw new AppError('You do not have permission to close support tickets.', 403);
    }
    const data = {
      status,
      ...(typeof req.body.adminNotes === 'string' && { adminNotes: req.body.adminNotes }),
      ...(typeof req.body.resolutionSummary === 'string' && { resolutionSummary: req.body.resolutionSummary }),
    };
    if (status === 'resolved') {
      data.resolvedAt = new Date();
      data.closedAt = null;
    } else if (status === 'closed') {
      data.closedAt = new Date();
    } else {
      data.resolvedAt = null;
      data.closedAt = null;
    }

    const ticket = await prisma.supportTicket.update({ where: { id: req.params.id }, data });
    await logActivity(req.admin.id, `status_${status}`, 'support_ticket', ticket.id, req);
    let notificationSent = null;
    if (status === 'resolved' && req.body.notify === true) {
      notificationSent = false;
      try {
        if (ticket.resolutionSummary?.trim()) {
          const { sendToCustomer, sendToDriver } = require('../services/pushService');
          if (ticket.customerType === 'driver' && ticket.driverId) {
            await sendToDriver(ticket.driverId, 'Support ticket resolved', ticket.resolutionSummary, { ticketId: ticket.id });
            notificationSent = true;
          } else if (ticket.customerId) {
            const person = await q1('SELECT phone FROM users WHERE id::text = $1', [ticket.customerId]);
            if (person?.phone) {
              await sendToCustomer(person.phone, 'Support ticket resolved', ticket.resolutionSummary, { ticketId: ticket.id });
              notificationSent = true;
            }
          }
        }
      } catch (notifyError) {
        console.error('[Support] Resolution saved but customer push notification failed:', notifyError.message);
      }
    }
    res.json({
      success: true,
      message: notificationSent === false ? 'Status updated, but the customer notification could not be sent.' : 'Status updated',
      notificationSent,
      data: ticket,
    });
  } catch (error) {
    next(error);
  }
};

exports.respond = async (req, res, next) => {
  try {
    const { message } = req.body;
    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) throw new AppError('Ticket not found.', 404);
    assertTicketVisibleToAgent(ticket, req.admin, { mustBeAssigned: true });
    if (isSupportAgent(req.admin) && ['resolved', 'closed'].includes(ticket.status)) {
      throw new AppError('Reopen this ticket before replying.', 409);
    }

    const response = await prisma.ticketResponse.create({
      data: {
        ticketId: req.params.id,
        senderType: 'admin',
        senderId: req.admin.id,
        message,
      },
    });

    await logActivity(req.admin.id, 'reply', 'support_ticket', ticket.id, req);
    res.status(201).json({ success: true, message: 'Response added', data: response });
  } catch (error) {
    next(error);
  }
};
