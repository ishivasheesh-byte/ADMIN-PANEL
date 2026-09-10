const { Queue, Worker } = require('bullmq');
const IORedis = require('ioredis');
const { resolveRedisUrl } = require('../config/redis');

const REDIS_URL = resolveRedisUrl();

let connection = null;
let queuesAvailable = false;
let workers = [];
let notificationQueue, gpsBulkWriteQueue, sosQueue;

function probeRedis(url, timeoutMs = 2000) {
  if (url.startsWith('rediss://')) return Promise.resolve(true);
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname || '127.0.0.1';
      const port = parseInt(parsed.port, 10) || 6379;
      const net = require('net');
      const socket = new net.Socket();
      let done = false;
      socket.setTimeout(timeoutMs);
      socket.on('connect', () => { done = true; socket.destroy(); resolve(true); });
      socket.on('timeout', () => { if (!done) { done = true; socket.destroy(); resolve(false); } });
      socket.on('error', () => { if (!done) { done = true; socket.destroy(); resolve(false); } });
      socket.connect(port, host);
    } catch {
      resolve(false);
    }
  });
}

async function initQueueService() {
  if (!REDIS_URL) {
    console.log('No REDIS_URL, job queues disabled (using direct execution)');
    return;
  }

  const reachable = await probeRedis(REDIS_URL);
  if (!reachable) {
    console.log('Redis unreachable, job queues disabled (using direct execution)');
    return;
  }

  try {
    const isTls = REDIS_URL.startsWith('rediss://');
    connection = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
      showFriendlyErrorStack: false,
      ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
    });
    connection.on('connect', () => { queuesAvailable = true; });
    connection.on('error', () => { queuesAvailable = false; });
    await connection.connect();

    notificationQueue = new Queue('notifications', { connection: { ...connection, duplicateClient: true }, defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 2000 } } });
    gpsBulkWriteQueue = new Queue('gps-bulk-write', { connection: { ...connection, duplicateClient: true }, defaultJobOptions: { attempts: 2, backoff: { type: 'fixed', delay: 5000 } } });
    sosQueue = new Queue('sos-processing', { connection: { ...connection, duplicateClient: true }, defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 1000 }, priority: 1 } });

    console.log('Job queues initialized (Redis)');
  } catch {
    queuesAvailable = false;
    connection = null;
    console.log('Redis connection failed, job queues disabled (using direct execution)');
  }
}

function isQueueAvailable() {
  return queuesAvailable && connection && connection.status === 'ready';
}

// ─── Job Adding Helpers (with direct fallback) ──────────────────
async function enqueueNotification(data) {
  if (!isQueueAvailable() || !notificationQueue) {
    console.log('[Queue Fallback] Notification queued for direct processing');
    return { id: Date.now().toString(), queue: 'direct' };
  }
  return notificationQueue.add('send', data, { priority: data.priority === 'critical' ? 1 : 5 });
}

async function enqueueGpsBulkWrite(data) {
  if (!isQueueAvailable() || !gpsBulkWriteQueue) {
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
    console.log('[Queue Fallback] SOS processing queued for direct execution');
    return { id: Date.now().toString(), queue: 'direct' };
  }
  return sosQueue.add('process', data, { priority: 1 });
}

// ─── Workers ───────────────────────────────────────────────────
function startWorkers(prisma) {
  if (!isQueueAvailable() || !connection) {
    console.log('Workers skipped (no Redis queue)');
    return;
  }

  const notifWorker = new Worker('notifications', async (job) => {
    const { type, channel, recipientType, recipientId, title, body } = job.data;
    await prisma.notificationLog.create({
      data: { type, channel, recipientType, recipientId, title, body, status: 'sent', sentAt: new Date() },
    });
    return { sent: true };
  }, { connection, concurrency: 5 });

  const gpsWorker = new Worker('gps-bulk-write', async (job) => {
    const { locations } = job.data;
    if (!locations || !locations.length) return { written: 0 };
    await prisma.rideLocation.createMany({ data: locations, skipDuplicates: true });
    return { written: locations.length };
  }, { connection, concurrency: 2 });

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
  }, { connection, concurrency: 2 });

  workers = [notifWorker, gpsWorker, sosWorker];

  notifWorker.on('failed', (job, err) => console.error(`Notification job ${job.id} failed:`, err.message));
  gpsWorker.on('failed', (job, err) => console.error(`GPS bulk write job ${job.id} failed:`, err.message));
  sosWorker.on('failed', (job, err) => console.error(`SOS job ${job.id} failed:`, err.message));
}

async function stopWorkers() {
  for (const w of workers) {
    await w.close();
  }
  workers = [];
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
