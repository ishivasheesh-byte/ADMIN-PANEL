const assert = require('node:assert/strict');

async function main() {
  let received;
  const axios = require('axios');
  const originalPost = axios.post;
  const oldUrl = process.env.GO_BACKEND_URL;
  const oldKey = process.env.GO_INTERNAL_API_KEY;
  process.env.GO_BACKEND_URL = 'http://go-internal.test/';
  process.env.GO_INTERNAL_API_KEY = 'unit-test-shared-key';
  axios.post = async (url, body, options) => {
    received = { url, body, headers: options.headers };
    return { status: 200, data: { success: true, message: 'Location notifications processed successfully.' } };
  };

  try {
    const { postAreaNotification, processNotificationOutbox } = require('./src/services/locationAreaNotificationService');
    const response = await postAreaNotification(5);
    assert.equal(response.status, 200);
    assert.equal(received.url, 'http://go-internal.test/internal/v1/location/areas/5/notify');
    assert.equal(received.body, undefined);
    assert.equal(received.headers['X-Internal-API-Key'], 'unit-test-shared-key');
    assert.equal(received.headers['Content-Type'], 'application/json');

    delete process.env.GO_INTERNAL_API_KEY;
    assert.throws(() => postAreaNotification(5), /GO_INTERNAL_API_KEY is not configured/);
    process.env.GO_INTERNAL_API_KEY = 'unit-test-shared-key';
    delete process.env.GO_BACKEND_URL;
    assert.throws(() => postAreaNotification(5), /GO_BACKEND_URL is not configured/);

    process.env.GO_INTERNAL_API_KEY = 'unit-test-shared-key';
    process.env.GO_BACKEND_URL = 'http://go-internal.test/';
    await testOutboxRetry({ axios, processNotificationOutbox });
    console.log('Location notification API contract passed.');
  } finally {
    if (oldUrl === undefined) delete process.env.GO_BACKEND_URL;
    else process.env.GO_BACKEND_URL = oldUrl;
    if (oldKey === undefined) delete process.env.GO_INTERNAL_API_KEY;
    else process.env.GO_INTERNAL_API_KEY = oldKey;
    axios.post = originalPost;
  }
}

async function testOutboxRetry({ axios, processNotificationOutbox }) {
  const { pool } = require('./src/config/pg');
  const originalConnect = pool.connect;
  const originalQuery = pool.query;
  const originalPost = axios.post;
  const originalError = console.error;
  const originalInfo = console.info;
  const bookkeeping = [];
  let claimCount = 0;
  let requestCount = 0;
  pool.connect = async () => ({
    query: async (sql) => {
      if (sql.includes('WITH candidate')) {
        claimCount += 1;
        return { rows: [{ id: 91, area_id: 5, attempts: claimCount - 1 }] };
      }
      return { rows: [] };
    },
    release() {},
  });
  pool.query = async (sql, params) => { bookkeeping.push({ sql, params }); return { rows: [] }; };
  axios.post = async () => {
    requestCount += 1;
    if (requestCount === 1) throw new Error('temporary Go outage');
    return { status: 200, data: { success: true } };
  };
  console.error = () => {};
  console.info = () => {};

  try {
    await processNotificationOutbox({ outboxId: 91 });
    assert.equal(bookkeeping.length, 1, 'failed Go request must be recorded for retry');
    assert.match(bookkeeping[0].sql, /SET attempts = \$2, next_attempt_at/);
    assert.equal(bookkeeping[0].params[0], 91);
    assert.equal(bookkeeping[0].params[1], 1);
    assert.equal(bookkeeping[0].params[2], 2000);
    await processNotificationOutbox({ outboxId: 91 });
    assert.equal(requestCount, 2, 'retry must call Go again');
    assert.match(bookkeeping[1].sql, /SET status = 'sent'/);
  } finally {
    pool.connect = originalConnect;
    pool.query = originalQuery;
    axios.post = originalPost;
    console.error = originalError;
    console.info = originalInfo;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
