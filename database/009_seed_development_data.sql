-- =============================================================
-- 009_seed_development_data.sql
-- Torkk Admin Panel — DEVELOPMENT SAMPLE DATA
-- =============================================================
-- ╔═══════════════════════════════════════════════════════════╗
-- ║  ⚠️  WARNING: DEVELOPMENT ONLY — NEVER RUN IN PRODUCTION  ║
-- ║  This script inserts sample transactional data for local   ║
-- ║  testing and UI development. It is NOT idempotent and will ║
-- ║  insert duplicate rows if run multiple times.              ║
-- ╚═══════════════════════════════════════════════════════════╝
--
-- This script is deliberately excluded from setup_database.js.
-- To apply: psql -d torkk_db -f database/009_seed_development_data.sql
--
-- Contains:
--   - 3 sample users (customers)
--   - 3 sample drivers with wallets, vehicles
--   - 5 sample rides (various statuses)
--   - 3 sample payments
--   - 2 sample SOS events
--   - 2 sample support tickets
--   - 3 sample coupons
-- =============================================================

DO $$
BEGIN
  IF current_database() NOT LIKE '%dev%'
     AND current_database() NOT LIKE '%test%'
     AND current_database() <> 'torkk_db'
  THEN
    RAISE EXCEPTION 'Development seed aborted: unexpected database name. Run only in development.';
  END IF;
  RAISE WARNING '009_seed_development_data.sql: inserting DEVELOPMENT sample data.';
END;
$$;

-- ─── Sample Users (Customers) ─────────────────────────────────
INSERT INTO users (phone, full_name, email, gender, is_active, created_at, updated_at)
VALUES
  ('+919876543001', 'Priya Sharma',  'priya.sharma@example.com',  'female', TRUE, NOW() - INTERVAL '30 days', NOW()),
  ('+919876543002', 'Rahul Verma',   'rahul.verma@example.com',   'male',   TRUE, NOW() - INTERVAL '25 days', NOW()),
  ('+919876543003', 'Anita Desai',   'anita.desai@example.com',   'female', TRUE, NOW() - INTERVAL '20 days', NOW())
ON CONFLICT (phone) DO NOTHING;

-- ─── Sample Drivers ───────────────────────────────────────────
INSERT INTO drivers (
  full_name, phone, email, gender, is_verified, rating,
  is_active, vehicle_type, is_online, created_at, updated_at
) VALUES
  ('Suresh Kumar',  '+918765432001', 'suresh.kumar@driver.com',  'male', TRUE,  4.80, TRUE, 'Cab',  TRUE,  NOW() - INTERVAL '60 days', NOW()),
  ('Ramesh Singh',  '+918765432002', 'ramesh.singh@driver.com',  'male', TRUE,  4.60, TRUE, 'Auto', FALSE, NOW() - INTERVAL '45 days', NOW()),
  ('Lakshmi Devi',  '+918765432003', 'lakshmi.devi@driver.com',  'female', TRUE, 4.90, TRUE, 'Bike', TRUE, NOW() - INTERVAL '30 days', NOW())
ON CONFLICT (phone) DO NOTHING;

-- ─── Sample Vehicles ──────────────────────────────────────────
INSERT INTO vehicles (driver_id, vehicle_type, plate_number, model, created_at)
SELECT d.id, 'Cab',  'DL01AB1234', 'Honda City 2022', NOW()
FROM drivers d WHERE d.phone = '+918765432001'
AND NOT EXISTS (SELECT 1 FROM vehicles v WHERE v.plate_number = 'DL01AB1234');

INSERT INTO vehicles (driver_id, vehicle_type, plate_number, model, created_at)
SELECT d.id, 'Auto', 'DL02CD5678', 'Bajaj RE 2021', NOW()
FROM drivers d WHERE d.phone = '+918765432002'
AND NOT EXISTS (SELECT 1 FROM vehicles v WHERE v.plate_number = 'DL02CD5678');

INSERT INTO vehicles (driver_id, vehicle_type, plate_number, model, created_at)
SELECT d.id, 'Bike', 'DL03EF9012', 'Hero Splendor 2023', NOW()
FROM drivers d WHERE d.phone = '+918765432003'
AND NOT EXISTS (SELECT 1 FROM vehicles v WHERE v.plate_number = 'DL03EF9012');

-- ─── Sample Driver Wallets ────────────────────────────────────
INSERT INTO driver_wallets (driver_id, balance, total_earnings, updated_at)
SELECT d.id, 2500.00, 48750.00, NOW()
FROM drivers d WHERE d.phone = '+918765432001'
AND NOT EXISTS (SELECT 1 FROM driver_wallets dw WHERE dw.driver_id = d.id);

INSERT INTO driver_wallets (driver_id, balance, total_earnings, updated_at)
SELECT d.id, 850.00, 22300.00, NOW()
FROM drivers d WHERE d.phone = '+918765432002'
AND NOT EXISTS (SELECT 1 FROM driver_wallets dw WHERE dw.driver_id = d.id);

INSERT INTO driver_wallets (driver_id, balance, total_earnings, updated_at)
SELECT d.id, 1200.00, 31500.00, NOW()
FROM drivers d WHERE d.phone = '+918765432003'
AND NOT EXISTS (SELECT 1 FROM driver_wallets dw WHERE dw.driver_id = d.id);

-- ─── Sample Customer Wallets ──────────────────────────────────
INSERT INTO customer_wallets (customer_phone, balance, created_at, updated_at)
VALUES
  ('+919876543001', 500.00,  NOW(), NOW()),
  ('+919876543002', 1200.00, NOW(), NOW()),
  ('+919876543003', 300.00,  NOW(), NOW())
ON CONFLICT (customer_phone) DO NOTHING;

-- ─── Sample Rides ─────────────────────────────────────────────
-- Ride 1: Completed ride (Priya → Suresh)
INSERT INTO rides (
  customer_phone, driver_id,
  pickup_lat, pickup_lng, pickup_address,
  drop_lat, drop_lng, drop_address,
  vehicle_type, distance_km, estimated_fare, driver_earnings,
  status, payment_method, transaction_id,
  created_at, updated_at
)
SELECT
  '+919876543001', d.id,
  28.6315, 77.2167, 'Connaught Place, New Delhi',
  28.5823, 77.1776, 'Saket, New Delhi',
  'Cab', 12.5, 250.00, 200.00,
  'completed', 'upi', 'TXN_DEV_001',
  NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days'
FROM drivers d WHERE d.phone = '+918765432001';

-- Ride 2: Completed ride (Rahul → Lakshmi)
INSERT INTO rides (
  customer_phone, driver_id,
  pickup_lat, pickup_lng, pickup_address,
  drop_lat, drop_lng, drop_address,
  vehicle_type, distance_km, estimated_fare, driver_earnings,
  status, payment_method,
  created_at, updated_at
)
SELECT
  '+919876543002', d.id,
  28.7041, 77.1025, 'Rohini Sector 8, Delhi',
  28.6354, 77.2250, 'Lajpat Nagar, Delhi',
  'Bike', 8.3, 95.00, 76.00,
  'completed', 'cash',
  NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'
FROM drivers d WHERE d.phone = '+918765432003';

-- Ride 3: In-progress ride (Anita → Suresh)
INSERT INTO rides (
  customer_phone, driver_id,
  pickup_lat, pickup_lng, pickup_address,
  drop_lat, drop_lng, drop_address,
  vehicle_type, distance_km, estimated_fare,
  status, payment_method,
  created_at, updated_at
)
SELECT
  '+919876543003', d.id,
  28.6353, 77.2251, 'India Gate, New Delhi',
  28.5562, 77.1000, 'Dwarka Sector 12, Delhi',
  'Cab', 20.0, 380.00,
  'in_progress', 'wallet',
  NOW() - INTERVAL '30 minutes', NOW() - INTERVAL '5 minutes'
FROM drivers d WHERE d.phone = '+918765432001';

-- Ride 4: Cancelled ride
INSERT INTO rides (
  customer_phone, driver_id,
  pickup_lat, pickup_lng, pickup_address,
  drop_lat, drop_lng, drop_address,
  vehicle_type, distance_km, estimated_fare,
  status, payment_method,
  created_at, updated_at
)
SELECT
  '+919876543001', NULL,
  28.6271, 77.2218, 'Janpath, New Delhi',
  28.7041, 77.1025, 'Rohini, Delhi',
  'Auto', 15.0, 180.00,
  'cancelled', 'cash',
  NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'
FROM (SELECT 1) x;

-- Ride 5: Requested (pending assignment)
INSERT INTO rides (
  customer_phone, driver_id,
  pickup_lat, pickup_lng, pickup_address,
  drop_lat, drop_lng, drop_address,
  vehicle_type, estimated_fare,
  status, payment_method,
  created_at, updated_at
)
VALUES (
  '+919876543002', NULL,
  28.6458, 77.2186, 'Rajpath, New Delhi',
  28.6129, 77.2295, 'Nizamuddin West, Delhi',
  'Cab', 150.00,
  'requested', 'upi',
  NOW() - INTERVAL '10 minutes', NOW()
);

-- ─── Sample Payments ──────────────────────────────────────────
INSERT INTO payments (
  id, transaction_id, ride_id, customer_id, driver_id,
  type, amount, fee, net_amount, method, status, description,
  created_at, updated_at
)
SELECT
  gen_cuid(),
  'TXN_DEV_ADMIN_001',
  r.id::text,
  u.id::text,
  d.id::text,
  'ride_payment',
  250.00, 50.00, 200.00,
  'upi', 'completed',
  'Development sample payment — ride #' || r.id::text,
  NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days'
FROM rides r
JOIN users u ON u.phone = '+919876543001'
JOIN drivers d ON d.phone = '+918765432001'
WHERE r.customer_phone = '+919876543001'
  AND r.status = 'completed'
  AND r.transaction_id = 'TXN_DEV_001'
AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.transaction_id = 'TXN_DEV_ADMIN_001');

-- ─── Sample SOS Events ────────────────────────────────────────
INSERT INTO sos_events (
  ride_id, customer_phone, lat, lng, status,
  reason, triggered_by, priority, created_at
)
SELECT
  r.id, '+919876543001', 28.6315, 77.2167,
  'resolved', 'Suspicious driver behavior', 'customer', 'critical',
  NOW() - INTERVAL '10 days'
FROM rides r
WHERE r.customer_phone = '+919876543001'
  AND r.status = 'completed'
LIMIT 1;

INSERT INTO sos_events (
  ride_id, customer_phone, lat, lng, status,
  reason, triggered_by, priority, created_at
)
SELECT
  r.id, '+919876543003', 28.6353, 77.2251,
  'active', 'Road accident ahead', 'admin', 'critical',
  NOW() - INTERVAL '5 minutes'
FROM rides r
WHERE r.customer_phone = '+919876543003'
  AND r.status = 'in_progress'
LIMIT 1;

-- ─── Sample Coupons ───────────────────────────────────────────
INSERT INTO coupons (
  id, code, description, discount_type, discount_value,
  max_discount, min_fare, max_usage, current_usage, status,
  valid_from, valid_until, applicable_city,
  created_at, updated_at
)
VALUES
  (gen_cuid(), 'TORKK10', '10% off on all rides',          'percentage', 10.00, 100.00, 80.00,  1000, 142, 'active',   NOW() - INTERVAL '30 days', NOW() + INTERVAL '30 days', NULL,       NOW(), NOW()),
  (gen_cuid(), 'FIRST50', 'Flat ₹50 off on first ride',    'fixed',      50.00, 50.00,  100.00, 500,  321, 'active',   NOW() - INTERVAL '60 days', NOW() + INTERVAL '10 days', 'Delhi NCR', NOW(), NOW()),
  (gen_cuid(), 'MONSOON', '15% monsoon special discount',   'percentage', 15.00, 150.00, 120.00, 200,  200, 'expired',  NOW() - INTERVAL '90 days', NOW() - INTERVAL '30 days', NULL,       NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

-- Create ticket number sequence first
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'support_ticket_seq') THEN
    CREATE SEQUENCE support_ticket_seq START 1;
  END IF;
END;
$$;

-- ─── Sample Support Tickets ───────────────────────────────────
INSERT INTO support_tickets (
  id, ticket_number, subject, description, category, priority, status,
  customer_type, customer_id,
  created_at, updated_at
)
SELECT
  gen_cuid(),
  'TKT-DEV-0001',
  'Incorrect fare charged',
  'I was charged ₹350 for a 5km ride that should cost ₹120 according to the app estimate.',
  'payment_issue', 'high', 'open',
  'customer', u.id::text,
  NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'
FROM users u
WHERE u.phone = '+919876543001'
  AND NOT EXISTS (SELECT 1 FROM support_tickets WHERE ticket_number = 'TKT-DEV-0001');

INSERT INTO support_tickets (
  id, ticket_number, subject, description, category, priority, status,
  customer_type, customer_id,
  created_at, updated_at
)
SELECT
  gen_cuid(),
  'TKT-DEV-0002',
  'App crashed during payment',
  'Payment screen froze and I was charged but did not receive confirmation.',
  'app_crash', 'medium', 'in_progress',
  'customer', u.id::text,
  NOW() - INTERVAL '5 days', NOW() - INTERVAL '1 day'
FROM users u WHERE u.phone = '+919876543002'
WHERE NOT EXISTS (SELECT 1 FROM support_tickets WHERE ticket_number = 'TKT-DEV-0002');

DO $$ BEGIN
  RAISE NOTICE '009_seed_development_data.sql: development sample data inserted.';
  RAISE NOTICE 'Seeded: 3 users, 3 drivers, 5 rides, 3 coupons, 2 SOS events, 2 support tickets.';
END $$;
