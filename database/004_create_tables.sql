-- =============================================================
-- 004_create_tables.sql
-- Torkk Admin Panel — All 43 Production Tables
-- =============================================================
-- Idempotent: CREATE TABLE IF NOT EXISTS everywhere.
-- No DROP TABLE, no TRUNCATE, no destructive operations.
--
-- ARCHITECTURE NOTES:
--   • users.id             → SERIAL (INTEGER) primary key
--   • drivers.id           → SERIAL (INTEGER) primary key
--   • rides.id             → SERIAL (INTEGER) primary key
--   • All admin-owned Prisma tables use TEXT primary keys (cuid)
--   • Mobile-origin tables join by INTEGER id or VARCHAR phone
--   • Admin-origin ledger tables store ride_id/driver_id as TEXT
--     (= integer::text) matching Prisma String fields
--   • Financial amounts use NUMERIC(12,2), not FLOAT, for exactness
-- =============================================================

-- ─── GROUP 1: Mobile-Origin / Go-Backend Tables ──────────────

-- 1. users (canonical customer table — also queried by admin panel)
CREATE TABLE IF NOT EXISTS users (
  id                       SERIAL            PRIMARY KEY,
  phone                    VARCHAR(20)       UNIQUE NOT NULL,
  full_name                VARCHAR(100),
  email                    VARCHAR(255),
  gender                   VARCHAR(20),
  dob                      VARCHAR(50),
  aadhaar_number           VARCHAR(30),
  profile_photo_url        TEXT,
  has_biometric            BOOLEAN           DEFAULT FALSE,
  current_latitude         DECIMAL(10,8),
  current_longitude        DECIMAL(11,8),
  current_location_address TEXT,
  city                     VARCHAR(100),
  is_active                BOOLEAN           DEFAULT TRUE,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE users IS
  'Canonical customer/rider table shared with Go mobile backend. '
  'Admin panel queries this directly. '
  'Do NOT create a "customers" table or view — active code only references users.';

-- 2. drivers
CREATE TABLE IF NOT EXISTS drivers (
  id                       SERIAL            PRIMARY KEY,
  full_name                VARCHAR(100),
  phone                    VARCHAR(20)       UNIQUE NOT NULL,
  email                    VARCHAR(100),
  gender                   VARCHAR(20),
  dob                      VARCHAR(50),
  aadhaar_number           VARCHAR(30)       UNIQUE,
  pan_number               VARCHAR(20)       UNIQUE,
  driving_licence_number   VARCHAR(50)       UNIQUE,
  rc_number                VARCHAR(50)       UNIQUE,
  profile_photo_url        TEXT,
  is_verified              BOOLEAN           DEFAULT FALSE,
  rating                   DECIMAL(3,2)      DEFAULT 5.00,
  is_active                BOOLEAN           DEFAULT TRUE,
  vehicle_type             VARCHAR(50),
  fcm_token                TEXT,
  is_online                BOOLEAN           DEFAULT FALSE,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

-- 3. vehicles
CREATE TABLE IF NOT EXISTS vehicles (
  id                       SERIAL            PRIMARY KEY,
  driver_id                INTEGER           NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  vehicle_type             VARCHAR(50)       NOT NULL,
  plate_number             VARCHAR(30)       UNIQUE NOT NULL,
  model                    VARCHAR(100),
  insurance_provider       VARCHAR(120),
  insurance_policy_number  VARCHAR(80),
  insurance_expiry_date    DATE,
  created_at               TIMESTAMP         DEFAULT NOW()
);

-- 4. driver_locations (one row per driver, upserted on every GPS update)
CREATE TABLE IF NOT EXISTS driver_locations (
  driver_id                INTEGER           PRIMARY KEY REFERENCES drivers(id) ON DELETE CASCADE,
  latitude                 DECIMAL(10,8),
  longitude                DECIMAL(11,8),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

-- 5. driver_documents (KYC)
CREATE TABLE IF NOT EXISTS driver_documents (
  doc_id                   SERIAL            PRIMARY KEY,
  driver_id                INTEGER           NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  doc_type                 VARCHAR(50),      -- DRIVING_LICENCE, AADHAAR, RC_BOOK, POLICE_CLEARANCE
  extracted_data           JSONB,
  verification_status      VARCHAR(20)       DEFAULT 'PENDING',   -- PENDING, APPROVED, REJECTED, RE_UPLOAD
  uploaded_at              TIMESTAMP         DEFAULT NOW()
);

-- 6. driver_wallets
CREATE TABLE IF NOT EXISTS driver_wallets (
  wallet_id                SERIAL            PRIMARY KEY, -- Primary key is wallet_id (matches backend controllers)
  driver_id                INTEGER           UNIQUE NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  balance                  NUMERIC(12,2)     DEFAULT 0.00,
  total_earnings           NUMERIC(12,2)     DEFAULT 0.00,
  last_settled_at          TIMESTAMP,
  updated_at               TIMESTAMP         DEFAULT NOW()
);

-- 7. customer_wallets
CREATE TABLE IF NOT EXISTS customer_wallets (
  id                       SERIAL            PRIMARY KEY,
  customer_phone           VARCHAR(20)       UNIQUE NOT NULL REFERENCES users(phone) ON DELETE CASCADE,
  balance                  NUMERIC(12,2)     DEFAULT 0.00,
  updated_at               TIMESTAMP         DEFAULT NOW(),
  created_at               TIMESTAMP         DEFAULT NOW()
);

-- 8. customer_wallet_transactions
CREATE TABLE IF NOT EXISTS customer_wallet_transactions (
  id                       SERIAL            PRIMARY KEY,
  customer_phone           VARCHAR(20)       REFERENCES users(phone) ON DELETE SET NULL,
  type                     VARCHAR(30),      -- topup, withdrawal, payment, refund, bonus
  amount                   NUMERIC(12,2)     NOT NULL,
  balance_after            NUMERIC(12,2),
  description              TEXT,
  razorpay_payment_id      VARCHAR(100),
  status                   VARCHAR(20)       DEFAULT 'completed',
  created_at               TIMESTAMP         DEFAULT NOW()
);

-- 9. rides (core operational table)
CREATE TABLE IF NOT EXISTS rides (
  id                       SERIAL            PRIMARY KEY,
  customer_phone           VARCHAR(20)       REFERENCES users(phone) ON DELETE SET NULL,
  driver_id                INTEGER           REFERENCES drivers(id) ON DELETE SET NULL,
  pickup_lat               DECIMAL(10,8),
  pickup_lng               DECIMAL(11,8),
  pickup_address           TEXT,
  drop_lat                 DECIMAL(10,8),
  drop_lng                 DECIMAL(11,8),
  drop_address             TEXT,
  vehicle_type             VARCHAR(50),
  distance_km              DECIMAL(8,3),
  estimated_fare           NUMERIC(10,2),
  driver_earnings          NUMERIC(10,2),
  status                   VARCHAR(50)       DEFAULT 'requested',
  -- statuses: requested, searching, driver_assigned, driver_arriving,
  --           arrived_pickup, waiting_for_otp, accepted, in_progress,
  --           completed, cancelled, expired
  transaction_id           VARCHAR(100),
  upi_id                   VARCHAR(100),
  pickup_otp               VARCHAR(10),
  payment_method           VARCHAR(20),      -- cash, wallet, upi, card
  is_picked_up             INTEGER           DEFAULT 0,
  is_dropped               INTEGER           DEFAULT 0,
  male_passengers          INTEGER           DEFAULT 0,
  female_passengers        INTEGER           DEFAULT 0,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE rides IS
  'rideNumber is always derived: CONCAT(''RK-'', LPAD(id::text, 4, ''0'')). '
  'It is never stored. customer_phone FK links to users(phone) for mobile compat. '
  'Admin payment ledger and ride_events store ride_id as TEXT (id::text).';

-- 10. sos_events
CREATE TABLE IF NOT EXISTS sos_events (
  id                       SERIAL            PRIMARY KEY,
  ride_id                  INTEGER           REFERENCES rides(id) ON DELETE SET NULL,
  customer_phone           VARCHAR(20)       REFERENCES users(phone) ON DELETE SET NULL,
  lat                      DECIMAL(10,8),
  lng                      DECIMAL(11,8),
  status                   VARCHAR(30)       DEFAULT 'active',    -- active, acknowledged, resolved, false_alarm
  reason                   TEXT,
  resolution               TEXT,
  notes                    TEXT,
  triggered_by             VARCHAR(20)       DEFAULT 'customer',  -- customer, admin, system
  priority                 VARCHAR(20)       DEFAULT 'critical',
  acknowledged_at          TIMESTAMP,
  resolved_at              TIMESTAMP,
  created_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE sos_events IS
  'ride_id is INTEGER FK (raw SQL join). driver is derived via rides.driver_id. '
  'reason/resolution/notes added for full admin triage lifecycle.';

-- 11. emergency_contacts (mobile Go backend writes; admin SOS responds)
CREATE TABLE IF NOT EXISTS emergency_contacts (
  id                       SERIAL            PRIMARY KEY,
  customer_phone           VARCHAR(20)       REFERENCES users(phone) ON DELETE CASCADE,
  contact_phone            VARCHAR(20)       NOT NULL,
  contact_name             VARCHAR(100),
  created_at               TIMESTAMP         DEFAULT NOW(),
  UNIQUE(customer_phone, contact_phone)
);

-- 12. otp_storage (mobile authentication)
CREATE TABLE IF NOT EXISTS otp_storage (
  phone                    VARCHAR(20)       PRIMARY KEY,
  otp                      VARCHAR(10)       NOT NULL,
  created_at               TIMESTAMP         DEFAULT NOW()
);

-- 13. fcm_tokens (customer/driver push tokens — raw SQL by pushService)
CREATE TABLE IF NOT EXISTS fcm_tokens (
  id                       SERIAL            PRIMARY KEY,
  phone                    VARCHAR(20)       NOT NULL,
  user_type                VARCHAR(20)       DEFAULT 'driver',   -- driver, customer
  fcm_token                TEXT              NOT NULL,
  updated_at               TIMESTAMP         DEFAULT NOW(),
  UNIQUE(phone, user_type)
);

-- ─── GROUP 2: Admin-Owned Prisma Tables ──────────────────────
-- Primary keys are TEXT (cuid-compatible) because Prisma uses
-- @id @default(cuid()) which maps to String → TEXT in PostgreSQL.

-- 14. roles
CREATE TABLE IF NOT EXISTS roles (
  id                       TEXT              PRIMARY KEY,
  name                     TEXT              UNIQUE NOT NULL,
  description              TEXT,
  is_system                BOOLEAN           DEFAULT FALSE,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 15. permissions
CREATE TABLE IF NOT EXISTS permissions (
  id                       TEXT              PRIMARY KEY,
  name                     TEXT              UNIQUE NOT NULL,
  description              TEXT,
  module                   TEXT              NOT NULL,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

-- 16. role_permissions
CREATE TABLE IF NOT EXISTS role_permissions (
  id                       TEXT              PRIMARY KEY,
  role_id                  TEXT              NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id            TEXT              NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  UNIQUE(role_id, permission_id)
);

-- 17. admins
CREATE TABLE IF NOT EXISTS admins (
  id                       TEXT              PRIMARY KEY,
  email                    TEXT              UNIQUE NOT NULL,
  password_hash            TEXT              NOT NULL,
  name                     TEXT              NOT NULL,
  role_id                  TEXT              NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  phone                    TEXT,
  avatar_url               TEXT,
  last_login_at            TIMESTAMP(3),
  last_login_ip            TEXT,
  is_active                BOOLEAN           DEFAULT TRUE,
  theme                    TEXT              DEFAULT 'light',
  email_notifications      BOOLEAN           DEFAULT TRUE,
  push_notifications       BOOLEAN           DEFAULT TRUE,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 18. refresh_tokens
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id                       TEXT              PRIMARY KEY,
  jti                      TEXT              UNIQUE NOT NULL,
  admin_id                 TEXT              NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  ip                       TEXT,
  user_agent               TEXT,
  expires_at               TIMESTAMP(3)      NOT NULL,
  revoked_at               TIMESTAMP(3),
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

-- 19. admin_activity_logs
CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id                       TEXT              PRIMARY KEY,
  admin_id                 TEXT              NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  action                   TEXT              NOT NULL,
  resource                 TEXT              NOT NULL,
  resource_id              TEXT,
  details                  TEXT,
  ip_address               TEXT,
  user_agent               TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

-- 20. coupons
CREATE TABLE IF NOT EXISTS coupons (
  id                       TEXT              PRIMARY KEY,
  code                     TEXT              UNIQUE NOT NULL,
  description              TEXT              NOT NULL,
  discount_type            TEXT              NOT NULL,     -- percentage, fixed
  discount_value           NUMERIC(10,2)     NOT NULL,
  max_discount             NUMERIC(10,2),
  min_fare                 NUMERIC(10,2),
  max_usage                INTEGER           NOT NULL,
  current_usage            INTEGER           DEFAULT 0,
  status                   TEXT              DEFAULT 'active',   -- active, expired, disabled
  valid_from               TIMESTAMP(3)      NOT NULL,
  valid_until              TIMESTAMP(3)      NOT NULL,
  applicable_city          TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 21. coupon_redemptions
CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id                       TEXT              PRIMARY KEY,
  coupon_id                TEXT              NOT NULL REFERENCES coupons(id) ON DELETE RESTRICT,
  customer_id              TEXT,             -- soft ref: users.id::text
  ride_id                  TEXT,             -- soft ref: rides.id::text
  discount_amount          NUMERIC(10,2)     NOT NULL,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

-- 22. notifications (broadcast campaigns)
CREATE TABLE IF NOT EXISTS notifications (
  id                       TEXT              PRIMARY KEY,
  title                    TEXT              NOT NULL,
  message                  TEXT              NOT NULL,
  type                     TEXT              DEFAULT 'info',
  channel                  TEXT              NOT NULL,           -- push, sms, email, in_app
  target_audience          TEXT              NOT NULL,
  status                   TEXT              DEFAULT 'draft',    -- draft, scheduled, sent, failed
  scheduled_at             TIMESTAMP(3),
  sent_at                  TIMESTAMP(3),
  total_sent               INTEGER           DEFAULT 0,
  total_delivered          INTEGER           DEFAULT 0,
  total_opened             INTEGER           DEFAULT 0,
  total_failed             INTEGER           DEFAULT 0,
  created_by_id            TEXT              REFERENCES admins(id) ON DELETE SET NULL,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 23. notification_recipients
CREATE TABLE IF NOT EXISTS notification_recipients (
  id                       TEXT              PRIMARY KEY,
  notification_id          TEXT              NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  recipient_type           TEXT              NOT NULL,    -- customer, driver, admin
  recipient_id             TEXT              NOT NULL,
  status                   TEXT              DEFAULT 'sent',
  sent_at                  TIMESTAMP(3)      DEFAULT NOW(),
  delivered_at             TIMESTAMP(3),
  opened_at                TIMESTAMP(3)
);

-- 24. notification_logs (push/sms dispatch audit)
CREATE TABLE IF NOT EXISTS notification_logs (
  id                       TEXT              PRIMARY KEY,
  type                     TEXT              NOT NULL,
  channel                  TEXT              NOT NULL,
  recipient_type           TEXT              NOT NULL,
  recipient_id             TEXT,
  recipient_contact        TEXT,
  title                    TEXT,
  body                     TEXT,
  metadata                 JSONB,
  status                   TEXT              DEFAULT 'queued',   -- queued, sent, delivered, failed
  sent_at                  TIMESTAMP(3),
  error                    TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

-- 25. admin_notifications (system-generated in-app alerts for admins)
CREATE TABLE IF NOT EXISTS admin_notifications (
  id                       TEXT              PRIMARY KEY,
  title                    TEXT              NOT NULL,
  message                  TEXT              NOT NULL,
  type                     TEXT              NOT NULL,
  icon                     TEXT,
  priority                 TEXT              DEFAULT 'normal',   -- normal, high, critical
  "isRead"                 BOOLEAN           DEFAULT FALSE,
  "targetUrl"              TEXT,
  admin_id                 TEXT,             -- NULL means broadcast to all admins
  "rideId"                 TEXT,
  metadata                 JSONB,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

COMMENT ON TABLE admin_notifications IS
  'Stores system alerts for all admins (sosAlerts, ride cancellations, driver suspensions). '
  'admin_id NULL = broadcast; non-null = targeted to specific admin.';

-- 26. admin_notification_reads (per-admin read receipts)
CREATE TABLE IF NOT EXISTS admin_notification_reads (
  id                       TEXT              PRIMARY KEY,
  admin_id                 TEXT              NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  notification_id          TEXT              NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  read_at                  TIMESTAMP(3)      DEFAULT NOW(),
  UNIQUE(admin_id, notification_id)
);

-- 27. support_tickets
CREATE TABLE IF NOT EXISTS support_tickets (
  id                       TEXT              PRIMARY KEY,
  ticket_number            TEXT              UNIQUE NOT NULL,
  subject                  TEXT              NOT NULL,
  description              TEXT              NOT NULL,
  category                 TEXT              NOT NULL,    -- app_crash, payment_issue, ride_issue, safety, account, other
  priority                 TEXT              DEFAULT 'medium',   -- high, medium, low
  status                   TEXT              DEFAULT 'open',     -- open, in_progress, resolved, closed
  customer_type            TEXT              NOT NULL,    -- customer, driver
  customer_id              TEXT,             -- soft ref: users.id::text
  driver_id                TEXT,             -- soft ref: drivers.id::text
  assigned_to_id           TEXT              REFERENCES admins(id) ON DELETE SET NULL,
  ride_id                  TEXT,             -- soft ref: rides.id::text
  resolved_at              TIMESTAMP(3),
  closed_at                TIMESTAMP(3),
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 28. ticket_responses
CREATE TABLE IF NOT EXISTS ticket_responses (
  id                       TEXT              PRIMARY KEY,
  ticket_id                TEXT              NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_type              TEXT              NOT NULL,    -- admin, customer, driver
  sender_id                TEXT              NOT NULL,
  message                  TEXT              NOT NULL,
  attachment_url           TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

-- 29. platform_settings
CREATE TABLE IF NOT EXISTS platform_settings (
  id                       TEXT              PRIMARY KEY,
  key                      TEXT              UNIQUE NOT NULL,
  value                    TEXT              NOT NULL,
  category                 TEXT              NOT NULL,   -- general, rides, wallet, system, subscriptions
  label                    TEXT              NOT NULL,
  description              TEXT,
  data_type                TEXT              DEFAULT 'string',  -- string, number, boolean, json
  is_active                BOOLEAN           DEFAULT TRUE,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

COMMENT ON TABLE platform_settings IS
  'Dynamic key/value configuration. subscription_plans stored under key=subscription_plans, '
  'data_type=json, as a JSON array of plan objects managed by subscriptionController.';

-- 30. ride_events (state machine audit trail — admin owned)
CREATE TABLE IF NOT EXISTS ride_events (
  id                       TEXT              PRIMARY KEY,
  ride_id                  TEXT              NOT NULL,   -- rides.id::text (soft ref)
  from_status              TEXT,
  to_status                TEXT              NOT NULL,
  triggered_by             TEXT              NOT NULL,   -- admin, customer, driver, system
  triggered_by_id          TEXT,
  metadata                 JSONB,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

COMMENT ON TABLE ride_events IS
  'ride_id is TEXT (= rides.id::text). Every ride state transition is logged here '
  'by rideController.recordRideEvent() via prisma.rideEvent.create().';

-- 31. surge_zones
CREATE TABLE IF NOT EXISTS surge_zones (
  id                       TEXT              PRIMARY KEY,
  name                     TEXT              NOT NULL,
  city                     TEXT              NOT NULL,
  multiplier               DOUBLE PRECISION  DEFAULT 1.0,
  is_active                BOOLEAN           DEFAULT TRUE,
  boundary                 JSONB             NOT NULL,   -- GeoJSON polygon
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 32. audit_logs (fare management change history)
CREATE TABLE IF NOT EXISTS audit_logs (
  id                       TEXT              PRIMARY KEY,
  admin_id                 TEXT              REFERENCES admins(id) ON DELETE SET NULL,
  action                   TEXT              NOT NULL,
  resource                 TEXT              NOT NULL,
  resource_id              TEXT,
  old_values               JSONB,
  new_values               JSONB,
  ip_address               TEXT,
  user_agent               TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

-- 33. driver_ratings
CREATE TABLE IF NOT EXISTS driver_ratings (
  id                       TEXT              PRIMARY KEY,
  driver_id                TEXT              NOT NULL,   -- drivers.id::text (soft ref)
  customer_id              TEXT,             -- users.id::text (soft ref)
  ride_id                  TEXT,             -- rides.id::text (soft ref), UNIQUE per ride
  rating                   INTEGER           NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback                 TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  UNIQUE(ride_id)
);

COMMENT ON TABLE driver_ratings IS
  'UNIQUE(ride_id) ensures one rating per ride. '
  'rideController RIDE_FROM joins: LEFT JOIN driver_ratings dr ON dr.ride_id = r.id::text';

-- 34. driver_subscriptions
CREATE TABLE IF NOT EXISTS driver_subscriptions (
  id                       TEXT              PRIMARY KEY,
  driver_id                TEXT              NOT NULL,   -- drivers.id::text
  vehicle_type             TEXT              NOT NULL,   -- bike, auto, cab, cab_ev, cab_xl
  plan_type                TEXT              NOT NULL,   -- daily, weekly, monthly
  price                    NUMERIC(10,2)     NOT NULL,
  start_date               TIMESTAMP(3)      NOT NULL,
  expiry_date              TIMESTAMP(3)      NOT NULL,
  status                   TEXT              DEFAULT 'active',    -- active, expired, cancelled
  payment_method           TEXT,
  auto_renew               BOOLEAN           DEFAULT FALSE,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 35. auto_recharge_settings
CREATE TABLE IF NOT EXISTS auto_recharge_settings (
  id                       TEXT              PRIMARY KEY,
  driver_id                TEXT              UNIQUE NOT NULL,   -- drivers.id::text
  is_enabled               BOOLEAN           DEFAULT FALSE,
  threshold                NUMERIC(10,2)     DEFAULT 100,
  recharge_amount          NUMERIC(10,2)     DEFAULT 500,
  razorpay_customer_id     TEXT,
  razorpay_payment_method_id TEXT,
  mandate_id               TEXT,
  mandate_status           TEXT              DEFAULT 'inactive',  -- inactive, pending, active, cancelled, failed
  last_recharged_at        TIMESTAMP(3),
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 36. vehicle_fares
CREATE TABLE IF NOT EXISTS vehicle_fares (
  id                       TEXT              PRIMARY KEY,
  region                   TEXT              NOT NULL,
  vehicle_type             TEXT              NOT NULL,
  base_fare                NUMERIC(10,2)     NOT NULL,
  per_km                   NUMERIC(8,4)      NOT NULL,
  special_rule_enabled     BOOLEAN           DEFAULT FALSE,
  special_distance         NUMERIC(8,2),
  special_base_fare        NUMERIC(10,2),
  special_per_km           NUMERIC(8,4),
  is_active                BOOLEAN           DEFAULT TRUE,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3),
  UNIQUE(region, vehicle_type)
);

-- 37. region_fare_settings
CREATE TABLE IF NOT EXISTS region_fare_settings (
  id                       TEXT              PRIMARY KEY,
  region                   TEXT              UNIQUE NOT NULL,
  waiting_charge           NUMERIC(8,2)      DEFAULT 1,
  free_waiting_minutes     INTEGER           DEFAULT 4,
  night_charge_enabled     BOOLEAN           DEFAULT TRUE,
  night_percentage         NUMERIC(5,2)      DEFAULT 10,
  night_start_time         TEXT              DEFAULT '23:00',
  night_end_time           TEXT              DEFAULT '05:00',
  platform_fee_min         NUMERIC(10,2)     DEFAULT 21,
  platform_fee_max         NUMERIC(10,2)     DEFAULT 23,
  mcd_actual               BOOLEAN           DEFAULT TRUE,
  toll_mode                TEXT              DEFAULT 'fixed',    -- fixed, actual
  fixed_toll_amount        NUMERIC(10,2)     DEFAULT 100,
  parking_actual           BOOLEAN           DEFAULT TRUE,
  is_active                BOOLEAN           DEFAULT TRUE,
  updated_by               TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

-- 38. toll_routes
CREATE TABLE IF NOT EXISTS toll_routes (
  id                       TEXT              PRIMARY KEY,
  region                   TEXT              DEFAULT 'Delhi NCR',
  from_city                TEXT              NOT NULL,
  to_city                  TEXT              NOT NULL,
  toll_amount              NUMERIC(10,2)     DEFAULT 100,
  is_toll_applicable       BOOLEAN           DEFAULT FALSE,
  is_active                BOOLEAN           DEFAULT TRUE,
  updated_by               TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3),
  UNIQUE(region, from_city, to_city)
);

-- 39. device_tokens (FCM push registration — admin owned, managed by Prisma)
CREATE TABLE IF NOT EXISTS device_tokens (
  id                       TEXT              PRIMARY KEY,
  token                    TEXT              UNIQUE NOT NULL,
  user_type                TEXT              NOT NULL,    -- customer, driver
  user_id                  TEXT              NOT NULL,    -- users.id::text or drivers.id::text
  platform                 TEXT              DEFAULT 'android',  -- android, ios, web
  is_active                BOOLEAN           DEFAULT TRUE,
  last_used_at             TIMESTAMP(3),
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

COMMENT ON TABLE device_tokens IS
  'Admin-owned push token registry managed by Prisma. '
  'On token registration for drivers, trackingController also syncs to fcm_tokens '
  'and drivers.fcm_token for mobile push compatibility.';

-- 40. driver_telemetry
CREATE TABLE IF NOT EXISTS driver_telemetry (
  id                       TEXT              PRIMARY KEY,
  driver_id                TEXT              NOT NULL,   -- drivers.id::text
  ride_id                  TEXT,             -- rides.id::text
  battery                  INTEGER,
  speed                    DOUBLE PRECISION,
  gps_accuracy             DOUBLE PRECISION,
  heading                  DOUBLE PRECISION,
  network_type             TEXT,             -- 4G, 5G, WiFi, offline
  signal_strength          INTEGER,
  lat                      DOUBLE PRECISION,
  lng                      DOUBLE PRECISION,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

COMMENT ON TABLE driver_telemetry IS
  'High-frequency telemetry writes via prisma.driverTelemetry.create(). '
  'Consider partitioning by created_at for large deployments.';

-- 41. ride_locations (GPS bulk write log)
CREATE TABLE IF NOT EXISTS ride_locations (
  id                       TEXT              PRIMARY KEY,
  ride_id                  TEXT              NOT NULL,   -- rides.id::text
  lat                      DOUBLE PRECISION  NOT NULL,
  lng                      DOUBLE PRECISION  NOT NULL,
  speed                    DOUBLE PRECISION,
  heading                  DOUBLE PRECISION,
  recorded_at              TIMESTAMP(3)      DEFAULT NOW()
);

COMMENT ON TABLE ride_locations IS
  'Bulk GPS breadcrumb writes via prisma.rideLocation.createMany(skipDuplicates:true). '
  'Consider time-based partitioning for large deployments.';

-- 42. driver_wallet_transactions
CREATE TABLE IF NOT EXISTS driver_wallet_transactions (
  id                       TEXT              PRIMARY KEY,
  wallet_id                TEXT,             -- driver_wallets.wallet_id::text (soft ref)
  driver_id                TEXT              NOT NULL,   -- drivers.id::text
  type                     TEXT              NOT NULL,   -- earning, topup, withdrawal, bonus, deduction
  amount                   NUMERIC(12,2)     NOT NULL,
  balance_after            NUMERIC(12,2)     NOT NULL,
  method                   TEXT,
  status                   TEXT              DEFAULT 'completed',
  reference                TEXT,
  description              TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW()
);

COMMENT ON TABLE driver_wallet_transactions IS
  'Earnings ledger written by dbListener trigger on driver_wallets UPDATE, '
  'and by autoRechargeScheduler. driver_id is TEXT (=drivers.id::text).';

-- 43. payments (admin finance ledger)
CREATE TABLE IF NOT EXISTS payments (
  id                       TEXT              PRIMARY KEY,
  transaction_id           TEXT              UNIQUE NOT NULL,
  ride_id                  TEXT,             -- rides.id::text (soft ref)
  customer_id              TEXT,             -- users.id::text (soft ref)
  driver_id                TEXT,             -- drivers.id::text (soft ref)
  type                     TEXT              NOT NULL,   -- ride_payment, wallet_topup, withdrawal, refund, driver_payout
  amount                   NUMERIC(12,2)     NOT NULL,
  fee                      NUMERIC(12,2)     DEFAULT 0,
  net_amount               NUMERIC(12,2)     NOT NULL,
  method                   TEXT              NOT NULL,   -- cash, wallet, upi, card, app
  status                   TEXT              DEFAULT 'completed',  -- completed, pending, failed, refunded
  description              TEXT,
  metadata                 TEXT,
  created_at               TIMESTAMP(3)      DEFAULT NOW(),
  updated_at               TIMESTAMP(3)
);

COMMENT ON TABLE payments IS
  'Admin-owned ledger. Written by: '
  '(1) dbListener trigger sync_torkk_payment_ledger (idempotent ON CONFLICT transaction_id), '
  '(2) rideController.completeRide via prisma.payment.create with unique TXN-... id, '
  '(3) paymentController.refund via Prisma. '
  'customer_id/driver_id/ride_id are TEXT soft refs (= integer PK::text).';

DO $$ BEGIN
  RAISE NOTICE '004_create_tables.sql: 43 tables created/verified.';
END $$;
