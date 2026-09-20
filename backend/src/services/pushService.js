const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getMessaging } = require('firebase-admin/messaging');
const prisma = require('../config/database');

let firebaseApp = null;

function initFirebase() {
  try {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      console.log('Firebase credentials not configured. Push notifications will be logged only.');
      return;
    }

    const existing = getApps();
    firebaseApp = existing.length ? existing[0] : initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
    });

    console.log('Firebase Admin initialized');
  } catch (error) {
    console.error('Firebase init error:', error.message);
  }
}

async function sendPushNotification({ title, body, tokens, data = {} }) {
  if (!tokens.length) return { success: 0, failed: 0, results: [] };

  if (!firebaseApp) {
    console.log(`[Push - Simulated] ${title}: ${body} (to ${tokens.length} device(s))`);
    return { success: tokens.length, failed: 0, simulated: true, results: tokens.map((t) => ({ token: t, success: true })) };
  }

  const message = {
    notification: { title, body },
    data,
    tokens,
  };

  try {
    const response = await getMessaging(firebaseApp).sendEachForMulticast(message);

    const perTokenResults = [];
    const invalidTokens = [];

    if (response.responses && response.responses.length > 0) {
      response.responses.forEach((resp, idx) => {
        perTokenResults.push({
          token: tokens[idx],
          success: resp.success,
          error: resp.error?.code || null,
        });

        if (!resp.success) {
          const err = resp.error;
          if (
            err?.code === 'messaging/registration-token-not-registered' ||
            err?.code === 'messaging/invalid-registration-token'
          ) {
            invalidTokens.push(tokens[idx]);
          }
        }
      });
    }

    if (invalidTokens.length > 0) {
      await prisma.deviceToken.updateMany({
        where: { token: { in: invalidTokens } },
        data: { isActive: false },
      });
      console.log(`[Push] Deactivated ${invalidTokens.length} invalid token(s)`);
    }

    return { success: response.successCount, failed: response.failureCount, results: perTokenResults };
  } catch (error) {
    console.error('Push send error:', error.message);
    return { success: 0, failed: tokens.length, results: tokens.map((t) => ({ token: t, success: false, error: error.message })) };
  }
}

async function getDeviceTokens(userType, userIds) {
  if (!userIds.length) return [];

  const tokens = await prisma.deviceToken.findMany({
    where: {
      userType,
      userId: { in: userIds },
      isActive: true,
    },
    select: { token: true, userId: true },
  });

  return tokens;
}

async function sendBulkPush({ title, body, recipientType, recipientIds, data = {} }) {
  const results = { totalSent: 0, totalFailed: 0, totalNoToken: 0 };

  if (!recipientIds.length) return results;

  // Fetch all device tokens for these recipients in one query
  const deviceTokens = await getDeviceTokens(recipientType, recipientIds);

  // Track which recipients have no tokens
  const recipientsWithTokens = new Set(deviceTokens.map((dt) => dt.userId));
  const noTokenRecipients = recipientIds.filter((id) => !recipientsWithTokens.has(id));

  if (noTokenRecipients.length > 0) {
    console.log(`[Push] ${noTokenRecipients.length} ${recipientType}(s) have no device tokens: ${noTokenRecipients.join(', ')}`);
    results.totalNoToken = noTokenRecipients.length;
  }

  if (!deviceTokens.length) {
    console.log(`[Push] No device tokens found for ${recipientType} (${recipientIds.length} recipients)`);
    return results;
  }

  // Extract just the FCM token strings
  const fcmTokens = deviceTokens.map((dt) => dt.token).filter(Boolean);

  if (!fcmTokens.length) return results;

  // Send in batches of 500 (FCM limit per multicast)
  const BATCH_SIZE = 500;
  const allResults = [];

  for (let i = 0; i < fcmTokens.length; i += BATCH_SIZE) {
    const batch = fcmTokens.slice(i, i + BATCH_SIZE);
    const batchResult = await sendPushNotification({ title, body, tokens: batch, data });
    results.totalSent += batchResult.success;
    results.totalFailed += batchResult.failed;
    allResults.push(...batchResult.results);
  }

  // Update lastUsedAt for tokens we tried to send to
  await prisma.deviceToken.updateMany({
    where: { token: { in: fcmTokens } },
    data: { lastUsedAt: new Date() },
  });

  // Build per-user results from per-token results
  const tokenToUser = new Map(deviceTokens.map((dt) => [dt.token, dt.userId]));
  const userResults = new Map();

  for (const r of allResults) {
    const userId = tokenToUser.get(r.token);
    if (!userId) continue;
    if (!userResults.has(userId)) {
      userResults.set(userId, { sent: 0, failed: 0 });
    }
    if (r.success) {
      userResults.get(userId).sent++;
    } else {
      userResults.get(userId).failed++;
    }
  }

  // Log per recipient based on actual FCM results
  for (const [userId, counts] of userResults) {
    await prisma.notificationLog.create({
      data: {
        type: 'push',
        channel: 'push',
        recipientType,
        recipientId: userId != null ? String(userId) : null,
        title,
        body,
        status: counts.failed > 0 ? (counts.sent > 0 ? 'sent' : 'failed') : 'sent',
        sentAt: new Date(),
      },
    }).catch((e) => console.error('[NotificationLog] Failed to log push result:', e.message));
  }

  // Log recipients with no tokens
  for (const userId of noTokenRecipients) {
    await prisma.notificationLog.create({
      data: {
        type: 'push',
        channel: 'push',
        recipientType,
        recipientId: userId != null ? String(userId) : null,
        title,
        body,
        status: 'failed',
        error: 'No device token registered',
        sentAt: new Date(),
      },
    }).catch((e) => console.error('[NotificationLog] Failed to log no-token result:', e.message));
  }

  console.log(`[Push] "${title}" → ${results.totalSent} delivered, ${results.totalFailed} failed, ${results.totalNoToken} no-token (of ${recipientIds.length} ${recipientType}s)`);

  return results;
}

// ─── Push to real app users (shared fcm_tokens table) ───────────
async function getAppFcmTokens(phone, userType) {
  const { query } = require('../config/pg');
  let where = 'phone = $1';
  const params = [phone];
  if (userType) {
    params.push(userType);
    where += ` AND user_type = $${params.length}`;
  } else {
    where += ` AND user_type <> 'driver'`;
  }
  const { rows } = await query(`SELECT fcm_token AS token FROM fcm_tokens WHERE ${where}`, params);
  return rows.map((r) => r.token).filter(Boolean);
}

async function sendToCustomer(phone, title, body, data = {}) {
  const tokens = await getAppFcmTokens(phone, null);
  if (!tokens.length) {
    console.log(`[Push] No customer FCM token for ${phone}`);
    return { success: 0, failed: 0 };
  }
  return sendPushNotification({ title, body, tokens, data });
}

async function sendToDriver(driverId, title, body, data = {}) {
  const { q1 } = require('../config/pg');
  const driver = await q1(`SELECT fcm_token AS token FROM drivers WHERE id = $1`, [driverId]);
  const token = driver?.token;
  if (!token) {
    console.log(`[Push] No driver FCM token for driver #${driverId}`);
    return { success: 0, failed: 0 };
  }
  return sendPushNotification({ title, body, tokens: [token], data });
}

module.exports = {
  initFirebase,
  sendPushNotification,
  getDeviceTokens,
  sendBulkPush,
  getAppFcmTokens,
  sendToCustomer,
  sendToDriver,
};
