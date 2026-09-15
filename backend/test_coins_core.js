const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');

const originalLoad = Module._load;
const transactions = [];
Module._load = function load(request, parent, isMain) {
  if (request === '../config/pg' && parent.filename.endsWith('coinsService.js')) {
    return {
      query: async () => ({ rows: [], rowCount: 0 }),
      tx: async (callback) => {
        const calls = [];
        let eventReserved = false;
        const db = {
          q1: async (sql) => {
            calls.push(sql);
            if (sql.includes('FROM coin_reward_events')) {
              return eventReserved ? {
                id: 'event-1', eventKey: 'ride:1', accountId: 'account-1',
                status: 'requested', requestedAmount: 5, appliedAmount: 0,
              } : null;
            }
            if (sql.includes('FROM coin_accounts')) return {
              id: 'account-1', accountId: 'account-1', status: 'active', currentBalance: 10,
            };
            if (sql.includes('UPDATE coin_reward_events')) return { id: 'event-1', status: 'applied' };
            if (sql.includes('INSERT INTO coin_ledger')) return { id: 'ledger-1', balanceBefore: 10, balanceAfter: 15 };
            return null;
          },
          query: async (sql) => {
            calls.push(sql);
            if (sql.includes('INSERT INTO coin_reward_events')) eventReserved = true;
            return { rows: [], rowCount: 1 };
          },
        };
        transactions.push(calls);
        return callback(db);
      },
    };
  }
  return originalLoad(request, parent, isMain);
};

const service = require('./src/services/coinsService');
Module._load = originalLoad;

test('credit uses a locked account and immutable ledger fields', async () => {
  const result = await service.credit({ accountId: 'account-1', amount: 5, eventKey: 'ride:1' });
  assert.equal(result.ledger.id, 'ledger-1');
  const sql = transactions.at(-1).join('\n');
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /INSERT INTO coin_ledger/);
  assert.match(sql, /UPDATE coin_accounts/);
  assert.match(sql, /INSERT INTO coin_reward_events/);
});

test('debit, reversal, and expiry are exposed as internal transactional operations', () => {
  assert.equal(typeof service.debit, 'function');
  assert.equal(typeof service.reverse, 'function');
  assert.equal(typeof service.expire, 'function');
});

test('reversal requires a source ledger entry', async () => {
  assert.throws(
    () => service.reverse({ accountId: 'account-1', amount: 1, eventKey: 'reverse:1' }),
    /reversalOfId is required/,
  );
});

test('reversal locks and validates its source ledger entry', async () => {
  await assert.rejects(
    service.reverse({
      accountId: 'account-1', amount: 1, eventKey: 'reverse:missing',
      reversalOfId: 'ledger-missing',
    }),
    /Source ledger entry not found/,
  );
  const sql = transactions.at(-1).join('\n');
  assert.match(sql, /FROM coin_ledger WHERE id = \$1 FOR UPDATE/);
  assert.doesNotMatch(sql, /INSERT INTO coin_ledger/);
});

test('amounts must be positive integer loyalty units', async () => {
  await assert.rejects(
    service.credit({ accountId: 'account-1', amount: 1.5, eventKey: 'invalid:1' }),
    /positive integer/,
  );
});

test('debit rejects an insufficient balance before writing a ledger entry', async () => {
  await assert.rejects(
    service.debit({ accountId: 'account-1', amount: 11, eventKey: 'debit:too-large' }),
    /Insufficient coin balance/,
  );
  const sql = transactions.at(-1).join('\n');
  assert.match(sql, /SELECT \* FROM coin_accounts WHERE id = \$1 FOR UPDATE/);
  assert.doesNotMatch(sql, /INSERT INTO coin_ledger/);
});

test('expiry is a transactional debit and updates the expiry counter', async () => {
  const result = await service.expire({ accountId: 'account-1', amount: 2, eventKey: 'expiry:1' });
  assert.equal(result.ledger.id, 'ledger-1');
  const sql = transactions.at(-1).join('\n');
  assert.match(sql, /lifetime_expired/);
});

test('an explicitly zero redemption amount is not replaced by requestedAmount', async () => {
  await assert.rejects(
    service.redeem({
      accountId: 'account-1', rewardId: 'reward-1', amount: 0,
      requestedAmount: 5, redemptionKey: 'redeem:zero',
    }),
    /requestedAmount must be a positive integer/,
  );
});
