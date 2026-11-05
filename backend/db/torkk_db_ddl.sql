-- ============================================
-- TORKK DB DDL
-- Real production database shared by the Go backend (trokk-user-BE)
-- and the Node Admin Panel (Torkk-Admin-Panel-Backend).
-- Mirrors exactly the schema the Go backend auto-creates in main.go
-- plus the wallet tables it references at runtime.
-- ============================================

-- Create the database (run while connected to `postgres`).
CREATE DATABASE torkk_db;

-- ============================================
-- TABLE: users (Customers/Riders)
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    phone VARCHAR(20) UNIQUE NOT NULL,
    full_name VARCHAR(100),
    gender VARCHAR(20),
    profile_photo_url TEXT,
    dob VARCHAR(50),
    aadhaar_number VARCHAR(30),
    has_biometric BOOLEAN DEFAULT FALSE,
    biometric_type VARCHAR(20),
    email VARCHAR(255),
    current_latitude DECIMAL(10, 8),
    current_longitude DECIMAL(11, 8),
    current_location_address TEXT,
    current_location_updated_at TIMESTAMP,
    aadhaar_photo_base64 TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    city VARCHAR(100)
);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'phone_unique') THEN
        ALTER TABLE users ADD CONSTRAINT phone_unique UNIQUE (phone);
    END IF;
END $$;

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS city VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- ============================================
-- TABLE: drivers
-- ============================================
CREATE TABLE IF NOT EXISTS drivers (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(100),
    phone VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(100),
    gender VARCHAR(20),
    dob VARCHAR(50),
    aadhaar_number VARCHAR(30) UNIQUE,
    pan_number VARCHAR(20) UNIQUE,
    driving_licence_number VARCHAR(50) UNIQUE,
    rc_number VARCHAR(50) UNIQUE,
    profile_photo_url TEXT,
    is_verified BOOLEAN DEFAULT FALSE,
    rating DECIMAL(2,1) DEFAULT 5.0,
    is_active BOOLEAN DEFAULT TRUE,
    vehicle_type VARCHAR(50),
    fcm_token TEXT,
    is_online BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_drivers_phone ON drivers(phone);
CREATE INDEX IF NOT EXISTS idx_drivers_verified ON drivers(is_verified);
CREATE INDEX IF NOT EXISTS idx_drivers_active ON drivers(is_active);

-- ============================================
-- TABLE: fcm_tokens
-- ============================================
CREATE TABLE IF NOT EXISTS fcm_tokens (
    id SERIAL PRIMARY KEY,
    phone VARCHAR(20) NOT NULL,
    user_type VARCHAR(20) NOT NULL DEFAULT 'driver',
    fcm_token TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (phone, user_type)
);

-- ============================================
-- TABLE: vehicles
-- ============================================
CREATE TABLE IF NOT EXISTS vehicles (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    vehicle_type VARCHAR(50) NOT NULL,
    plate_number VARCHAR(30) UNIQUE NOT NULL,
    model VARCHAR(100),
    insurance_provider VARCHAR(120),
    insurance_policy_number VARCHAR(80),
    insurance_expiry_date DATE
);

CREATE INDEX IF NOT EXISTS idx_vehicles_driver ON vehicles(driver_id);

-- ============================================
-- TABLE: driver_locations (live GPS for drivers)
-- ============================================
CREATE TABLE IF NOT EXISTS driver_locations (
    driver_id INTEGER PRIMARY KEY REFERENCES drivers(id),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS weather_alert_zones (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(11, 7) NOT NULL,
    radius_km INTEGER NOT NULL DEFAULT 5 CHECK (radius_km BETWEEN 1 AND 50),
    notify_customers BOOLEAN NOT NULL DEFAULT TRUE,
    notify_drivers BOOLEAN NOT NULL DEFAULT TRUE,
    notify_on_arrival BOOLEAN NOT NULL DEFAULT FALSE,
    arrival_message TEXT,
    cooldown_minutes INTEGER NOT NULL DEFAULT 60 CHECK (cooldown_minutes BETWEEN 15 AND 360),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_observed_level VARCHAR(16) NOT NULL DEFAULT 'none',
    last_alerted_level VARCHAR(16) NOT NULL DEFAULT 'none',
    last_alert_attempt_at TIMESTAMPTZ,
    last_checked_at TIMESTAMPTZ,
    created_by_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE weather_alert_zones ADD COLUMN IF NOT EXISTS notify_on_arrival BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE weather_alert_zones ADD COLUMN IF NOT EXISTS arrival_message TEXT;

CREATE INDEX IF NOT EXISTS idx_weather_alert_zones_enabled ON weather_alert_zones(is_enabled);

CREATE TABLE IF NOT EXISTS location_alert_zone_members (
    zone_id INTEGER NOT NULL REFERENCES weather_alert_zones(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_inside BOOLEAN NOT NULL DEFAULT FALSE,
    last_attempt_at TIMESTAMPTZ,
    last_notified_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (zone_id, user_id)
);

-- ============================================
-- TABLE: driver_documents (KYC)
-- ============================================
CREATE TABLE IF NOT EXISTS driver_documents (
    doc_id SERIAL PRIMARY KEY,
    driver_id INT REFERENCES drivers(id) ON DELETE CASCADE,
    doc_type VARCHAR(50),
    extracted_data JSONB,
    verification_status VARCHAR(20) DEFAULT 'PENDING',
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_driver_docs_driver ON driver_documents(driver_id);

-- ============================================
-- TABLE: driver_wallets
-- ============================================
CREATE TABLE IF NOT EXISTS driver_wallets (
    wallet_id SERIAL PRIMARY KEY,
    driver_id INT UNIQUE REFERENCES drivers(id) ON DELETE CASCADE,
    balance DECIMAL(10,2) DEFAULT 0.00,
    total_earnings DECIMAL(10,2) DEFAULT 0.00,
    last_settled_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_driver_wallets_driver ON driver_wallets(driver_id);

-- ============================================
-- TABLE: rides (Core table for all bookings)
-- ============================================
CREATE TABLE IF NOT EXISTS rides (
    id SERIAL PRIMARY KEY,
    customer_phone VARCHAR(20) REFERENCES users(phone),
    driver_id INTEGER REFERENCES drivers(id),
    pickup_lat DECIMAL(10, 8),
    pickup_lng DECIMAL(11, 8),
    pickup_address TEXT,
    drop_lat DECIMAL(10, 8),
    drop_lng DECIMAL(11, 8),
    drop_address TEXT,
    vehicle_type VARCHAR(50),
    distance_km DECIMAL(6,2),
    estimated_fare DECIMAL(8,2),
    driver_earnings DECIMAL(8,2),
    status VARCHAR(50) DEFAULT 'requested',
    transaction_id VARCHAR(100),
    upi_id VARCHAR(100),
    pickup_otp VARCHAR(10),
    payment_method VARCHAR(20),
    is_picked_up INTEGER DEFAULT 0,
    is_dropped INTEGER DEFAULT 0,
    male_passengers INTEGER DEFAULT 0,
    female_passengers INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rides_status ON rides(status);
CREATE INDEX IF NOT EXISTS idx_rides_customer ON rides(customer_phone);
CREATE INDEX IF NOT EXISTS idx_rides_driver ON rides(driver_id);
CREATE INDEX IF NOT EXISTS idx_rides_created ON rides(created_at);

-- ============================================
-- TABLE: sos_events (Emergency alerts)
-- ============================================
CREATE TABLE IF NOT EXISTS sos_events (
    id SERIAL PRIMARY KEY,
    ride_id INTEGER REFERENCES rides(id),
    customer_phone VARCHAR(20),
    lat DECIMAL(10, 8),
    lng DECIMAL(11, 8),
    status VARCHAR(50) DEFAULT 'active',
    reason TEXT,
    resolution TEXT,
    notes TEXT,
    triggered_by VARCHAR(20) DEFAULT 'customer',
    priority VARCHAR(20) DEFAULT 'critical',
    acknowledged_at TIMESTAMP,
    resolved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sos_ride ON sos_events(ride_id);
CREATE INDEX IF NOT EXISTS idx_sos_status ON sos_events(status);

-- ============================================
-- TABLE: emergency_contacts
-- ============================================
CREATE TABLE IF NOT EXISTS emergency_contacts (
    id SERIAL PRIMARY KEY,
    customer_phone VARCHAR(20) REFERENCES users(phone) ON DELETE CASCADE,
    contact_phone VARCHAR(20),
    contact_name VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(customer_phone, contact_phone)
);

CREATE INDEX IF NOT EXISTS idx_emergency_contacts_customer ON emergency_contacts(customer_phone);

-- ============================================
-- TABLE: otp_storage
-- ============================================
CREATE TABLE IF NOT EXISTS otp_storage (
    phone VARCHAR(20) PRIMARY KEY,
    otp VARCHAR(10) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- TABLE: customer_wallets (used by Go at runtime)
-- ============================================
CREATE TABLE IF NOT EXISTS customer_wallets (
    id SERIAL PRIMARY KEY,
    customer_phone VARCHAR(20) UNIQUE NOT NULL,
    balance DECIMAL(10,2) DEFAULT 0.00,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_customer_wallets_phone ON customer_wallets(customer_phone);

-- ============================================
-- TABLE: customer_wallet_transactions (used by Go at runtime)
-- ============================================
CREATE TABLE IF NOT EXISTS customer_wallet_transactions (
    id SERIAL PRIMARY KEY,
    customer_phone VARCHAR(20),
    type VARCHAR(20),
    amount DECIMAL(10,2),
    balance_after DECIMAL(10,2),
    description TEXT,
    razorpay_payment_id VARCHAR(100),
    status VARCHAR(20) DEFAULT 'completed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cwt_phone ON customer_wallet_transactions(customer_phone);
