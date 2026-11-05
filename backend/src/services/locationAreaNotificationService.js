const axios = require('axios');
const { pool } = require('../config/pg');

const POLL_INTERVAL_MS = Number(process.env.LOCATION_NOTIFY_POLL_INTERVAL_MS) || 15000;
const LEASE_MS = 30000;
const MAX_BACKOFF_MS = 60 * 60 * 1000;
let timer = null;
let runningPromise = null;

function postAreaNotification(areaId) {
  const base = String(process.env.GO_BACKEND_URL || '').replace(/\/+$/, '');
  if (!base) throw new Error('GO_BACKEND_URL is not configured');
  const apiKey = process.env.GO_INTERNAL_API_KEY;
  if (!apiKey) throw new Error('GO_INTERNAL_API_KEY is not configured');
  return axios.post(`${base}/internal/v1/location/areas/${encodeURIComponent(areaId)}/notify`, undefined, {
    timeout: 10000,
    headers: { 'Content-Type': 'application/json', 'X-Internal-API-Key': apiKey },
  });
}

async function runNotificationOutbox({ outboxId } = {}) {
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const params = outboxId ? [outboxId] : [];
    const filter = outboxId ? 'id = $1 AND' : '';
    const claimed = await client.query(`
      WITH candidate AS (
        SELECT id FROM location_area_notification_outbox
        WHERE ${filter} status = 'pending' AND next_attempt_at <= NOW()
          AND (locked_until IS NULL OR locked_until < NOW())
        ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE location_area_notification_outbox o
      SET locked_until = NOW() + ($${params.length + 1}::int * INTERVAL '1 millisecond'), updated_at = NOW()
      FROM candidate c WHERE o.id = c.id
      RETURNING o.id, o.area_id, o.attempts
    `, [...params, LEASE_MS]);
    await client.query('COMMIT');
    if (!claimed.rows[0]) return;

    const event = claimed.rows[0];
    try {
      const response = await postAreaNotification(event.area_id);
      if (response.status < 200 || response.status >= 300 || response.data?.success === false) {
        throw new Error(`Go notification API rejected area ${event.area_id} (HTTP ${response.status})`);
      }
      await pool.query(`UPDATE location_area_notification_outbox SET status = 'sent', sent_at = NOW(), locked_until = NULL, last_error = NULL, updated_at = NOW() WHERE id = $1`, [event.id]);
      console.info(`[location-notify] Go backend accepted area ${event.area_id} (outbox ${event.id})`);
    } catch (error) {
      const attempts = event.attempts + 1;
      const delayMs = Math.min(1000 * (2 ** Math.min(attempts, 12)), MAX_BACKOFF_MS);
      await pool.query(`
        UPDATE location_area_notification_outbox
        SET attempts = $2, next_attempt_at = NOW() + ($3::int * INTERVAL '1 millisecond'),
            locked_until = NULL, last_error = LEFT($4, 2000), updated_at = NOW()
        WHERE id = $1
      `, [event.id, attempts, delayMs, error.message || String(error)]);
      console.error(`[location-notify] Failed to notify Go for area ${event.area_id}; retry ${attempts} in ${delayMs}ms: ${error.message}`);
    }
  } catch (error) {
    if (client) { try { await client.query('ROLLBACK'); } catch {} }
    console.error(`[location-notify] Outbox processing failed: ${error.message}`);
  } finally {
    client?.release();
  }
}

async function processNotificationOutbox(options = {}) {
  if (runningPromise) {
    // An activation request should still get an immediate post-commit attempt
    // even when the periodic worker is finishing another outbox item.
    if (options.outboxId) {
      await runningPromise;
      return processNotificationOutbox(options);
    }
    return;
  }
  runningPromise = runNotificationOutbox(options);
  try {
    await runningPromise;
  } finally {
    runningPromise = null;
  }
}

function startLocationNotificationOutbox() {
  if (timer) return;
  timer = setInterval(() => processNotificationOutbox(), POLL_INTERVAL_MS);
  timer.unref?.();
  processNotificationOutbox();
}

function stopLocationNotificationOutbox() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { postAreaNotification, processNotificationOutbox, startLocationNotificationOutbox, stopLocationNotificationOutbox };
