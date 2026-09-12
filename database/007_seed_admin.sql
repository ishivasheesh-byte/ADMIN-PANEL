-- =============================================================
-- 007_seed_admin.sql
-- Torkk Admin Panel — RBAC Seed (Roles, Permissions, Super Admin)
-- =============================================================
-- This script seeds the MINIMUM required data for the admin panel
-- to boot successfully. It is safe to run on an already-seeded DB.
-- All UPSERTs — never truncates or drops existing data.
--
-- Sources:
--   backend/src/config/constants.js — PERMISSIONS, DEFAULT_ROLES
--   backend/src/utils/bootstrap.js  — RBAC bootstrap logic
--
-- RBAC Summary:
--   7 Roles:  super_admin, operations_manager, support_executive,
--             kyc_verifier, finance, analytics_viewer, safety_team
--   53 Permissions across 19 modules
-- =============================================================

-- ─── 1. Create all 53 permissions ────────────────────────────
INSERT INTO permissions (id, name, module, description, created_at)
VALUES
  -- Auth
  (gen_cuid(), 'auth.login', 'auth', 'auth.login', NOW()),
  -- Customers
  (gen_cuid(), 'customers.read',    'customers', 'customers.read',    NOW()),
  (gen_cuid(), 'customers.update',  'customers', 'customers.update',  NOW()),
  (gen_cuid(), 'customers.delete',  'customers', 'customers.delete',  NOW()),
  (gen_cuid(), 'customers.suspend', 'customers', 'customers.suspend', NOW()),
  -- Drivers
  (gen_cuid(), 'drivers.read',    'drivers', 'drivers.read',    NOW()),
  (gen_cuid(), 'drivers.create',  'drivers', 'drivers.create',  NOW()),
  (gen_cuid(), 'drivers.update',  'drivers', 'drivers.update',  NOW()),
  (gen_cuid(), 'drivers.delete',  'drivers', 'drivers.delete',  NOW()),
  (gen_cuid(), 'drivers.suspend', 'drivers', 'drivers.suspend', NOW()),
  -- KYC
  (gen_cuid(), 'kyc.read',   'kyc', 'kyc.read',   NOW()),
  (gen_cuid(), 'kyc.verify', 'kyc', 'kyc.verify', NOW()),
  (gen_cuid(), 'kyc.reject', 'kyc', 'kyc.reject', NOW()),
  -- Rides
  (gen_cuid(), 'rides.read',   'rides', 'rides.read',   NOW()),
  (gen_cuid(), 'rides.create', 'rides', 'rides.create', NOW()),
  (gen_cuid(), 'rides.update', 'rides', 'rides.update', NOW()),
  (gen_cuid(), 'rides.cancel', 'rides', 'rides.cancel', NOW()),
  -- Payments
  (gen_cuid(), 'payments.read',   'payments', 'payments.read',   NOW()),
  (gen_cuid(), 'payments.refund', 'payments', 'payments.refund', NOW()),
  -- Wallet
  (gen_cuid(), 'wallet.read',     'wallet', 'wallet.read',     NOW()),
  (gen_cuid(), 'wallet.topup',    'wallet', 'wallet.topup',    NOW()),
  (gen_cuid(), 'wallet.withdraw', 'wallet', 'wallet.withdraw', NOW()),
  -- Coupons
  (gen_cuid(), 'coupons.read',   'coupons', 'coupons.read',   NOW()),
  (gen_cuid(), 'coupons.create', 'coupons', 'coupons.create', NOW()),
  (gen_cuid(), 'coupons.update', 'coupons', 'coupons.update', NOW()),
  (gen_cuid(), 'coupons.delete', 'coupons', 'coupons.delete', NOW()),
  -- Notifications
  (gen_cuid(), 'notifications.read',   'notifications', 'notifications.read',   NOW()),
  (gen_cuid(), 'notifications.create', 'notifications', 'notifications.create', NOW()),
  (gen_cuid(), 'notifications.update', 'notifications', 'notifications.update', NOW()),
  (gen_cuid(), 'notifications.delete', 'notifications', 'notifications.delete', NOW()),
  (gen_cuid(), 'notifications.send',   'notifications', 'notifications.send',   NOW()),
  -- Analytics
  (gen_cuid(), 'analytics.read', 'analytics', 'analytics.read', NOW()),
  -- Support
  (gen_cuid(), 'support.read',   'support', 'support.read',   NOW()),
  (gen_cuid(), 'support.create', 'support', 'support.create', NOW()),
  (gen_cuid(), 'support.update', 'support', 'support.update', NOW()),
  (gen_cuid(), 'support.reply',  'support', 'support.reply',  NOW()),
  (gen_cuid(), 'support.close',  'support', 'support.close',  NOW()),
  -- Tracking
  (gen_cuid(), 'tracking.read',     'tracking', 'tracking.read',     NOW()),
  (gen_cuid(), 'tracking.simulate', 'tracking', 'tracking.simulate', NOW()),
  -- Admins
  (gen_cuid(), 'admins.read',   'admins', 'admins.read',   NOW()),
  (gen_cuid(), 'admins.create', 'admins', 'admins.create', NOW()),
  (gen_cuid(), 'admins.update', 'admins', 'admins.update', NOW()),
  (gen_cuid(), 'admins.delete', 'admins', 'admins.delete', NOW()),
  -- Roles
  (gen_cuid(), 'roles.read',   'roles', 'roles.read',   NOW()),
  (gen_cuid(), 'roles.manage', 'roles', 'roles.manage', NOW()),
  -- Logs
  (gen_cuid(), 'logs.read', 'logs', 'logs.read', NOW()),
  -- Fare
  (gen_cuid(), 'fare.read',   'fare', 'fare.read',   NOW()),
  (gen_cuid(), 'fare.update', 'fare', 'fare.update', NOW()),
  -- Settings
  (gen_cuid(), 'settings.read',   'settings', 'settings.read',   NOW()),
  (gen_cuid(), 'settings.update', 'settings', 'settings.update', NOW()),
  -- Subscriptions
  (gen_cuid(), 'subscriptions.read',   'subscriptions', 'subscriptions.read',   NOW()),
  (gen_cuid(), 'subscriptions.create', 'subscriptions', 'subscriptions.create', NOW()),
  (gen_cuid(), 'subscriptions.update', 'subscriptions', 'subscriptions.update', NOW()),
  -- SOS
  (gen_cuid(), 'sos.trigger', 'sos', 'sos.trigger', NOW()),
  (gen_cuid(), 'sos.manage',  'sos', 'sos.manage',  NOW())
ON CONFLICT (name) DO NOTHING;

-- ─── 2. Create 7 roles ────────────────────────────────────────
INSERT INTO roles (id, name, description, is_system, created_at, updated_at)
VALUES
  (gen_cuid(), 'super_admin',         'Full access to everything. Can manage admins and system settings.', TRUE, NOW(), NOW()),
  (gen_cuid(), 'operations_manager',  'Day-to-day operations. Manages rides, drivers, customers, and support.', TRUE, NOW(), NOW()),
  (gen_cuid(), 'support_executive',   'Handles customer and driver support. Can view and respond to tickets.', TRUE, NOW(), NOW()),
  (gen_cuid(), 'kyc_verifier',        'Onboarding team. Reviews and verifies driver documents.', TRUE, NOW(), NOW()),
  (gen_cuid(), 'finance',             'Manages payments, refunds, wallet, and coupons.', TRUE, NOW(), NOW()),
  (gen_cuid(), 'analytics_viewer',    'Read-only access to analytics and dashboards.', TRUE, NOW(), NOW()),
  (gen_cuid(), 'safety_team',         'Focused access to SOS events, live tracking, and emergency actions.', TRUE, NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- ─── 3. Assign permissions to roles ──────────────────────────

-- Super Admin: ALL permissions
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'super_admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Operations Manager
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN (
  'customers.read', 'customers.update', 'customers.suspend',
  'drivers.read', 'drivers.create', 'drivers.update', 'drivers.suspend',
  'rides.read', 'rides.create', 'rides.update', 'rides.cancel',
  'kyc.read',
  'tracking.read',
  'support.read', 'support.create', 'support.update', 'support.reply',
  'payments.read',
  'notifications.read', 'notifications.create', 'notifications.send',
  'analytics.read',
  'coupons.read',
  'fare.read', 'fare.update',
  'sos.manage',
  'subscriptions.read', 'subscriptions.create', 'subscriptions.update'
)
WHERE r.name = 'operations_manager'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Support Executive
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN (
  'customers.read',
  'drivers.read',
  'rides.read',
  'payments.read',
  'support.read', 'support.create', 'support.update', 'support.reply',
  'kyc.read'
)
WHERE r.name = 'support_executive'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- KYC Verifier
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN (
  'drivers.read',
  'kyc.read', 'kyc.verify', 'kyc.reject'
)
WHERE r.name = 'kyc_verifier'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Finance
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN (
  'payments.read', 'payments.refund',
  'wallet.read', 'wallet.topup', 'wallet.withdraw',
  'coupons.read', 'coupons.create', 'coupons.update',
  'analytics.read',
  'rides.read'
)
WHERE r.name = 'finance'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Analytics Viewer
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN (
  'analytics.read',
  'fare.read'
)
WHERE r.name = 'analytics_viewer'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Safety Team
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN (
  'rides.read',
  'tracking.read',
  'drivers.read', 'drivers.update',
  'customers.read',
  'sos.manage',
  'notifications.read',
  'support.read', 'support.create', 'support.update', 'support.reply'
)
WHERE r.name = 'safety_team'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- ─── 4. Super Admin user accounts ─────────────────────────────
-- The admin panel bootstraps the actual passwords via bcrypt in
-- backend/src/utils/bootstrap.js on first startup. This SQL seeds
-- a placeholder account so the Prisma schema is satisfied before
-- the app runs. The app's bootstrap.js will update passwords on start.
--
-- Credentials seeded here (bcrypt hash of 'Torkkwomen@2026#'):
--   Email:    torkk@admin.in
--   Password: Torkkwomen@2026#
--
-- IMPORTANT: Change default credentials immediately in production.
--            Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD env vars.

INSERT INTO admins (id, email, password_hash, name, role_id, is_active, created_at, updated_at)
SELECT
  gen_cuid(),
  'torkk@admin.in',
  -- bcrypt hash of 'Torkkwomen@2026#' with cost 12
  '$2b$12$placeholder.hash.replace.on.boot.with.bootstrap.js',
  'Torkk Admin',
  r.id,
  TRUE,
  NOW(),
  NOW()
FROM roles r WHERE r.name = 'super_admin'
ON CONFLICT (email) DO NOTHING;

-- NOTE: The above password hash is a placeholder. The real hash
-- is generated by bootstrap.js on server startup. The app will
-- compare and update this hash automatically on first boot.

DO $$ BEGIN
  RAISE NOTICE '007_seed_admin.sql: 53 permissions, 7 roles, role_permissions, and admin account seeded.';
  RAISE NOTICE 'IMPORTANT: Start the backend server to trigger bootstrap.js — it will set the correct bcrypt password hash.';
END $$;
