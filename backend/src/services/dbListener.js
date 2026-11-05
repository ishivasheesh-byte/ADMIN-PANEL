const { Client } = require('pg');
const { pool, q1 } = require('../config/pg');
const { broadcastToAdmins } = require('../config/socket');
const { invalidateDashboardCache } = require('../controllers/analyticsController');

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
  -- Explicitly drop driver_locations notify trigger to avoid high-frequency GPS ping storms
  IF to_regclass(format('%I.driver_locations', current_schema())) IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_torkk_admin_driver_locations_notify ON driver_locations';
  END IF;

  FOREACH table_name IN ARRAY ARRAY[
    'users', 'drivers', 'vehicles', 'driver_documents',
    'driver_wallets', 'customer_wallets', 'rides', 'sos_events', 'parcels'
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

async function forwardMobileSosAlert(row) {
  let ride = null;
  let customer = null;
  let driver = null;

  if (row.ride_id) {
    try {
      const rideData = await q1(`
        SELECT
          r.id,
          CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
          r.pickup_address AS "pickupAddress",
          r.pickup_lat AS "pickupLat",
          r.pickup_lng AS "pickupLng",
          c.id AS "customerId",
          c.full_name AS "customerName",
          c.phone AS "customerPhone",
          d.id AS "driverId",
          d.full_name AS "driverName",
          d.phone AS "driverPhone"
        FROM rides r
        LEFT JOIN users c ON c.phone = r.customer_phone
        LEFT JOIN drivers d ON d.id = r.driver_id
        WHERE r.id = $1
      `, [row.ride_id]);

      if (rideData) {
        ride = { id: rideData.id, rideNumber: rideData.rideNumber, pickupAddress: rideData.pickupAddress, pickupLat: rideData.pickupLat, pickupLng: rideData.pickupLng };
        customer = { id: rideData.customerId, name: rideData.customerName, phone: rideData.customerPhone || row.customer_phone };
        driver = rideData.driverId ? { id: rideData.driverId, name: rideData.driverName, phone: rideData.driverPhone } : null;
      }
    } catch (err) {
      console.error('dbListener: error querying ride context for SOS:', err.message);
    }
  } else if (row.customer_phone) {
    try {
      const userData = await q1(`SELECT id, full_name AS "name", phone FROM users WHERE phone = $1`, [row.customer_phone]);
      if (userData) {
        customer = { id: userData.id, name: userData.name, phone: userData.phone };
      }
    } catch (err) {
      console.error('dbListener: error querying customer context for SOS:', err.message);
    }
  }

  const rideNumber = ride?.rideNumber || (row.ride_id ? `RK-${String(row.ride_id).padStart(4, '0')}` : `#${row.id}`);
  const alertPayload = {
    sosId: row.id,
    rideId: rideNumber,
    rideIdRaw: String(row.ride_id || ''),
    triggeredBy: row.triggered_by || 'customer',
    triggererName: customer?.name || driver?.name || row.customer_phone || 'User',
    reason: row.reason || 'SOS Emergency Alert triggered from mobile app',
    location: {
      lat: row.lat != null ? Number(row.lat) : (ride?.pickupLat != null ? Number(ride.pickupLat) : null),
      lng: row.lng != null ? Number(row.lng) : (ride?.pickupLng != null ? Number(ride.pickupLng) : null),
      address: ride?.pickupAddress || null,
    },
    driver,
    customer: customer || { phone: row.customer_phone },
    priority: 'critical',
    status: row.status || 'active',
    timestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
  };

  // Emit the critical sos:alert and normalized ride.sos_triggered
  const { broadcastRideSosTriggered } = require('../config/socket');
  broadcastRideSosTriggered(alertPayload);

  // Emit live notification banner
  broadcastToAdmins('notification', {
    type: 'sos',
    title: 'SOS Emergency Triggered',
    message: `Emergency on ride ${rideNumber}: ${alertPayload.reason}`,
    priority: 'critical',
    timestamp: alertPayload.timestamp,
  });

  // Persist into ai_safety_alerts so operations center and health instantly reflect critical SOS
  try {
    const { recordAndEmitAlert } = require('./aiMonitoring/anomalyEngine');
    const { evaluateSosEvent } = require('./aiMonitoring/detectors/sosDetector');
    const { interpretSignal } = require('./aiMonitoring/aiInterpretationService');
    const sosSignal = evaluateSosEvent({
      sosId: row.id,
      rideId: row.ride_id,
      driverId: driver?.id,
      triggeredBy: row.triggered_by,
      reason: row.reason,
      location: alertPayload.location,
    });
    const interpreted = await interpretSignal(sosSignal);
    await recordAndEmitAlert(row.ride_id, driver?.id, interpreted);
  } catch (alertErr) {
    console.error('dbListener: failed to record AI safety alert for SOS:', alertErr.message);
  }

  // Persist into admin_notifications for all active admins
  try {
    const { createNotificationForAllAdmins } = require('../utils/adminNotificationHelper');
    await createNotificationForAllAdmins({
      type: 'system_alert',
      title: 'SOS Emergency Triggered',
      message: `Emergency on ride ${rideNumber}: ${alertPayload.reason}`,
      rideId: row.ride_id ? String(row.ride_id) : undefined,
      metadata: { sosId: row.id, rideId: row.ride_id, location: alertPayload.location },
    });
  } catch (err) {
    console.error('dbListener: failed to record admin notification for SOS:', err.message);
  }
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
    try {
      const { broadcastRideUpdated, broadcastRideStatusChanged } = require('../config/socket');
      broadcastRideUpdated(recordId, { status: row.status, driverId: row.driver_id, source: 'db' });
      if (row.status) {
        broadcastRideStatusChanged(recordId, row.status, { driverId: row.driver_id, source: 'db' });
      }
    } catch {}
  }

  if (event.table === 'parcels') {
    broadcastToAdmins('parcel:update', {
      parcelId: recordId,
      trackingNumber: row.tracking_number,
      status: row.status,
      driverId: row.driver_id,
      settlementStatus: row.settlement_status,
      source: 'db',
    });
  }

  if (event.table === 'sos_events' && event.op === 'INSERT') {
    forwardMobileSosAlert(row).catch((err) => {
      console.error('dbListener: failed to forward mobile SOS alert:', err.message);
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

  if (['drivers', 'driver_documents', 'vehicles'].includes(event.table)) {
    invalidateDashboardCache();
  }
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
