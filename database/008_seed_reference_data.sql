-- =============================================================
-- 008_seed_reference_data.sql
-- Torkk Admin Panel — Platform Settings, Fares, Regions, Tolls
-- =============================================================
-- This script seeds the mandatory reference data that the admin
-- panel API requires to operate. It is safe to run multiple times.
-- All INSERTs use ON CONFLICT DO NOTHING or DO UPDATE minimally.
--
-- Sources:
--   backend/src/controllers/settingsController.js — DEFAULT_SETTINGS
--   backend/src/controllers/subscriptionController.js — DEFAULT_PLAN_CATALOG
--   backend/src/controllers/fareController.js — vehicle fare seeds
--   backend/src/controllers/analyticsController.js — region list
-- =============================================================

-- ─── 1. Platform Settings (17 core + 1 subscription plans JSON)

INSERT INTO platform_settings (id, key, value, category, label, description, data_type, is_active, created_at, updated_at)
VALUES
  -- General
  (gen_cuid(), 'platform_name',   'Torkk',            'general', 'Platform Name',    'Display name of the platform', 'string', TRUE, NOW(), NOW()),
  (gen_cuid(), 'platform_email',  'support@torkk.com', 'general', 'Support Email',   'Public support contact email', 'string', TRUE, NOW(), NOW()),
  (gen_cuid(), 'platform_phone',  '+91 80 4567 8900',  'general', 'Support Phone',   'Public support contact phone', 'string', TRUE, NOW(), NOW()),
  (gen_cuid(), 'platform_city',   'Bengaluru',         'general', 'Primary City',    'Default city for operations',  'string', TRUE, NOW(), NOW()),
  (gen_cuid(), 'time_format',     '12h',               'general', 'Time Format',     'Default time display format for the admin panel', 'string', TRUE, NOW(), NOW()),
  (gen_cuid(), 'date_format',     'dd/mm/yyyy',        'general', 'Date Format',     'Default date display format for the admin panel', 'string', TRUE, NOW(), NOW()),
  -- Rides
  (gen_cuid(), 'platform_fee_percent',   '20',    'rides', 'Platform Fee (%)',          'Percentage commission on each ride',                  'number',  TRUE, NOW(), NOW()),
  (gen_cuid(), 'min_fare',               '50',    'rides', 'Minimum Fare (₹)',          'Minimum ride fare charged to customers',               'number',  TRUE, NOW(), NOW()),
  (gen_cuid(), 'max_ride_distance_km',   '100',   'rides', 'Max Ride Distance (km)',    'Maximum allowed ride distance',                       'number',  TRUE, NOW(), NOW()),
  (gen_cuid(), 'auto_assign_drivers',    'true',  'rides', 'Auto-Assign Drivers',       'Automatically assign nearest driver to ride requests', 'boolean', TRUE, NOW(), NOW()),
  (gen_cuid(), 'surge_pricing_enabled',  'false', 'rides', 'Surge Pricing',            'Enable dynamic pricing during peak hours',             'boolean', TRUE, NOW(), NOW()),
  -- Wallet
  (gen_cuid(), 'driver_withdrawal_min',  '500',    'wallet', 'Min Driver Withdrawal (₹)', 'Minimum amount a driver can withdraw',              'number', TRUE, NOW(), NOW()),
  (gen_cuid(), 'wallet_topup_max',       '10000',  'wallet', 'Max Wallet Top-Up (₹)',    'Maximum single wallet top-up amount',               'number', TRUE, NOW(), NOW()),
  (gen_cuid(), 'driver_payout_schedule', 'weekly', 'wallet', 'Driver Payout Schedule',   'How often driver earnings are paid out',            'string', TRUE, NOW(), NOW()),
  -- System
  (gen_cuid(), 'maintenance_mode',       'false', 'system', 'Maintenance Mode',        'Pause all ride operations for maintenance',                                                                     'boolean', TRUE, NOW(), NOW()),
  (gen_cuid(), 'maintenance_message',    'We are currently undergoing scheduled maintenance. Please try again later.', 'system', 'Maintenance Message', 'Message shown to users during maintenance', 'string',  TRUE, NOW(), NOW()),
  (gen_cuid(), 'force_update_version',   '',      'system', 'Force Update Version',     'Minimum app version required (empty = disabled)',      'string',  TRUE, NOW(), NOW()),
  (gen_cuid(), 'driver_approval_required', 'true', 'system', 'Driver Approval Required', 'New drivers need admin approval before going online', 'boolean', TRUE, NOW(), NOW()),
  -- Subscriptions (JSON blob — DEFAULT_PLAN_CATALOG from subscriptionController.js)
  (gen_cuid(), 'subscription_plans',
    '[{"vehicleType":"bike","planType":"daily","price":35,"label":"Bike - Daily","status":"active"},{"vehicleType":"bike","planType":"weekly","price":99,"label":"Bike - Weekly","status":"active"},{"vehicleType":"bike","planType":"monthly","price":249,"label":"Bike - Monthly","status":"active"},{"vehicleType":"auto","planType":"daily","price":49,"label":"Auto - Daily","status":"active"},{"vehicleType":"auto","planType":"weekly","price":149,"label":"Auto - Weekly","status":"active"},{"vehicleType":"auto","planType":"monthly","price":329,"label":"Auto - Monthly","status":"active"},{"vehicleType":"cab_ev","planType":"daily","price":89,"label":"Cab EV - Daily","status":"active"},{"vehicleType":"cab_ev","planType":"weekly","price":249,"label":"Cab EV - Weekly","status":"active"},{"vehicleType":"cab_ev","planType":"monthly","price":579,"label":"Cab EV - Monthly","status":"active"},{"vehicleType":"cab","planType":"daily","price":129,"label":"Cab - Daily","status":"active"},{"vehicleType":"cab","planType":"weekly","price":329,"label":"Cab - Weekly","status":"active"},{"vehicleType":"cab","planType":"monthly","price":749,"label":"Cab - Monthly","status":"active"},{"vehicleType":"cab_xl","planType":"daily","price":149,"label":"XL - Daily","status":"active"},{"vehicleType":"cab_xl","planType":"weekly","price":499,"label":"XL - Weekly","status":"active"},{"vehicleType":"cab_xl","planType":"monthly","price":999,"label":"XL - Monthly","status":"active"}]',
    'subscriptions', 'Subscription Plans', 'Subscription plan catalog — managed by subscription controller', 'json', TRUE, NOW(), NOW()
  )
ON CONFLICT (key) DO NOTHING;

-- ─── 2. Region Fare Settings ─────────────────────────────────
-- Based on fareController.js and analyticsController region list.
-- Regions: Delhi NCR, Mumbai, Bengaluru, Hyderabad, Pune, Chennai, Kochi, Kolkata, Jaipur, Lucknow

INSERT INTO region_fare_settings (
  id, region, waiting_charge, free_waiting_minutes,
  night_charge_enabled, night_percentage, night_start_time, night_end_time,
  platform_fee_min, platform_fee_max,
  mcd_actual, toll_mode, fixed_toll_amount, parking_actual,
  is_active, created_at, updated_at
)
VALUES
  (gen_cuid(), 'Delhi NCR',   2.00, 4, TRUE, 15.0, '23:00', '05:00', 21.00, 23.00, TRUE,  'fixed', 100.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Mumbai',      1.50, 3, TRUE, 10.0, '23:00', '05:00', 18.00, 22.00, FALSE, 'actual', 0.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Bengaluru',   1.00, 4, TRUE, 10.0, '23:00', '05:00', 18.00, 22.00, FALSE, 'fixed',  50.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Hyderabad',   1.00, 4, TRUE, 10.0, '23:00', '05:00', 18.00, 22.00, FALSE, 'fixed',  50.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Pune',        1.00, 4, TRUE, 10.0, '23:00', '05:00', 18.00, 22.00, FALSE, 'fixed',  50.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Chennai',     1.00, 4, TRUE, 10.0, '23:00', '05:00', 18.00, 22.00, FALSE, 'fixed',  50.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Kochi',       1.00, 5, TRUE, 10.0, '23:00', '05:00', 15.00, 20.00, FALSE, 'fixed',  30.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Kolkata',     1.00, 4, TRUE, 10.0, '23:00', '05:00', 18.00, 22.00, FALSE, 'fixed',  50.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Jaipur',      1.00, 5, FALSE, 0.0, '23:00', '05:00', 15.00, 20.00, FALSE, 'fixed',  30.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Lucknow',     1.00, 5, FALSE, 0.0, '23:00', '05:00', 15.00, 20.00, FALSE, 'fixed',  30.00, TRUE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Davangere',   1.00, 4, FALSE, 0.0, '23:00', '05:00', 15.00, 20.00, FALSE, 'fixed',  30.00, TRUE, TRUE, NOW(), NOW())
ON CONFLICT (region) DO NOTHING;

-- ─── 3. Vehicle Fares (Delhi NCR — primary operational region) ─
-- Vehicle types from constants.js: Bike, Auto, Cab, Cab XL, Cab XXL
-- Also: cab_ev (from subscriptionController) but fare type is 'Cab EV'

INSERT INTO vehicle_fares (
  id, region, vehicle_type, base_fare, per_km,
  special_rule_enabled, special_distance, special_base_fare, special_per_km,
  is_active, created_at, updated_at
)
VALUES
  -- Delhi NCR
  (gen_cuid(), 'Delhi NCR', 'Bike',    35.00, 8.00,  FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Auto',    50.00, 12.00, TRUE,  8.0,  35.00, 10.00, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Cab',     100.00, 15.00, TRUE,  10.0, 75.00, 13.00, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Cab EV',  90.00, 14.00, TRUE,  10.0, 70.00, 12.00, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Cab XL',  150.00, 20.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Cab XXL', 200.00, 25.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  -- Bengaluru
  (gen_cuid(), 'Bengaluru', 'Bike',    30.00, 7.00,  FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Bengaluru', 'Auto',    45.00, 11.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Bengaluru', 'Cab',     90.00, 14.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Bengaluru', 'Cab EV',  80.00, 13.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Bengaluru', 'Cab XL',  130.00, 18.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  -- Mumbai
  (gen_cuid(), 'Mumbai', 'Bike',    40.00, 9.00,  FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Mumbai', 'Auto',    55.00, 13.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Mumbai', 'Cab',     110.00, 16.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Mumbai', 'Cab EV',  100.00, 15.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Mumbai', 'Cab XL',  160.00, 22.00, FALSE, NULL, NULL, NULL, TRUE, NOW(), NOW())
ON CONFLICT (region, vehicle_type) DO NOTHING;

-- ─── 4. Toll Routes (Delhi NCR inter-city routes) ─────────────
-- From fareController.js schema. 8 common Delhi NCR routes.

INSERT INTO toll_routes (
  id, region, from_city, to_city, toll_amount, is_toll_applicable, is_active, created_at, updated_at
)
VALUES
  (gen_cuid(), 'Delhi NCR', 'Delhi',   'Gurgaon',   60.00,  TRUE,  TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Delhi',   'Noida',     0.00,   FALSE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Delhi',   'Faridabad', 40.00,  TRUE,  TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Delhi',   'Ghaziabad', 30.00,  TRUE,  TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Gurgaon', 'Delhi',     60.00,  TRUE,  TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Gurgaon', 'Noida',     90.00,  TRUE,  TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Noida',   'Delhi',     0.00,   FALSE, TRUE, NOW(), NOW()),
  (gen_cuid(), 'Delhi NCR', 'Noida',   'Gurgaon',   90.00,  TRUE,  TRUE, NOW(), NOW())
ON CONFLICT (region, from_city, to_city) DO NOTHING;

DO $$ BEGIN
  RAISE NOTICE '008_seed_reference_data.sql: platform settings (18), region fares (11), vehicle fares (16), toll routes (8) seeded.';
END $$;
