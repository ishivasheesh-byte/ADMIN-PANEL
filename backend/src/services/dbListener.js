const { Client } = require('pg');
const { pool } = require('../config/pg');
const { broadcastToAdmins } = require('../config/socket');

const CHANNEL = 'torkk_admin_events';

// Installs triggers on the shared rides / sos_events tables. The customer-app Go
// backend writes those tables; the triggers fire pg_notify so the admin panel can
// reflect app-side actions (ride request/accept/start/complete/SOS) in real time
// WITHOUT touching the app backend. Idempotent — safe to run on every boot.
const TRIGGER_DDL = `
-- Keep admin-only ledgers derived from the app backend's source-of-truth
-- tables. This lets the Go mobile API remain unchanged while the admin API can
-- display app payments and driver earnings from its existing ledger tables.
CREATE OR REPLACE FUNCTION sync_torkk_payment_ledger() RETURNS trigger AS $torkk$
DECLARE
  customer_id_text text;
  transaction_id_text text;
  source_transaction_id_text text;
BEGIN
  IF NEW.status <> 'completed' THEN
    RETURN NEW;
  END IF;

  SELECT id::text INTO customer_id_text FROM users WHERE phone = NEW.customer_phone;
  source_transaction_id_text := COALESCE(NULLIF(NEW.transaction_id, ''), 'not-provided');
  -- App seed/test data can reuse transaction IDs. The admin ledger requires a
  -- unique ID, so use the ride ID as the stable ledger key and retain the app
  -- transaction reference in the description.
  transaction_id_text := 'app_ride_' || NEW.id::text;

  INSERT INTO payments (
    id, transaction_id, ride_id, customer_id, driver_id, type, amount, fee,
    net_amount, method, status, description, created_at, updated_at
  ) VALUES (
    'app_payment_' || NEW.id::text,
    transaction_id_text,
    NEW.id::text,
    customer_id_text,
    CASE WHEN NEW.driver_id IS NULL THEN NULL ELSE NEW.driver_id::text END,
    'ride_payment',
    COALESCE(NEW.estimated_fare, 0)::float8,
    0,
    COALESCE(NEW.estimated_fare, 0)::float8,
    COALESCE(NULLIF(NEW.upi_id, ''), 'app'),
    'completed',
    'Synced from mobile app ride; transaction ' || source_transaction_id_text,
    NOW(), NOW()
  ) ON CONFLICT (transaction_id) DO UPDATE SET
    ride_id = EXCLUDED.ride_id,
    customer_id = EXCLUDED.customer_id,
    driver_id = EXCLUDED.driver_id,
    amount = EXCLUDED.amount,
    net_amount = EXCLUDED.net_amount,
    method = EXCLUDED.method,
    status = EXCLUDED.status,
    updated_at = NOW();

  RETURN NEW;
END;
$torkk$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sync_torkk_driver_wallet_ledger() RETURNS trigger AS $torkk$
DECLARE
  earning_amount float8;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    earning_amount := COALESCE(NEW.total_earnings, 0) - COALESCE(OLD.total_earnings, 0);
    IF earning_amount > 0 THEN
      INSERT INTO driver_wallet_transactions (
        id, wallet_id, driver_id, type, amount, balance_after, method, status,
        reference, description, created_at
      ) VALUES (
        'app_earning_' || md5(clock_timestamp()::text || random()::text || NEW.driver_id::text),
        NEW.wallet_id::text,
        NEW.driver_id::text,
        'earning', earning_amount, COALESCE(NEW.balance, 0)::float8,
        'app', 'completed', 'wallet_' || NEW.wallet_id::text,
        'Synced from mobile app driver earnings', NOW()
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$torkk$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION notify_torkk_admin_event() RETURNS trigger AS $torkk$
BEGIN
  PERFORM pg_notify(
    'torkk_admin_events',
    json_build_object(
      'table', TG_TABLE_NAME,
      'op', TG_OP,
      'row', row_to_json(COALESCE(NEW, OLD))
    )::text
  );
  RETURN COALESCE(NEW, OLD);
END;
$torkk$ LANGUAGE plpgsql;

DO $torkk$
DECLARE
  table_name text;
  trigger_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'drivers', 'vehicles', 'driver_documents', 'driver_locations',
    'driver_wallets', 'customer_wallets', 'rides', 'sos_events'
  ] LOOP
    -- Older deployments may not yet have every optional app table. Skip missing
    -- tables so starting the admin API does not fail because of a trigger.
    IF to_regclass(format('%I.%I', current_schema(), table_name)) IS NOT NULL THEN
      trigger_name := format('trg_torkk_admin_%s_notify', table_name);
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', trigger_name, table_name);
      EXECUTE format(
        'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event()',
        trigger_name,
        table_name
      );
    END IF;
  END LOOP;
END;
$torkk$;

DROP TRIGGER IF EXISTS trg_torkk_payment_ledger ON rides;
CREATE TRIGGER trg_torkk_payment_ledger
  AFTER INSERT OR UPDATE OF status, transaction_id, upi_id, estimated_fare, driver_id ON rides
  FOR EACH ROW EXECUTE FUNCTION sync_torkk_payment_ledger();

DROP TRIGGER IF EXISTS trg_torkk_driver_wallet_ledger ON driver_wallets;
CREATE TRIGGER trg_torkk_driver_wallet_ledger
  AFTER UPDATE OF total_earnings ON driver_wallets
  FOR EACH ROW EXECUTE FUNCTION sync_torkk_driver_wallet_ledger();

-- One-time, idempotent backfill for rides and wallet balances created before
-- these triggers existed.
UPDATE payments
SET transaction_id = 'app_ride_' || ride_id
WHERE id LIKE 'app_payment_%'
  AND transaction_id NOT LIKE 'app_ride_%';

INSERT INTO payments (
  id, transaction_id, ride_id, customer_id, driver_id, type, amount, fee,
  net_amount, method, status, description, created_at, updated_at
)
SELECT
  'app_payment_' || r.id::text,
  'app_ride_' || r.id::text,
  r.id::text,
  u.id::text,
  CASE WHEN r.driver_id IS NULL THEN NULL ELSE r.driver_id::text END,
  'ride_payment', COALESCE(r.estimated_fare, 0)::float8, 0,
  COALESCE(r.estimated_fare, 0)::float8, COALESCE(NULLIF(r.upi_id, ''), 'app'),
  'completed', 'Synced from existing mobile app ride; transaction ' || COALESCE(NULLIF(r.transaction_id, ''), 'not-provided'), r.updated_at, NOW()
FROM rides r
LEFT JOIN users u ON u.phone = r.customer_phone
WHERE r.status = 'completed'
ON CONFLICT (transaction_id) DO UPDATE SET
  ride_id = EXCLUDED.ride_id,
  customer_id = EXCLUDED.customer_id,
  driver_id = EXCLUDED.driver_id,
  amount = EXCLUDED.amount,
  net_amount = EXCLUDED.net_amount,
  method = EXCLUDED.method,
  status = EXCLUDED.status,
  updated_at = NOW();

INSERT INTO driver_wallet_transactions (
  id, wallet_id, driver_id, type, amount, balance_after, method, status,
  reference, description, created_at
)
SELECT
  'app_wallet_opening_' || dw.wallet_id::text,
  dw.wallet_id::text, dw.driver_id::text, 'earning',
  COALESCE(dw.total_earnings, 0)::float8, COALESCE(dw.balance, 0)::float8,
  'app', 'completed', 'wallet_' || dw.wallet_id::text,
  'Synced opening balance from mobile app', NOW()
FROM driver_wallets dw
WHERE COALESCE(dw.total_earnings, 0) > 0
  AND NOT EXISTS (
    SELECT 1 FROM driver_wallet_transactions dwt
    WHERE dwt.reference = 'wallet_' || dw.wallet_id::text
      AND dwt.description = 'Synced opening balance from mobile app'
  );
`;

async function ensureTriggers() {
  await pool.query(TRIGGER_DDL);
}

function handleNotification(payload) {
  let event;
  try {
    event = JSON.parse(payload);
  } catch (err) {
    console.error('dbListener: failed to parse payload:', err.message);
    return;
  }

  const row = event.row || {};
  const recordId = row.id ?? row.driver_id ?? row.customer_id ?? row.ride_id ?? null;
  if (event.table === 'rides') {
    broadcastToAdmins('ride:update', {
      rideId: recordId,
      status: row.status,
      driverId: row.driver_id,
      source: 'db',
    });
  }

  broadcastToAdmins('db:change', {
    table: event.table,
    op: event.op,
    id: recordId,
    rideId: row.ride_id != null ? row.ride_id : row.id,
    status: row.status,
    driverId: row.driver_id,
  });
}

function startDbListener() {
  ensureTriggers()
    .then(() => console.log('dbListener: DB change triggers ensured'))
    .catch((err) => console.error('dbListener: failed to install DB triggers:', err.message));

  const connect = () => {
    const client = new Client(pool.options);
    let retried = false;
    const scheduleReconnect = (msg) => {
      if (retried) return;
      retried = true;
      console.warn(`dbListener: ${msg} — reconnecting in 5s`);
      setTimeout(connect, 5000);
    };

    client.on('error', (err) => {
      console.error('dbListener: connection error:', err.message);
      scheduleReconnect('connection error');
    });
    client.on('end', () => scheduleReconnect('disconnected'));
    client.on('notification', (msg) => {
      if (msg.channel === CHANNEL) handleNotification(msg.payload);
    });

    client.connect()
      .then(async () => {
        await client.query(`LISTEN ${CHANNEL}`);
        console.log(`dbListener: listening on "${CHANNEL}"`);
      })
      .catch((err) => {
        console.error('dbListener: connect failed:', err.message);
        scheduleReconnect('connect failed');
      });
  };

  connect();
}

module.exports = { startDbListener, ensureTriggers };
