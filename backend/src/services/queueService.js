const { Queue, Worker } = require('bullmq');
const IORedis = require('ioredis');
const {
  resolveRedisUrl,
  getBullMQConnectionOptions,
  probeRedis,
} = require('../config/redis');

let connection = null;
let queuesAvailable = false;
let workers = [];
let notificationQueue, gpsBulkWriteQueue, sosQueue;

async function initQueueService() {
  const redisUrl = resolveRedisUrl();
  if (!redisUrl) {
    if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_REDIS === 'true') throw new Error('Redis is required in production for BullMQ queues.');
    console.log('No REDIS_URL, job queues disabled (using direct execution)');
    return;
  }

  const reachable = await probeRedis(redisUrl, 2500);
  if (!reachable) {
    if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_REDIS === 'true') throw new Error('Redis is unreachable; production queues cannot start.');
    console.log('Redis unreachable, job queues disabled (using direct execution)');
    return;
  }

  try {
    const bullmqOpts = getBullMQConnectionOptions(redisUrl);
    if (!bullmqOpts) {
      if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_REDIS === 'true') throw new Error('Invalid Redis configuration for production queues.');
      console.log('Invalid Redis URL, job queues disabled (using direct execution)');
      return;
    }

    const isTls = redisUrl.startsWith('rediss://');
    connection = new IORedis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      connectTimeout: 5000,
      enableOfflineQueue: false,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 300, 1500);
      },
      lazyConnect: true,
      showFriendlyErrorStack: false,
      ...(isTls ? { tls: { rejectUnauthorized: process.env.REDIS_REJECT_UNAUTHORIZED === 'true' } } : {}),
    });

    connection.on('ready', () => { queuesAvailable = true; });
    connection.on('error', (err) => {
      queuesAvailable = false;
      console.warn('[QueueService] Redis connection error:', err.message);
    });
    connection.on('close', () => { queuesAvailable = false; });

    await Promise.race([
      connection.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Queue connection handshake timeout')), 4000)),
    ]);

    await Promise.race([
      connection.ping(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Queue connection ping timeout')), 2000)),
    ]);

    queuesAvailable = true;

    notificationQueue = new Queue('notifications', {
      connection: bullmqOpts,
      defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
    });
    gpsBulkWriteQueue = new Queue('gps-bulk-write', {
      connection: bullmqOpts,
      defaultJobOptions: { attempts: 2, backoff: { type: 'fixed', delay: 5000 } },
    });
    sosQueue = new Queue('sos-processing', {
      connection: bullmqOpts,
      defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 1000 }, priority: 1 },
    });

    console.log('Job queues initialized (Redis)');
  } catch (err) {
    queuesAvailable = false;
    try {
      if (connection) connection.disconnect();
    } catch {}
    connection = null;
    if (process.env.NODE_ENV === 'production') throw err;
    console.log('Redis connection failed, job queues disabled (using direct execution):', err.message);
  }
}

function isQueueAvailable() {
  return queuesAvailable && connection && connection.status === 'ready';
}

// ─── Job Adding Helpers (with direct fallback) ──────────────────
async function enqueueNotification(data) {
  if (!isQueueAvailable() || !notificationQueue) {
    if (process.env.NODE_ENV === 'production') throw new Error('Notification queue is unavailable.');
    console.log('[Queue Fallback] Notification queued for direct processing');
    return { id: Date.now().toString(), queue: 'direct' };
  }
  return notificationQueue.add('send', data, { priority: data.priority === 'critical' ? 1 : 5 });
}

async function enqueueGpsBulkWrite(data) {
  if (!isQueueAvailable() || !gpsBulkWriteQueue) {
    if (process.env.NODE_ENV === 'production') throw new Error('GPS write queue is unavailable.');
    try {
      const prisma = require('../config/database');
      const { locations } = data;
      if (locations && locations.length > 0) {
        await prisma.rideLocation.createMany({ data: locations, skipDuplicates: true });
        return { id: Date.now().toString(), queue: 'direct', written: locations.length };
      }
    } catch (err) {
      console.error('GPS direct write failed:', err.message);
    }
    return { id: Date.now().toString(), queue: 'direct' };
  }
  return gpsBulkWriteQueue.add('flush', data, { delay: 30000 });
}

async function enqueueSosProcessing(data) {
  if (!isQueueAvailable() || !sosQueue) {
    if (process.env.NODE_ENV === 'production') throw new Error('SOS processing queue is unavailable.');
    console.log('[Queue Fallback] SOS processing queued for direct execution');
    return { id: Date.now().toString(), queue: 'direct' };
  }
  return sosQueue.add('process', data, { priority: 1 });
}

function startWorkers(prisma) {
  if (!isQueueAvailable()) {
    console.log('Workers skipped (no Redis queue)');
    return;
  }

  const bullmqOpts = getBullMQConnectionOptions();
  if (!bullmqOpts) {
    console.log('Workers skipped (no Redis configuration)');
    return;
  }

  const notifWorker = new Worker('notifications', async (job) => {
    const { type, channel, recipientType, recipientId, title, body } = job.data;
    await prisma.notificationLog.create({
      data: { type, channel, recipientType, recipientId, title, body, status: 'sent', sentAt: new Date() },
    });
    return { sent: true };
  }, { connection: bullmqOpts, concurrency: 5 });

  const gpsWorker = new Worker('gps-bulk-write', async (job) => {
    const { locations } = job.data;
    if (!locations || !locations.length) return { written: 0 };
    await prisma.rideLocation.createMany({ data: locations, skipDuplicates: true });
    return { written: locations.length };
  }, { connection: bullmqOpts, concurrency: 2 });

  const sosWorker = new Worker('sos-processing', async (job) => {
    const { sosEventId } = job.data;
    const { q1 } = require('../config/pg');
    const sos = await q1(`
      SELECT s.id, s.status, s.ride_id AS "rideId", r.customer_phone AS "customerPhone",
        CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber", r.driver_id AS "driverId"
      FROM sos_events s LEFT JOIN rides r ON r.id = s.ride_id
      WHERE s.id = $1
    `, [sosEventId]);
    if (!sos) return { processed: false };

    await prisma.notificationLog.createMany({
      data: [
        { type: 'sos', channel: 'push', recipientType: 'admin', title: 'SOS Alert', body: `Emergency on ride ${sos.rideNumber || 'N/A'}`, status: 'sent', sentAt: new Date() },
        { type: 'sos', channel: 'sms', recipientType: 'driver', recipientId: sos.driverId, title: 'SOS Alert', body: 'Emergency alert triggered. Stay safe.', status: 'sent', sentAt: new Date() },
        { type: 'sos', channel: 'sms', recipientType: 'customer', recipientId: sos.customerPhone, title: 'SOS Alert', body: 'Emergency services have been notified.', status: 'sent', sentAt: new Date() },
      ],
    });
    return { processed: true };
  }, { connection: bullmqOpts, concurrency: 2 });

  workers = [notifWorker, gpsWorker, sosWorker];

  notifWorker.on('failed', (job, err) => console.error(`Notification job ${job.id} failed:`, err.message));
  gpsWorker.on('failed', (job, err) => console.error(`GPS bulk write job ${job.id} failed:`, err.message));
  sosWorker.on('failed', (job, err) => console.error(`SOS job ${job.id} failed:`, err.message));

  notifWorker.on('error', (err) => console.warn('[BullMQ] Notification worker error:', err.message));
  gpsWorker.on('error', (err) => console.warn('[BullMQ] GPS worker error:', err.message));
  sosWorker.on('error', (err) => console.warn('[BullMQ] SOS worker error:', err.message));
}

async function stopWorkers() {
  for (const w of workers) {
    try {
      await w.close();
    } catch {}
  }
  workers = [];
  if (notificationQueue) {
    try { await notificationQueue.close(); } catch {}
  }
  if (gpsBulkWriteQueue) {
    try { await gpsBulkWriteQueue.close(); } catch {}
  }
  if (sosQueue) {
    try { await sosQueue.close(); } catch {}
  }
  if (connection) {
    try { connection.disconnect(); } catch {}
    connection = null;
  }
  queuesAvailable = false;
}

module.exports = {
  initQueueService,
  isQueueAvailable,
  notificationQueue,
  gpsBulkWriteQueue,
  sosQueue,
  enqueueNotification,
  enqueueGpsBulkWrite,
  enqueueSosProcessing,
  startWorkers,
  stopWorkers,
};
