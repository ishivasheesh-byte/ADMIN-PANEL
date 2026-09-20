const prisma = require('../config/database');
const { query } = require('../config/pg');
let schedulerInterval = null;

const POLL_INTERVAL_MS = 30000; // 30 seconds

async function processScheduledNotifications() {
  try {
    const now = new Date();

    const dueNotifications = await prisma.notification.findMany({
      where: {
        status: 'scheduled',
        scheduledAt: { lte: now },
      },
      take: 10,
    });

    if (!dueNotifications.length) return;

    console.log(`[Scheduler] Processing ${dueNotifications.length} scheduled notification(s)`);

    for (const notification of dueNotifications) {
      try {
        // Atomically claim the notification to prevent duplicate execution across instances
        const claim = await query(
          `UPDATE notifications SET status = 'processing' WHERE id = $1 AND status = 'scheduled' RETURNING id`,
          [notification.id]
        );
        if (!claim.rows || claim.rows.length === 0) {
          continue;
        }

        // Use the notification controller's executeSend logic by requiring it lazily
        // to avoid circular dependency
        const { sendBulkPush } = require('./pushService');
        const { sendBulkEmail } = require('./emailService');

        const targetAudience = notification.targetAudience;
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

        const recipientCount = recipientIds.length;
        let totalDelivered = 0;
        let totalFailed = 0;

        if (notification.channel === 'push' || notification.channel === 'in_app') {
          const pushResult = await sendBulkPush({
            title: notification.title,
            body: notification.message,
            recipientType,
            recipientIds,
          });
          totalDelivered = pushResult.totalSent;
          totalFailed = pushResult.totalFailed;
        } else if (notification.channel === 'email') {
          const table = recipientType === 'driver' ? 'drivers' : 'users';
          const { rows } = await query(
            `SELECT id, full_name AS name, email, phone FROM ${table} WHERE id = ANY($1::int[])`,
            [recipientIds]
          );
          const recipients = rows.map((u) => ({ id: u.id, type: recipientType, name: u.name, email: u.email, phone: u.phone }));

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

        await prisma.notification.update({
          where: { id: notification.id },
          data: {
            status: 'sent',
            sentAt: new Date(),
            totalSent: recipientCount,
            totalDelivered,
            totalOpened: 0,
            totalFailed,
          },
        });

        console.log(`[Scheduler] Sent "${notification.title}" (${notification.channel}) to ${totalDelivered}/${recipientCount} recipients`);
      } catch (error) {
        console.error(`[Scheduler] Failed to send "${notification.title}":`, error.message);

        await prisma.notification.update({
          where: { id: notification.id },
          data: { status: 'failed', totalFailed: 1 },
        });
      }
    }
  } catch (error) {
    console.error('[Scheduler] Poll error:', error.message);
  }
}

function startNotificationScheduler() {
  if (schedulerInterval) return;

  console.log(`[Scheduler] Starting notification scheduler (poll every ${POLL_INTERVAL_MS / 1000}s)`);
  processScheduledNotifications(); // initial run
  schedulerInterval = setInterval(processScheduledNotifications, POLL_INTERVAL_MS);
}

function stopNotificationScheduler() {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log('[Scheduler] Notification scheduler stopped');
  }
}

module.exports = {
  startNotificationScheduler,
  stopNotificationScheduler,
  processScheduledNotifications,
};
