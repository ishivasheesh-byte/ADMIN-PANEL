-- =============================================================
-- 006_create_constraints.sql
-- Torkk Admin Panel — PL/pgSQL Functions & Triggers
-- =============================================================
-- Idempotent: CREATE OR REPLACE FUNCTION + DROP TRIGGER IF EXISTS.
--
-- Three production triggers:
--   1. notify_torkk_admin_event  — pg_notify for Socket.IO bridge
--   2. sync_torkk_payment_ledger — write ride completion to payments
--   3. sync_torkk_driver_wallet_ledger — write earnings to driver_wallet_transactions
--
-- Source: backend/src/services/dbListener.js (setupTriggers function)
-- =============================================================

-- ─── TRIGGER 1: Real-time notify for Socket.IO ───────────────
-- Fires after any INSERT, UPDATE, or DELETE on core mobile tables.
-- Sends a pg_notify on channel 'torkk_admin_events' so dbListener.js
-- can broadcast updates to connected admin browsers via Socket.IO.

CREATE OR REPLACE FUNCTION notify_torkk_admin_event()
RETURNS TRIGGER AS $$
DECLARE
  payload JSONB;
  row_data JSONB;
BEGIN
  -- Build row data from NEW or OLD depending on operation
  IF (TG_OP = 'DELETE') THEN
    row_data := to_jsonb(OLD);
  ELSE
    row_data := to_jsonb(NEW);
  END IF;

  payload := jsonb_build_object(
    'table',     TG_TABLE_NAME,
    'operation', TG_OP,
    'data',      row_data,
    'timestamp', extract(epoch FROM clock_timestamp())::bigint
  );

  -- Truncate payload to avoid pg_notify 8000-byte limit
  PERFORM pg_notify(
    'torkk_admin_events',
    left(payload::text, 7999)
  );

  IF (TG_OP = 'DELETE') THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Attach notify trigger to all mobile-origin / shared tables
DROP TRIGGER IF EXISTS trg_notify_users              ON users;
DROP TRIGGER IF EXISTS trg_notify_drivers            ON drivers;
DROP TRIGGER IF EXISTS trg_notify_vehicles           ON vehicles;
DROP TRIGGER IF EXISTS trg_notify_driver_docs        ON driver_documents;
DROP TRIGGER IF EXISTS trg_notify_driver_locations   ON driver_locations;
DROP TRIGGER IF EXISTS trg_notify_driver_wallets     ON driver_wallets;
DROP TRIGGER IF EXISTS trg_notify_customer_wallets   ON customer_wallets;
DROP TRIGGER IF EXISTS trg_notify_rides              ON rides;
DROP TRIGGER IF EXISTS trg_notify_sos_events         ON sos_events;

CREATE TRIGGER trg_notify_users
  AFTER INSERT OR UPDATE OR DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_drivers
  AFTER INSERT OR UPDATE OR DELETE ON drivers
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_vehicles
  AFTER INSERT OR UPDATE OR DELETE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_driver_docs
  AFTER INSERT OR UPDATE OR DELETE ON driver_documents
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_driver_locations
  AFTER INSERT OR UPDATE OR DELETE ON driver_locations
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_driver_wallets
  AFTER INSERT OR UPDATE OR DELETE ON driver_wallets
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_customer_wallets
  AFTER INSERT OR UPDATE OR DELETE ON customer_wallets
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_rides
  AFTER INSERT OR UPDATE OR DELETE ON rides
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE TRIGGER trg_notify_sos_events
  AFTER INSERT OR UPDATE OR DELETE ON sos_events
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

-- ─── TRIGGER 2: Sync ride completion to payments ledger ──────
-- Fires after a ride is updated. If status becomes 'completed',
-- inserts an idempotent payment record using the ride's transaction_id.
-- On conflict (same transaction_id already logged by app), updates amounts.
--
-- NOTE: Idempotent via ON CONFLICT (transaction_id). Safe to fire multiple times.
-- NOTE: Admin rideController.completeRide ALSO creates a payment with a different
--       TXN-... transaction_id — that is a SEPARATE record, not duplicated.

CREATE OR REPLACE FUNCTION sync_torkk_payment_ledger()
RETURNS TRIGGER AS $$
DECLARE
  customer_id_text TEXT;
  earning_amount   NUMERIC(12,2);
  platform_fee     NUMERIC(12,2);
  payment_method_val TEXT;
BEGIN
  -- Only process when status changes to 'completed'
  IF NEW.status <> 'completed' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'completed' THEN
    RETURN NEW; -- Already processed
  END IF;

  -- Resolve customer id (TEXT) from phone
  SELECT id::text INTO customer_id_text
  FROM users
  WHERE phone = NEW.customer_phone
  LIMIT 1;

  -- Calculate amounts
  earning_amount   := COALESCE(NEW.driver_earnings, 0);
  platform_fee     := COALESCE(NEW.estimated_fare, 0) - earning_amount;
  IF platform_fee < 0 THEN platform_fee := 0; END IF;

  payment_method_val := COALESCE(NEW.payment_method, 'cash');

  -- Upsert into payments (idempotent)
  INSERT INTO payments (
    id,
    transaction_id,
    ride_id,
    customer_id,
    driver_id,
    type,
    amount,
    fee,
    net_amount,
    method,
    status,
    description,
    created_at,
    updated_at
  ) VALUES (
    'app_payment_' || NEW.id::text,
    'app_ride_' || NEW.id::text,
    NEW.id::text,
    customer_id_text,
    CASE WHEN NEW.driver_id IS NOT NULL THEN NEW.driver_id::text ELSE NULL END,
    'ride_payment',
    COALESCE(NEW.estimated_fare, 0),
    platform_fee,
    earning_amount,
    payment_method_val,
    'completed',
    'Ride #' || NEW.id::text || ' - Auto-synced from mobile app',
    NOW(),
    NOW()
  )
  ON CONFLICT (transaction_id) DO UPDATE
    SET
      amount     = EXCLUDED.amount,
      fee        = EXCLUDED.fee,
      net_amount = EXCLUDED.net_amount,
      updated_at = NOW();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_payment_ledger ON rides;

CREATE TRIGGER trg_sync_payment_ledger
  AFTER INSERT OR UPDATE OF status, transaction_id, upi_id, estimated_fare, driver_id
  ON rides
  FOR EACH ROW EXECUTE FUNCTION sync_torkk_payment_ledger();

-- ─── TRIGGER 3: Sync driver wallet updates to earnings ledger ─
-- Fires after driver_wallets.total_earnings is updated.
-- Writes a new row in driver_wallet_transactions.
--
-- NOTE: Uses md5(clock_timestamp()...) for ID — NOT idempotent.
-- If two concurrent updates happen, two rows will be created.
-- This matches the existing production behavior (dbListener.js).

CREATE OR REPLACE FUNCTION sync_torkk_driver_wallet_ledger()
RETURNS TRIGGER AS $$
DECLARE
  earning_amount  NUMERIC(12,2);
  new_balance     NUMERIC(12,2);
BEGIN
  -- Only fire if total_earnings increased
  earning_amount := NEW.total_earnings - COALESCE(OLD.total_earnings, 0);
  IF earning_amount <= 0 THEN
    RETURN NEW;
  END IF;

  new_balance := NEW.balance;

  INSERT INTO driver_wallet_transactions (
    id,
    wallet_id,
    driver_id,
    type,
    amount,
    balance_after,
    status,
    description,
    created_at
  ) VALUES (
    -- Unique ID: cannot be truly idempotent without a ride_id FK
    'app_earning_' || md5(
      clock_timestamp()::text ||
      random()::text ||
      NEW.driver_id::text
    ),
    NEW.wallet_id::text,
    NEW.driver_id::text,
    'earning',
    earning_amount,
    new_balance,
    'completed',
    'Ride earnings auto-synced',
    NOW()
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_driver_wallet_ledger ON driver_wallets;

CREATE TRIGGER trg_sync_driver_wallet_ledger
  AFTER UPDATE OF total_earnings ON driver_wallets
  FOR EACH ROW EXECUTE FUNCTION sync_torkk_driver_wallet_ledger();

-- ─── Automatic updated_at stamps ────────────────────────────
-- Many tables have updated_at columns but no auto-update trigger.
-- This ensures updated_at stays current on every row change.

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to tables that have updated_at columns
DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'users', 'drivers', 'driver_wallets', 'customer_wallets', 'rides', 'payments'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_set_updated_at ON %I',
      tbl
    );
    EXECUTE format(
      'CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON %I '
      'FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      tbl
    );
  END LOOP;
END;
$$;

DO $$ BEGIN
  RAISE NOTICE '006_create_constraints.sql: triggers and functions installed.';
END $$;
