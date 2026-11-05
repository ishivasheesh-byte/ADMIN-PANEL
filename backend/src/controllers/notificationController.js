const prisma = require('../config/database');
const { query } = require('../config/pg');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { sendBulkPush } = require('../services/pushService');
const { sendBulkEmail } = require('../services/emailService');
const { broadcastToAdmins } = require('../config/socket');

exports.getAll = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { status, targetAudience, channel } = req.query;

    const where = {
      ...(status && { status }),
      ...(targetAudience && { targetAudience }),
      ...(channel && { channel }),
    };

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where }),
    ]);

    res.json({ success: true, data: notifications, pagination: formatPaginationResponse(total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [sentToday, aggregates, failed, peakData] = await Promise.all([
      prisma.notification.count({ where: { status: 'sent', sentAt: { gte: today } } }),
      prisma.notification.aggregate({ where: { status: 'sent' }, _sum: { totalDelivered: true, totalSent: true, totalOpened: true } }),
      prisma.notification.count({ where: { status: 'failed' } }),
      prisma.notification.findMany({
        where: { status: 'sent', sentAt: { not: null } },
        select: { sentAt: true, totalOpened: true, totalDelivered: true },
      }),
    ]);

    const totalSent = aggregates._sum.totalSent || 0;
    const totalDelivered = aggregates._sum.totalDelivered || 0;
    const totalOpened = aggregates._sum.totalOpened || 0;

    const deliveryRate = totalSent > 0 ? Math.round((totalDelivered / totalSent) * 1000) / 10 : 0;
    const openRate = totalDelivered > 0 ? Math.round((totalOpened / totalDelivered) * 1000) / 10 : 0;

    let peakHour = null;
    if (peakData.length > 0) {
      const hourMap = {};
      peakData.forEach((n) => {
        if (!n.sentAt) return;
        const hour = new Date(n.sentAt).getHours();
        if (!hourMap[hour]) hourMap[hour] = { sent: 0, opened: 0 };
        hourMap[hour].sent += n.totalDelivered;
        hourMap[hour].opened += n.totalOpened;
      });
      let bestRate = 0;
      Object.entries(hourMap).forEach(([hour, data]) => {
        if (data.sent > 0) {
          const rate = data.opened / data.sent;
          if (rate > bestRate) { bestRate = rate; peakHour = parseInt(hour); }
        }
      });
    }

    const peakEngagement = peakHour !== null ? `${peakHour > 12 ? peakHour - 12 : peakHour || 12}:00 ${peakHour >= 12 ? 'PM' : 'AM'}` : 'N/A';

    res.json({
      success: true,
      data: {
        sentToday,
        deliveryRate,
        openRate,
        failed,
        peakEngagement,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getDashboard = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      campaigns,
      sentToday,
      aggregates,
      failed,
      peakData,
      totalCampaigns,
      sentCampaigns,
      scheduledCount,
    ] = await Promise.all([
      prisma.notification.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
      prisma.notification.count({ where: { status: 'sent', sentAt: { gte: today } } }),
      prisma.notification.aggregate({ where: { status: 'sent' }, _sum: { totalDelivered: true, totalSent: true, totalOpened: true } }),
      prisma.notification.count({ where: { status: 'failed' } }),
      prisma.notification.findMany({
        where: { status: 'sent', sentAt: { not: null } },
        select: { sentAt: true, totalOpened: true, totalDelivered: true },
      }),
      prisma.notification.count(),
      prisma.notification.count({ where: { status: 'sent' } }),
      prisma.notification.count({ where: { status: 'scheduled' } }),
    ]);

    const totalSent = aggregates._sum.totalSent || 0;
    const totalDelivered = aggregates._sum.totalDelivered || 0;
    const totalOpened = aggregates._sum.totalOpened || 0;

    const deliveryRate = totalSent > 0 ? Math.round((totalDelivered / totalSent) * 1000) / 10 : 0;
    const openRate = totalDelivered > 0 ? Math.round((totalOpened / totalDelivered) * 1000) / 10 : 0;

    let peakHour = null;
    if (peakData.length > 0) {
      const hourMap = {};
      peakData.forEach((n) => {
        if (!n.sentAt) return;
        const hour = new Date(n.sentAt).getHours();
        if (!hourMap[hour]) hourMap[hour] = { sent: 0, opened: 0 };
        hourMap[hour].sent += n.totalDelivered;
        hourMap[hour].opened += n.totalOpened;
      });
      let bestRate = 0;
      Object.entries(hourMap).forEach(([hour, data]) => {
        if (data.sent > 0) {
          const rate = data.opened / data.sent;
          if (rate > bestRate) { bestRate = rate; peakHour = parseInt(hour); }
        }
      });
    }

    const peakEngagement = peakHour !== null ? `${peakHour > 12 ? peakHour - 12 : peakHour || 12}:00 ${peakHour >= 12 ? 'PM' : 'AM'}` : 'N/A';

    res.json({
      success: true,
      data: {
        campaigns,
        stats: {
          sentToday,
          deliveryRate,
          openRate,
          failed,
          peakEngagement,
          totalCampaigns,
          sentCampaigns,
          totalSent,
          deliveredCount: totalDelivered,
          scheduledCount,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getLogs = async (req, res, next) => {
  try {
    const { page, limit, skip } = calculatePagination(req.query.page, req.query.limit);
    const { status } = req.query;

    const where = { ...(status && { status }) };

    const [logs, total] = await Promise.all([
      prisma.notificationLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notificationLog.count({ where }),
    ]);

    res.json({ success: true, data: logs, pagination: formatPaginationResponse(total, page, limit) });
  } catch (error) {
    next(error);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const notification = await prisma.notification.findUnique({
      where: { id: req.params.id },
      include: { recipients: { take: 20 } },
    });
    if (!notification) throw new AppError('Notification found.', 404);
    res.json({ success: true, data: notification });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { title, message, type, channel, targetAudience, scheduledAt } = req.body;

    const notification = await prisma.notification.create({
      data: {
        title,
        message,
        type: type || 'info',
        channel,
        targetAudience,
        status: scheduledAt ? 'scheduled' : 'draft',
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        createdById: req.admin.id,
      },
    });

    res.status(201).json({ success: true, message: 'Notification created', data: notification });
  } catch (error) {
    next(error);
  }
};

const resolveRecipients = async (targetAudience) => {
  let recipientIds = [];
  let recipientType = 'customer';

  if (targetAudience === 'all_customers' || targetAudience === 'customers') {
    const { rows } = await query(`SELECT id FROM users WHERE COALESCE(is_active, TRUE) = TRUE`);
    recipientIds = rows.map((c) => c.id);
    recipientType = 'customer';
  } else if (targetAudience === 'all_drivers' || targetAudience === 'drivers') {
    const { rows } = await query(`SELECT id FROM drivers WHERE COALESCE(is_active, TRUE) = TRUE`);
    recipientIds = rows.map((d) => d.id);
    recipientType = 'driver';
  } else if (targetAudience === 'online_drivers') {
    const { rows } = await query(`SELECT id FROM drivers WHERE COALESCE(is_active, TRUE) = TRUE AND COALESCE(is_online, FALSE) = TRUE`);
    recipientIds = rows.map((d) => d.id);
    recipientType = 'driver';
  } else if (targetAudience === 'offline_drivers') {
    const { rows } = await query(`SELECT id FROM drivers WHERE COALESCE(is_active, TRUE) = TRUE AND COALESCE(is_online, FALSE) = FALSE`);
    recipientIds = rows.map((d) => d.id);
    recipientType = 'driver';
  }

  return { recipientIds, recipientType, recipientCount: recipientIds.length };
};

const resolveContactInfo = async (recipientIds, recipientType) => {
  if (!recipientIds.length) return [];

  const table = recipientType === 'driver' ? 'drivers' : 'users';
  const { rows } = await query(
    `SELECT id, full_name AS name, email, phone FROM ${table} WHERE id = ANY($1::int[])`,
    [recipientIds]
  );

  return rows.map((u) => ({
    id: u.id,
    type: recipientType,
    name: u.name,
    email: u.email,
    phone: u.phone,
  }));
};

const executeSend = async (notification) => {
  const { recipientIds, recipientType, recipientCount } = await resolveRecipients(notification.targetAudience);

  if (recipientCount === 0) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: 'failed', sentAt: null, totalSent: 0, totalDelivered: 0, totalOpened: 0, totalFailed: 0 },
    });
    throw new AppError('No active recipients match the selected audience. The campaign was not sent.', 422);
  }

  let totalDelivered = 0;
  let totalFailed = 0;

  try {
    if (notification.channel === 'push' || notification.channel === 'in_app') {
      const pushResult = await sendBulkPush({
        title: notification.title,
        body: notification.message,
        recipientType,
        recipientIds,
      });
      totalDelivered = pushResult.totalSent;
      totalFailed = pushResult.totalFailed + (pushResult.totalNoToken || 0);
    } else if (notification.channel === 'email') {
      const recipients = await resolveContactInfo(recipientIds, recipientType);
      const emailResult = await sendBulkEmail({
        recipients,
        subject: notification.title,
        templateName: 'broadcast',
        templateData: { title: notification.title, message: notification.message },
        channel: 'email',
      });
      totalDelivered = emailResult.totalSent;
      totalFailed = emailResult.totalFailed;
    }
  } catch (error) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: 'failed', sentAt: null, totalSent: recipientCount, totalDelivered, totalOpened: 0, totalFailed },
    });
    throw error;
  }

  const status = totalDelivered > 0 ? 'sent' : 'failed';

  const updated = await prisma.notification.update({
    where: { id: notification.id },
    data: {
      status,
      sentAt: status === 'sent' ? new Date() : null,
      totalSent: recipientCount,
      totalDelivered,
      totalOpened: 0,
      totalFailed,
    },
  });

  if (status === 'failed') {
    const errorDetail = totalFailed > 0
      ? `Campaign delivery failed: none of the ${recipientCount} targeted ${recipientType}s have an active device token or received the push (${totalFailed} delivery failures).`
      : 'Campaign delivery failed: no recipients received the notification.';
    throw new AppError(errorDetail, 422);
  }

  return updated;
};

exports.sendNow = async (req, res, next) => {
  try {
    const { title, message, type, channel, targetAudience } = req.body;

    const notification = await prisma.notification.create({
      data: {
        title,
        message,
        type: type || 'info',
        channel,
        targetAudience,
        status: 'draft',
        createdById: req.admin.id,
      },
    });

    const updated = await executeSend(notification);

    // Broadcast to all connected admins so the notification bell updates live
    broadcastToAdmins('notification:new', {
      id: updated.id,
      title: updated.title,
      message: updated.message,
      type: updated.type,
      channel: updated.channel,
      targetAudience: updated.targetAudience,
      totalSent: updated.totalSent,
      totalDelivered: updated.totalDelivered,
      sentAt: updated.sentAt,
    });

    res.status(201).json({ success: true, message: 'Notification sent', data: updated });
  } catch (error) {
    next(error);
  }
};

exports.schedule = async (req, res, next) => {
  try {
    const { title, message, type, channel, targetAudience, sendAt } = req.body;

    const notification = await prisma.notification.create({
      data: {
        title,
        message,
        type: type || 'info',
        channel,
        targetAudience,
        status: 'scheduled',
        scheduledAt: new Date(sendAt),
        createdById: req.admin.id,
      },
    });

    res.status(201).json({ success: true, message: 'Notification scheduled', data: notification });
  } catch (error) {
    next(error);
  }
};

exports.sendExisting = async (req, res, next) => {
  let claimed = false;
  try {
    const claim = await query(`
      UPDATE notifications
      SET status = 'processing', updated_at = NOW()
      WHERE id = $1 AND status IN ('draft', 'scheduled', 'failed')
      RETURNING id
    `, [req.params.id]);

    if (!claim.rows?.length) {
      const notification = await prisma.notification.findUnique({ where: { id: req.params.id }, select: { id: true } });
      if (!notification) throw new AppError('Notification not found.', 404);
      throw new AppError('This campaign is already sent or being processed.', 409);
    }
    claimed = true;

    const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (!notification) throw new AppError('Notification not found.', 404);

    let updated;
    try {
      updated = await executeSend(notification);
    } catch (error) {
      await prisma.notification.updateMany({
        where: { id: notification.id, status: 'processing' },
        data: { status: 'failed', sentAt: null },
      });
      claimed = false;
      throw error;
    }
    claimed = false;

    broadcastToAdmins('notification:new', {
      id: updated.id,
      title: updated.title,
      message: updated.message,
      type: updated.type,
      channel: updated.channel,
      targetAudience: updated.targetAudience,
      totalSent: updated.totalSent,
      totalDelivered: updated.totalDelivered,
      sentAt: updated.sentAt,
    });

    res.json({ success: true, message: 'Notification sent', data: updated });
  } catch (error) {
    if (claimed) {
      await prisma.notification.updateMany({
        where: { id: req.params.id, status: 'processing' },
        data: { status: 'failed', sentAt: null },
      }).catch(() => {});
    }
    next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { title, message, type, channel, targetAudience, scheduledAt } = req.body;

    const notification = await prisma.notification.update({
      where: { id: req.params.id },
      data: {
        ...(title && { title }),
        ...(message && { message }),
        ...(type && { type }),
        ...(channel && { channel }),
        ...(targetAudience && { targetAudience }),
        ...(scheduledAt !== undefined && { scheduledAt: scheduledAt ? new Date(scheduledAt) : null }),
      },
    });

    res.json({ success: true, message: 'Notification updated', data: notification });
  } catch (error) {
    next(error);
  }
};

exports.getUnreadCount = async (req, res, next) => {
  try {
    const totalCount = await prisma.notification.count({ where: { status: 'sent' } });
    const readCount = await prisma.adminNotificationRead.count({ where: { adminId: req.admin.id } });
    res.json({ success: true, data: { unread: Math.max(0, totalCount - readCount) } });
  } catch (error) {
    next(error);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.adminNotificationRead.upsert({
      where: { adminId_notificationId: { adminId: req.admin.id, notificationId: id } },
      update: {},
      create: { adminId: req.admin.id, notificationId: id },
    });
    res.json({ success: true, message: 'Notification marked as read' });
  } catch (error) {
    next(error);
  }
};

exports.markAllAsRead = async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({ where: { status: 'sent' }, select: { id: true } });
    const reads = notifications.map((n) => ({
      adminId: req.admin.id,
      notificationId: n.id,
    }));

    await prisma.adminNotificationRead.createMany({ data: reads, skipDuplicates: true });

    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    next(error);
  }
};

exports.getEmailStatus = async (req, res, next) => {
  try {
    const { getSmtpStatus, verifySmtpConnection } = require('../services/emailService');
    const { verify } = req.query;

    let result;
    if (verify === 'true') {
      result = await verifySmtpConnection();
    }
    const status = getSmtpStatus();

    res.json({
      success: true,
      data: {
        ...status,
        verificationResult: result || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.sendTestEmail = async (req, res, next) => {
  try {
    const { to, subject, message } = req.body;
    const recipient = to || req.admin.email;

    if (!recipient) {
      throw new AppError('Recipient email address is required', 400);
    }

    const { sendEmail } = require('../services/emailService');
    const { buildEmailTemplate } = require('../templates/emailBuilder');

    const html = buildEmailTemplate('broadcast', {
      title: subject || 'Test Email from Torkk Admin Panel',
      message: message || 'This is a test email sent from the Torkk admin panel to verify Brevo SMTP connectivity via Nodemailer.',
    });

    const result = await sendEmail({
      to: recipient,
      subject: subject || 'Torkk Admin - Brevo SMTP Test',
      html,
    });

    res.json({
      success: result.success,
      simulated: Boolean(result.logged),
      data: result,
      message: result.success
        ? `Test email sent successfully to ${recipient} via Brevo SMTP!`
        : result.logged
        ? `Email was logged only because Brevo SMTP in .env has placeholder credentials (xxx). Please enter real Brevo credentials in backend/.env to send real emails.`
        : `Failed to send test email: ${result.error}`,
    });
  } catch (error) {
    next(error);
  }
};

