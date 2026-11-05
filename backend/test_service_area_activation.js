const assert = require('node:assert/strict');
const { createServiceAreaController } = require('./src/controllers/serviceAreaController');

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

async function runActivation({ updateRows, existingRows = [], outboxRows = [{ id: 42 }] }) {
  let committed = false;
  let notificationSawCommit = false;
  const statements = [];
  const controller = createServiceAreaController({
    query: async () => ({ rows: [] }),
    tx: async (callback) => {
      const result = await callback({
        query: async (sql) => {
          statements.push(sql);
          if (sql.includes('UPDATE service_areas')) return { rows: updateRows };
          if (sql.includes('SELECT id, name')) return { rows: existingRows };
          if (sql.includes('INSERT INTO location_area_notification_outbox')) return { rows: outboxRows };
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      });
      committed = true;
      return result;
    },
    processNotificationOutbox: async ({ outboxId }) => {
      notificationSawCommit = committed;
      assert.equal(outboxId, 42);
    },
  });
  const res = mockResponse();
  let nextError;
  await controller.activate({ params: { id: '5' } }, res, (error) => { nextError = error; });
  if (nextError) throw nextError;
  return { res, committed, notificationSawCommit, statements };
}

async function main() {
  const area = { id: '5', name: 'Indiranagar', isActive: true };
  const activated = await runActivation({ updateRows: [area] });
  assert.equal(activated.res.statusCode, 200);
  assert.equal(activated.res.body.data.id, '5');
  assert.equal(activated.notificationSawCommit, true, 'Go notification must run after transaction commit');
  assert.equal(activated.statements.length, 2, 'activation and outbox entry must be in one transaction');

  const unchanged = await runActivation({ updateRows: [], existingRows: [{ ...area, isActive: true }] });
  assert.equal(unchanged.res.statusCode, 200);
  assert.equal(unchanged.notificationSawCommit, false, 'already-active areas must not trigger a duplicate notification');
  assert.equal(unchanged.statements.length, 2, 'already-active areas are read without creating an outbox row');

  const missing = await runActivation({ updateRows: [], existingRows: [] });
  assert.equal(missing.res.statusCode, 404);
  assert.equal(missing.notificationSawCommit, false, 'missing areas must not trigger notifications');

  let notificationCalls = 0;
  let activationError;
  const failedController = createServiceAreaController({
    query: async () => ({ rows: [] }),
    tx: async () => { throw new Error('database commit failed'); },
    processNotificationOutbox: async () => { notificationCalls += 1; },
  });
  await failedController.activate({ params: { id: '5' } }, mockResponse(), (error) => { activationError = error; });
  assert.match(activationError.message, /database commit failed/);
  assert.equal(notificationCalls, 0, 'failed database transaction must not call Go');

  console.log('Service area post-commit activation flow passed.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
