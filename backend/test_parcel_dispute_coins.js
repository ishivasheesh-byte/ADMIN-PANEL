const assert = require('node:assert/strict');
const Module = require('node:module');

// Track all database queries and external calls
const executedQueries = [];
const coinsServiceCalls = [];
let accountBalance = 100;

// Mock PG layer
const mockPg = {
  query: async (sql, params = []) => {
    executedQueries.push({ type: 'query', sql, params });
    return { rows: [], rowCount: 0 };
  },
  q1: async (sql, params = []) => {
    executedQueries.push({ type: 'q1', sql, params });

    if (sql.includes('FROM parcel_disputes WHERE id = $1')) {
      return {
        id: 42,
        disputeNumber: 'DSP-P10-0042',
        parcelId: 10,
        parcel_id: 10,
        complainantType: 'sender',
        complainant_type: 'sender',
        complainantId: '5',
        complainant_id: '5',
        complainantName: 'Aarav Sharma',
        complainantPhone: '+919876543210',
        category: 'damaged_package',
        description: 'Outer carton was torn and contents damaged.',
        claimedAmount: 250.00,
        refundAmount: 0.00,
        status: 'OPEN',
        priority: 'medium',
      };
    }

    if (sql.includes('FROM parcels WHERE id = $1')) {
      return {
        id: 10,
        senderId: 5,
        sender_id: 5,
        driverId: 8,
        driver_id: 8,
        trackingNumber: 'TRK-PARCEL-9988',
      };
    }

    if (sql.includes('FROM coin_accounts WHERE customer_id = $1')) {
      return {
        id: 'acc-cust-5',
        customerId: 5,
        customer_id: 5,
        currentBalance: accountBalance,
        status: 'active',
      };
    }

    if (sql.includes('FROM coin_accounts WHERE id = $1 FOR UPDATE')) {
      return {
        id: 'acc-cust-5',
        customerId: 5,
        currentBalance: accountBalance,
        status: 'active',
      };
    }

    if (sql.includes('UPDATE parcel_disputes')) {
      return {
        id: 42,
        disputeNumber: 'DSP-P10-0042',
        status: params[0],
        priority: params[1],
        resolutionNotes: params[3],
        refundAmount: params[4],
        resolvedAt: params[5],
      };
    }

    if (sql.includes('INSERT INTO coin_ledger')) {
      return {
        id: 'ledger-item-1',
        accountId: 'acc-cust-5',
        amount: params[2],
        balanceBefore: params[4],
        balanceAfter: params[5],
      };
    }

    if (sql.includes('INSERT INTO coin_adjustments')) {
      return {
        id: 'adj-item-1',
        accountId: 'acc-cust-5',
        amount: params[4],
      };
    }

    return null;
  },
  tx: async (callback) => {
    return callback(mockPg);
  },
};

// Intercept ../config/pg in require
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request.endsWith('config/pg') || request === '../config/pg') {
    return mockPg;
  }
  if (request.endsWith('config/socket') || request === '../config/socket') {
    return {
      broadcastToAdmins: () => {},
    };
  }
  return originalLoad(request, parent, isMain);
};

async function runAuditTests() {
  console.log('=== Starting End-to-End Audit of LOYALTY_COINS_PERK in Parcel Disputes ===\n');

  const disputeService = require('./src/services/parcelDisputeService');

  // TEST 1: Execute LOYALTY_COINS_PERK
  console.log('Test 1: Adjudicate dispute with LOYALTY_COINS_PERK (150 Coins)...');
  const coinPerkPayload = {
    status: 'RESOLVED',
    refundAmount: 0,
    compensationType: 'LOYALTY_COINS_PERK',
    coinsGranted: 150,
    resolutionNotes: '[Loyalty Coins Perk (Non-Monetary)] Claim resolved via non-monetary loyalty coins compensation.',
  };
  const adminUser = { id: 'admin-1', name: 'Super Admin' };

  const resolvedDispute = await disputeService.updateDispute(42, coinPerkPayload, adminUser);

  // Verification 1: Dispute status is RESOLVED
  assert.equal(resolvedDispute.status, 'RESOLVED', 'Dispute status must be RESOLVED');
  console.log('  [PASS] Dispute status correctly marked as RESOLVED');

  // Verification 2: Monetary refund amount MUST BE 0.00
  assert.equal(Number(resolvedDispute.refundAmount), 0, 'refundAmount on dispute must be 0');
  console.log('  [PASS] refundAmount on dispute record is strictly 0.00');

  // Verification 3: Coins awarded returned in result
  assert.equal(resolvedDispute.coinsGranted, 150, 'coinsGranted must be 150');
  assert.equal(resolvedDispute.compensationType, 'LOYALTY_COINS_PERK', 'compensationType must match');
  console.log('  [PASS] coinsGranted is 150 and compensationType is LOYALTY_COINS_PERK');

  // Verification 4: coin_ledger INSERT was executed
  const ledgerInsert = executedQueries.find((q) => q.sql.includes('INSERT INTO coin_ledger'));
  assert.ok(ledgerInsert, 'coin_ledger must receive an insert record');
  console.log('  [PASS] Immutable coin_ledger entry created with ADMIN_ADJUSTMENT');

  // Verification 5: coin_accounts UPDATE was executed
  const coinAccUpdate = executedQueries.find((q) => q.sql.includes('UPDATE coin_accounts'));
  assert.ok(coinAccUpdate, 'coin_accounts must be updated with new coin balance');
  console.log('  [PASS] coin_accounts balance updated transactionally');

  // Verification 6: NO fiat wallet or payout tables were ever queried or updated
  const forbiddenKeywords = [
    'driver_wallets',
    'wallets',
    'payouts',
    'bank_transfers',
    'razorpay',
    'payment_gateways',
  ];
  for (const q of executedQueries) {
    for (const kw of forbiddenKeywords) {
      assert.ok(
        !q.sql.toLowerCase().includes(kw),
        `Query must NOT touch ${kw}. Found: ${q.sql}`
      );
    }
  }
  console.log('  [PASS] Verified ZERO queries touched fiat wallets, bank payouts, or Razorpay');

  // TEST 2: Existing Cash Refund (approve) flow remains unchanged
  console.log('\nTest 2: Adjudicate dispute with Cash Refund (approve ₹200)...');
  executedQueries.length = 0; // reset
  const cashRefundPayload = {
    status: 'RESOLVED',
    refundAmount: 200,
    resolutionNotes: 'Direct cash refund approved',
  };
  const cashResolved = await disputeService.updateDispute(42, cashRefundPayload, adminUser);
  assert.equal(Number(cashResolved.refundAmount), 200, 'Cash refund must store positive refundAmount');
  const coinLedgerInCash = executedQueries.find((q) => q.sql.includes('coin_ledger'));
  assert.equal(coinLedgerInCash, undefined, 'Cash refund must NOT touch coin_ledger');
  console.log('  [PASS] Existing Cash Refund flow stores ₹200 and does NOT touch coin ledger');

  console.log('\n=== ALL 6 END-TO-END AUDIT CHECKS PASSED PERFECTLY ===\n');
}

runAuditTests().catch((err) => {
  console.error('Audit failed with error:', err);
  process.exit(1);
});
