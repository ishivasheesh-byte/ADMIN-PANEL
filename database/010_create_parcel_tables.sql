-- =============================================================
-- 010_create_parcel_tables.sql
-- Torkk Admin Panel — Parcel Management Foundation (Phase 1)
-- =============================================================
-- Safe, additive migration: CREATE TABLE IF NOT EXISTS everywhere.
-- Zero DROP TABLE, zero TRUNCATE, zero modifications to existing tables.
-- Strict ON DELETE RESTRICT on all operational and audit relationships.
-- Zero financial triggers — financial settlement is strictly application-level.
-- =============================================================

BEGIN;

-- ─── 1. parcel_categories ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS parcel_categories (
  id                       SERIAL            PRIMARY KEY,
  code                     VARCHAR(50)       UNIQUE NOT NULL,
  name                     VARCHAR(100)      NOT NULL,
  description              TEXT,
  max_weight_kg            DECIMAL(6,2)      NOT NULL DEFAULT 5.00 CHECK (max_weight_kg > 0),
  max_length_cm            DECIMAL(6,2)      NOT NULL DEFAULT 50.00 CHECK (max_length_cm > 0),
  max_width_cm             DECIMAL(6,2)      NOT NULL DEFAULT 50.00 CHECK (max_width_cm > 0),
  max_height_cm            DECIMAL(6,2)      NOT NULL DEFAULT 50.00 CHECK (max_height_cm > 0),
  allowed_vehicle_types    TEXT[]            NOT NULL DEFAULT ARRAY['Bike', 'Auto'],
  requires_proof_of_delivery BOOLEAN         DEFAULT TRUE,
  requires_pickup_otp      BOOLEAN           DEFAULT TRUE,
  requires_delivery_otp    BOOLEAN           DEFAULT TRUE,
  is_active                BOOLEAN           DEFAULT TRUE,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE parcel_categories IS
  'Directory of approved parcel categories, physical constraints, vehicle compatibility, and verification rules.';

-- ─── 2. parcel_pricing_rules ──────────────────────────────────
CREATE TABLE IF NOT EXISTS parcel_pricing_rules (
  id                       SERIAL            PRIMARY KEY,
  category_id              INTEGER           NOT NULL REFERENCES parcel_categories(id) ON DELETE RESTRICT,
  region                   VARCHAR(100)      NOT NULL DEFAULT 'Delhi NCR',
  vehicle_type             VARCHAR(50)       NOT NULL DEFAULT 'Bike',
  base_fare                NUMERIC(10,2)     NOT NULL DEFAULT 40.00 CHECK (base_fare >= 0),
  base_distance_km         DECIMAL(6,2)      NOT NULL DEFAULT 2.00 CHECK (base_distance_km >= 0),
  per_km_rate              NUMERIC(10,2)     NOT NULL DEFAULT 12.00 CHECK (per_km_rate >= 0),
  base_weight_kg           DECIMAL(6,2)      NOT NULL DEFAULT 2.00 CHECK (base_weight_kg >= 0),
  per_kg_rate              NUMERIC(10,2)     NOT NULL DEFAULT 10.00 CHECK (per_kg_rate >= 0),
  platform_fee             NUMERIC(10,2)     NOT NULL DEFAULT 15.00 CHECK (platform_fee >= 0),
  waiting_charge_per_min   NUMERIC(10,2)     NOT NULL DEFAULT 2.00 CHECK (waiting_charge_per_min >= 0),
  free_waiting_minutes     INTEGER           NOT NULL DEFAULT 5 CHECK (free_waiting_minutes >= 0),
  peak_multiplier          DECIMAL(4,2)      NOT NULL DEFAULT 1.00 CHECK (peak_multiplier >= 1.00),
  return_fee_percent       NUMERIC(5,2)      NOT NULL DEFAULT 50.00 CHECK (return_fee_percent >= 0),
  cancellation_fee         NUMERIC(10,2)     NOT NULL DEFAULT 25.00 CHECK (cancellation_fee >= 0),
  special_handling_fee     NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (special_handling_fee >= 0),
  is_active                BOOLEAN           DEFAULT TRUE,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW(),
  UNIQUE(category_id, region, vehicle_type)
);

COMMENT ON TABLE parcel_pricing_rules IS
  'Regional fare configuration rules per parcel category and vehicle type. Centralized backend source of truth.';

-- ─── 3. parcels (Core Operational Delivery Entity) ─────────────
CREATE TABLE IF NOT EXISTS parcels (
  id                       SERIAL            PRIMARY KEY,
  tracking_number          VARCHAR(50)       UNIQUE NOT NULL,
  
  -- Sender (Customer) Information — Exact INTEGER FK matching users.id
  sender_id                INTEGER           REFERENCES users(id) ON DELETE SET NULL,
  sender_phone             VARCHAR(20)       NOT NULL,
  sender_name              VARCHAR(100)      NOT NULL,
  sender_email             VARCHAR(255),
  
  -- Receiver Information (External contact — zero forced customer foreign key)
  receiver_name            VARCHAR(100)      NOT NULL,
  receiver_phone           VARCHAR(20)       NOT NULL,
  receiver_alternate_phone VARCHAR(20),
  
  -- Assigned Fleet Driver — Exact INTEGER FK matching drivers.id
  driver_id                INTEGER           REFERENCES drivers(id) ON DELETE SET NULL,
  category_id              INTEGER           NOT NULL REFERENCES parcel_categories(id) ON DELETE RESTRICT,
  vehicle_type             VARCHAR(50)       NOT NULL DEFAULT 'Bike',
  
  -- Geospatial Waypoints & Instructions
  pickup_address           TEXT              NOT NULL,
  pickup_lat               DECIMAL(10,8)     NOT NULL,
  pickup_lng               DECIMAL(11,8)     NOT NULL,
  pickup_instructions      TEXT,
  drop_address             TEXT              NOT NULL,
  drop_lat                 DECIMAL(10,8)     NOT NULL,
  drop_lng                 DECIMAL(11,8)     NOT NULL,
  delivery_instructions    TEXT,
  distance_km              DECIMAL(8,3)      NOT NULL DEFAULT 0.000 CHECK (distance_km >= 0),
  estimated_duration_min   INTEGER           DEFAULT 0 CHECK (estimated_duration_min >= 0),
  
  -- Package Specifications
  weight_kg                DECIMAL(6,2)      NOT NULL DEFAULT 1.00 CHECK (weight_kg > 0),
  number_of_packages       INTEGER           NOT NULL DEFAULT 1 CHECK (number_of_packages >= 1),
  length_cm                DECIMAL(6,2)      DEFAULT 30.00 CHECK (length_cm >= 0),
  width_cm                 DECIMAL(6,2)      DEFAULT 20.00 CHECK (width_cm >= 0),
  height_cm                DECIMAL(6,2)      DEFAULT 15.00 CHECK (height_cm >= 0),
  package_description      TEXT,
  special_handling_instructions TEXT,
  declared_value           NUMERIC(10,2)     DEFAULT 0.00 CHECK (declared_value >= 0),
  
  -- Pricing Snapshot & Regional Metadata (Protects historical fares against future rule changes)
  pricing_region           VARCHAR(100)      NOT NULL DEFAULT 'Delhi NCR',
  pricing_snapshot         JSONB,
  
  -- Financial Ledger Breakdown (Exact NUMERIC values — zero float rounding errors)
  base_fare                NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (base_fare >= 0),
  distance_fare            NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (distance_fare >= 0),
  weight_fare              NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (weight_fare >= 0),
  platform_fee             NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (platform_fee >= 0),
  waiting_fee              NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (waiting_fee >= 0),
  peak_charge              NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (peak_charge >= 0),
  discount_amount          NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  coins_redeemed           INTEGER           NOT NULL DEFAULT 0 CHECK (coins_redeemed >= 0),
  coins_discount           NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (coins_discount >= 0),
  cancellation_fee         NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (cancellation_fee >= 0),
  return_fee               NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (return_fee >= 0),
  total_fare               NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (total_fare >= 0),
  driver_earnings          NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (driver_earnings >= 0),
  platform_revenue         NUMERIC(10,2)     NOT NULL DEFAULT 0.00 CHECK (platform_revenue >= 0),
  
  -- Payment & Settlement Status (Decoupled from operational status)
  payment_method           VARCHAR(20)       NOT NULL DEFAULT 'cash',
  payment_status           VARCHAR(30)       NOT NULL DEFAULT 'pending',
  settlement_status        VARCHAR(30)       NOT NULL DEFAULT 'unsettled', -- unsettled, settled, failed
  settled_at               TIMESTAMP,
  settlement_error         TEXT,
  transaction_id           VARCHAR(100),
  
  -- Operational Lifecycle Status
  status                   VARCHAR(40)       NOT NULL DEFAULT 'BOOKED',
  
  -- Cryptographic OTP Verification (Zero Plaintext Secrets)
  pickup_otp_hash          VARCHAR(128),
  pickup_otp_expires_at    TIMESTAMP,
  pickup_otp_attempts      INTEGER           NOT NULL DEFAULT 0,
  pickup_verified_at       TIMESTAMP,
  
  delivery_otp_hash        VARCHAR(128),
  delivery_otp_expires_at  TIMESTAMP,
  delivery_otp_attempts    INTEGER           NOT NULL DEFAULT 0,
  delivery_verified_at     TIMESTAMP,
  
  -- Cancellation & Failure Metadata
  cancellation_reason      TEXT,
  cancelled_by             VARCHAR(20),      -- customer, driver, admin, system
  failure_reason           TEXT,
  
  -- Time Audits & Soft Deletion
  estimated_delivery_time  TIMESTAMP,
  actual_delivery_time     TIMESTAMP,
  deleted_at               TIMESTAMP,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE parcels IS
  'Core operational parcel delivery entity. Financial breakdown stored as exact NUMERIC. Zero plaintext OTPs.';

-- ─── 4. parcel_proofs (Multi-Proof Verification Registry) ──────
CREATE TABLE IF NOT EXISTS parcel_proofs (
  id                       SERIAL            PRIMARY KEY,
  parcel_id                INTEGER           NOT NULL REFERENCES parcels(id) ON DELETE RESTRICT,
  proof_type               VARCHAR(50)       NOT NULL, -- 'otp', 'signature', 'photo', 'receiver_confirmation'
  storage_url              TEXT,
  metadata                 JSONB,
  verified_by_type         VARCHAR(30)       NOT NULL DEFAULT 'driver', -- 'driver', 'admin', 'system'
  verified_by_id           VARCHAR(100),
  verified_at              TIMESTAMP         DEFAULT NOW(),
  created_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE parcel_proofs IS
  'Multi-modal proof of delivery records (OTP verification, digital signatures, package drop photos). Retained permanently.';

-- ─── 5. parcel_status_history (Immutable Audit Trail) ──────────
CREATE TABLE IF NOT EXISTS parcel_status_history (
  id                       SERIAL            PRIMARY KEY,
  parcel_id                INTEGER           NOT NULL REFERENCES parcels(id) ON DELETE RESTRICT,
  from_status              VARCHAR(50),
  to_status                VARCHAR(50)       NOT NULL,
  actor_type               VARCHAR(30)       NOT NULL, -- 'admin', 'driver', 'customer', 'system'
  actor_id                 VARCHAR(100),
  latitude                 DECIMAL(10,8),
  longitude                DECIMAL(11,8),
  remarks                  TEXT,
  metadata                 JSONB,
  created_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE parcel_status_history IS
  'Append-only immutable operational audit trail. Captures every state transition, actor, GPS point, and timestamp.';

-- ─── 6. parcel_driver_assignments (Assignment & Reassignment History)
CREATE TABLE IF NOT EXISTS parcel_driver_assignments (
  id                       SERIAL            PRIMARY KEY,
  parcel_id                INTEGER           NOT NULL REFERENCES parcels(id) ON DELETE RESTRICT,
  driver_id                INTEGER           NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
  assigned_by_type         VARCHAR(30)       NOT NULL DEFAULT 'admin', -- 'admin', 'system'
  assigned_by_id           VARCHAR(100),
  status                   VARCHAR(30)       NOT NULL DEFAULT 'assigned', -- 'assigned', 'accepted', 'rejected', 'reassigned', 'cancelled'
  rejection_reason         TEXT,
  distance_to_pickup_km    DECIMAL(6,2),
  assigned_at              TIMESTAMP         DEFAULT NOW(),
  responded_at             TIMESTAMP
);

COMMENT ON TABLE parcel_driver_assignments IS
  'Historical tracking of all driver dispatch and assignment attempts. Required for acceptance and cancellation analytics.';

-- ─── 7. parcel_disputes (Complaints & Damage Claims) ───────────
CREATE TABLE IF NOT EXISTS parcel_disputes (
  id                       SERIAL            PRIMARY KEY,
  dispute_number           VARCHAR(50)       UNIQUE NOT NULL,
  parcel_id                INTEGER           NOT NULL REFERENCES parcels(id) ON DELETE RESTRICT,
  complainant_type         VARCHAR(30)       NOT NULL, -- 'sender', 'receiver', 'driver'
  complainant_id           VARCHAR(50),
  complainant_name         VARCHAR(100),
  complainant_phone        VARCHAR(20),
  category                 VARCHAR(50)       NOT NULL, -- damaged_package, missing_item, late_delivery, wrong_address, driver_misbehavior, overcharge, other
  description              TEXT              NOT NULL,
  evidence_urls            TEXT[]            DEFAULT ARRAY[]::TEXT[],
  claimed_amount           NUMERIC(10,2)     DEFAULT 0.00 CHECK (claimed_amount >= 0),
  refund_amount            NUMERIC(10,2)     DEFAULT 0.00 CHECK (refund_amount >= 0),
  status                   VARCHAR(30)       NOT NULL DEFAULT 'OPEN', -- OPEN, UNDER_REVIEW, RESOLVED, REJECTED, ESCALATED
  priority                 VARCHAR(20)       NOT NULL DEFAULT 'medium', -- low, medium, high, critical
  assigned_admin_id        VARCHAR(100),
  resolution_notes         TEXT,
  resolved_at              TIMESTAMP,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE parcel_disputes IS
  'Customer/driver dispute and claims registry with evidence links, refund tracking, and resolution notes.';

-- ─── 8. parcel_restrictions (Prohibited Items Registry) ────────
CREATE TABLE IF NOT EXISTS parcel_restrictions (
  id                       SERIAL            PRIMARY KEY,
  item_name                VARCHAR(150)      NOT NULL,
  category                 VARCHAR(50)       NOT NULL, -- hazardous, illegal, perishable, fragile, high_value, restricted_by_law, oversize
  severity                 VARCHAR(50)       NOT NULL DEFAULT 'prohibited', -- prohibited, conditional_approval, requires_special_handling
  description              TEXT              NOT NULL,
  customer_notice          TEXT,
  applicable_regions       TEXT[]            DEFAULT ARRAY['Delhi NCR'],
  is_active                BOOLEAN           DEFAULT TRUE,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

COMMENT ON TABLE parcel_restrictions IS
  'Configurable directory of hazardous and prohibited goods for customer advisory and compliance enforcement.';

-- ─── 9. High-Performance B-tree Indexes ────────────────────────
CREATE INDEX IF NOT EXISTS idx_parcels_status ON parcels(status);
CREATE INDEX IF NOT EXISTS idx_parcels_driver_id ON parcels(driver_id);
CREATE INDEX IF NOT EXISTS idx_parcels_sender_id ON parcels(sender_id);
CREATE INDEX IF NOT EXISTS idx_parcels_sender_phone ON parcels(sender_phone);
CREATE INDEX IF NOT EXISTS idx_parcels_receiver_phone ON parcels(receiver_phone);
CREATE INDEX IF NOT EXISTS idx_parcels_category_id ON parcels(category_id);
CREATE INDEX IF NOT EXISTS idx_parcels_created_at ON parcels(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_parcels_settlement_status ON parcels(settlement_status);

CREATE INDEX IF NOT EXISTS idx_parcel_proofs_parcel_id ON parcel_proofs(parcel_id);
CREATE INDEX IF NOT EXISTS idx_parcel_status_history_parcel_id ON parcel_status_history(parcel_id);
CREATE INDEX IF NOT EXISTS idx_parcel_driver_assignments_parcel ON parcel_driver_assignments(parcel_id);
CREATE INDEX IF NOT EXISTS idx_parcel_driver_assignments_driver ON parcel_driver_assignments(driver_id);
CREATE INDEX IF NOT EXISTS idx_parcel_disputes_parcel_id ON parcel_disputes(parcel_id);
CREATE INDEX IF NOT EXISTS idx_parcel_disputes_status ON parcel_disputes(status);

-- ─── 10. Lightweight Database Triggers (CDC & Timestamps) ──────
-- (Zero financial triggers — settlement is application-level)
CREATE OR REPLACE TRIGGER trg_torkk_admin_parcels_notify
  AFTER INSERT OR UPDATE OR DELETE ON parcels
  FOR EACH ROW EXECUTE FUNCTION notify_torkk_admin_event();

CREATE OR REPLACE TRIGGER trg_set_parcels_updated_at
  BEFORE UPDATE ON parcels
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_set_parcel_categories_updated_at
  BEFORE UPDATE ON parcel_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_set_parcel_pricing_rules_updated_at
  BEFORE UPDATE ON parcel_pricing_rules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_set_parcel_disputes_updated_at
  BEFORE UPDATE ON parcel_disputes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_set_parcel_restrictions_updated_at
  BEFORE UPDATE ON parcel_restrictions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 11. Reference Data: Seed Core Parcel Categories ───────────
INSERT INTO parcel_categories (code, name, description, max_weight_kg, max_length_cm, max_width_cm, max_height_cm, allowed_vehicle_types, requires_proof_of_delivery, requires_pickup_otp, requires_delivery_otp)
VALUES
  ('documents', 'Documents & Envelopes', 'Legal papers, passports, certificates, letters', 2.00, 40.00, 30.00, 5.00, ARRAY['Bike', 'Auto'], TRUE, TRUE, TRUE),
  ('small_package', 'Small Package', 'Books, cosmetics, small accessories, keys', 5.00, 35.00, 25.00, 20.00, ARRAY['Bike', 'Auto'], TRUE, TRUE, TRUE),
  ('groceries', 'Groceries & Daily Essentials', 'Packaged groceries, fruits, vegetables, medicines', 15.00, 50.00, 40.00, 30.00, ARRAY['Bike', 'Auto', 'Cab'], TRUE, TRUE, TRUE),
  ('clothing', 'Apparel & Lifestyle', 'Garments, shoes, retail shopping bags', 10.00, 60.00, 40.00, 30.00, ARRAY['Bike', 'Auto', 'Cab'], TRUE, TRUE, TRUE),
  ('electronics', 'Electronics & Gadgets', 'Mobile phones, laptops, audio accessories, chargers', 8.00, 45.00, 35.00, 20.00, ARRAY['Bike', 'Auto', 'Cab'], TRUE, TRUE, TRUE),
  ('household', 'Household & Home Decor', 'Kitchenware, soft furnishings, home supplies', 25.00, 80.00, 60.00, 50.00, ARRAY['Auto', 'Cab'], TRUE, TRUE, TRUE),
  ('business', 'Business & Office Cargo', 'Bulk samples, stationery boxes, inventory transfers', 30.00, 90.00, 70.00, 60.00, ARRAY['Auto', 'Cab'], TRUE, TRUE, TRUE),
  ('other', 'General Permitted Items', 'General allowed items complying with safety policy', 15.00, 60.00, 50.00, 40.00, ARRAY['Bike', 'Auto', 'Cab'], TRUE, TRUE, TRUE)
ON CONFLICT (code) DO NOTHING;

-- ─── 12. Reference Data: Seed Base Pricing Rules (Delhi NCR) ───
INSERT INTO parcel_pricing_rules (category_id, region, vehicle_type, base_fare, base_distance_km, per_km_rate, base_weight_kg, per_kg_rate, platform_fee, waiting_charge_per_min, free_waiting_minutes, peak_multiplier, return_fee_percent, cancellation_fee, special_handling_fee)
SELECT 
  pc.id, 'Delhi NCR', 'Bike', 40.00, 2.00, 12.00, 2.00, 10.00, 15.00, 2.00, 5, 1.00, 50.00, 25.00, 0.00
FROM parcel_categories pc
WHERE 'Bike' = ANY(pc.allowed_vehicle_types)
ON CONFLICT (category_id, region, vehicle_type) DO NOTHING;

INSERT INTO parcel_pricing_rules (category_id, region, vehicle_type, base_fare, base_distance_km, per_km_rate, base_weight_kg, per_kg_rate, platform_fee, waiting_charge_per_min, free_waiting_minutes, peak_multiplier, return_fee_percent, cancellation_fee, special_handling_fee)
SELECT 
  pc.id, 'Delhi NCR', 'Auto', 60.00, 2.00, 16.00, 5.00, 12.00, 20.00, 2.50, 5, 1.00, 50.00, 35.00, 0.00
FROM parcel_categories pc
WHERE 'Auto' = ANY(pc.allowed_vehicle_types)
ON CONFLICT (category_id, region, vehicle_type) DO NOTHING;

-- ─── 13. Reference Data: Seed Prohibited Goods Registry ────────
INSERT INTO parcel_restrictions (item_name, category, severity, description, customer_notice, applicable_regions)
VALUES
  ('Explosives & Firecrackers', 'hazardous', 'prohibited', 'Fireworks, ammunition, flammable gunpowder or flares', 'Strictly prohibited under transportation safety regulations.', ARRAY['Delhi NCR']),
  ('Flammable Liquids & Gases', 'hazardous', 'prohibited', 'Petrol, diesel, LPG cylinders, butane lighters, solvents', 'Flammable fuel or gas transport is prohibited on delivery fleet.', ARRAY['Delhi NCR']),
  ('Illegal Drugs & Narcotics', 'illegal', 'prohibited', 'Controlled substances, banned pharmaceuticals, contraband', 'Possession and transit of contraband violates national law.', ARRAY['Delhi NCR']),
  ('Firearms & Weapons', 'illegal', 'prohibited', 'Guns, knives with blades > 9 inches, tactical weapons', 'Weapons cannot be transported under any circumstances.', ARRAY['Delhi NCR']),
  ('Hazardous Chemicals & Corrosives', 'hazardous', 'prohibited', 'Acids, bleaches, radioactive materials, poisons', 'Toxic chemical substances are strictly banned.', ARRAY['Delhi NCR']),
  ('Cash & Bearer Instruments', 'high_value', 'prohibited', 'Physical currency notes, gold bullion, bearer bonds', 'Platform policy does not cover cash or physical bullion transit.', ARRAY['Delhi NCR']),
  ('Perishable Raw Meat & Seafood', 'perishable', 'conditional_approval', 'Raw unfrozen meat requiring continuous sub-zero refrigeration', 'Only permitted in temperature-controlled packaging.', ARRAY['Delhi NCR']),
  ('Fragile Glassware Without Padding', 'fragile', 'requires_special_handling', 'Unboxed glass, mirrors, ceramics without bubble packaging', 'Must be properly boxed and clearly marked as fragile.', ARRAY['Delhi NCR'])
ON CONFLICT DO NOTHING;

-- ─── 14. Seed RBAC Permissions for Parcels ─────────────────────
INSERT INTO permissions (id, name, module, description, created_at)
VALUES
  (gen_cuid(), 'parcels.read',         'parcels', 'View parcel deliveries, tracking, and reports', NOW()),
  (gen_cuid(), 'parcels.create',       'parcels', 'Create new parcel delivery orders',             NOW()),
  (gen_cuid(), 'parcels.assign',       'parcels', 'Assign and reassign drivers to parcels',        NOW()),
  (gen_cuid(), 'parcels.update',       'parcels', 'Update parcel details and verify deliveries',   NOW()),
  (gen_cuid(), 'parcels.cancel',       'parcels', 'Cancel parcel delivery orders',                 NOW()),
  (gen_cuid(), 'parcels.disputes',     'parcels', 'Review and resolve parcel disputes & claims',   NOW()),
  (gen_cuid(), 'parcels.pricing',      'parcels', 'Manage parcel pricing rules and category rates',NOW()),
  (gen_cuid(), 'parcels.categories',   'parcels', 'Manage parcel categories and restrictions',     NOW()),
  (gen_cuid(), 'parcels.reports',      'parcels', 'View and export parcel analytics reports',      NOW())
ON CONFLICT (name) DO NOTHING;

-- Map Parcel Permissions to Default Roles
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE p.module = 'parcels'
  AND r.name IN ('super_admin', 'operations_manager')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE p.name IN ('parcels.read', 'parcels.disputes')
  AND r.name = 'support_executive'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE p.name IN ('parcels.read', 'parcels.pricing', 'parcels.reports')
  AND r.name = 'finance'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (id, role_id, permission_id)
SELECT gen_cuid(), r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE p.name IN ('parcels.read', 'parcels.reports')
  AND r.name = 'analytics_viewer'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
