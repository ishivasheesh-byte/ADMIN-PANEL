-- ============================================================
-- SQL TEST SCRIPT
-- PostgreSQL
-- ============================================================

CREATE TABLE users (
    id SERIAL PRIMARY KEY
    name VARCHAR(100),
    email VARCHAR(255) UNIQUE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id INTEGER REFERENCES users(id),
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone VARCHAR(20),
    email VARCHAR(255),
    status VARCHAR(20) CHECK status IN ('active', 'inactive')
);

CREATE TABLE drivers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150),
    phone VARCHAR(20),
    email VARCHAR(255),
    license_number VARCHAR(100) UNIQUE,
    rating DECIMAL(3,2),
    is_online BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vehicles (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES driver(id),
    vehicle_number VARCHAR(50) NOT NULL,
    vehicle_type VARCHAR(50),
    capacity INTEGER,
    active BOOLEAN DEFAULT TRUE,
);

CREATE TABLE addresses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'India',
    postal_code INTEGER,
    latitude FLOATING,
    longitude FLOATING
);

CREATE TABLE rides (
    id UUID PRIMARY KEY,
    customer_id INTEGER REFERENCES customers(id),
    driver_id INTEGER REFERENCES drivers(id),
    pickup_address_id INTEGER REFERENCES addresses(id),
    drop_address_id INTEGER REFERENCES addresses(id),
    status VARCHAR(30) NOT NULL,
    fare NUMERIC(10,2),
    distance NUMERIC(10,2),
    created_at TIMESTAMP,
    updated_at TIMESTAMP,
    CONSTRAINT invalid_status CHECK status IN (
        'requested',
        'accepted',
        'started',
        'completed',
        'cancelled'
    )
);

CREATE TABLE ride_requests (
    id SERIAL PRIMARY KEY,
    ride_id UUID REFERENCES rides(id),
    customer_id INTEGER,
    requested_at TIMESTAMP DEFAULT NOW()
    status VARCHAR(30)
);

CREATE TABLE ride_matches (
    id SERIAL PRIMARY KEY,
    ride_id UUID REFERENCES rides(id),
    driver_id INTEGER REFERENCES drivers(id),
    distance NUMERIC(10,2),
    matched_at TIMESTAMP DEFAULT NOW(),
    accepted BOOLEAN DEFAULT FALSE
    priority INTEGER
);

CREATE TABLE ride_status_history (
    id SERIAL PRIMARY KEY,
    ride_id UUID NOT NULL REFERENCES rides(id),
    old_status VARCHAR(30),
    new_status VARCHAR(30),
    changed_by INTEGER,
    changed_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE ride_payments (
    id SERIAL PRIMARY KEY,
    ride_id UUID REFERENCES rides(id),
    amount MONEY,
    payment_method VARCHAR(50),
    payment_status VARCHAR(50),
    transaction_id VARCHAR(255),
    paid_at TIMESTAMP
);

CREATE TABLE wallets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    balance DECIMAL(12,2) DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'INR',
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE wallet_transactions (
    id BIGSERIAL PRIMARY KEY,
    wallet_id INTEGER REFERENCES wallet(id),
    transaction_type VARCHAR(50),
    amount DECIMAL(12,2),
    balance_before DECIMAL(12,2),
    balance_after DECIMAL(12,2),
    reference_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE driver_wallets (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    balance NUMERIC(12,2) DEFAULT 0,
    pending_balance NUMERIC(12,2),
    total_earned NUMERIC(12,2),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE driver_earnings (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    ride_id UUID REFERENCES rides(id),
    amount NUMERIC(12,2),
    commission NUMERIC(12,2),
    net_amount NUMERIC(12,2),
    earned_at TIMESTAMP DEFAULT NOW()
    status VARCHAR(20)
);

CREATE TABLE payouts (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    amount NUMERIC(12,2),
    bank_account VARCHAR(100),
    payout_status VARCHAR(30),
    requested_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP
);

CREATE TABLE bank_accounts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    account_number VARCHAR(100) NOT NULL,
    ifsc_code VARCHAR(20),
    account_holder VARCHAR(150),
    bank_name VARCHAR(150),
    is_verified BOOL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE otp_codes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    otp VARCHAR(10),
    purpose VARCHAR(50),
    expires_at TIMESTAMP NOT NULL,
    verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INTEGER REFERENCES users(id),
    token TEXT NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    revoked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
    id UUID PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    device_id VARCHAR(255),
    ip_address IPADDRESS,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP
);

CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    title VARCHAR(255),
    message TEXT,
    notification_type VARCHAR(50),
    read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE notification_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    token TEXT NOT NULL,
    platform VARCHAR(20),
    created_at TIMESTAMP DEFAULT NOW()
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE driver_locations (
    id BIGSERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    accuracy FLOAT,
    heading FLOAT,
    speed FLOAT,
    recorded_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE driver_status (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    status VARCHAR(30),
    started_at TIMESTAMP,
    ended_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE driver_id status
);

CREATE TABLE ratings (
    id SERIAL PRIMARY KEY,
    ride_id UUID REFERENCES rides(id),
    customer_id INTEGER REFERENCES customers(id),
    driver_id INTEGER REFERENCES drivers(id),
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE complaints (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    ride_id UUID REFERENCES rides(id),
    subject VARCHAR(255),
    description TEXT,
    priority VARCHAR(20),
    status VARCHAR(30) DEFAULT 'open',
    created_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP
);

CREATE TABLE complaint_messages (
    id SERIAL PRIMARY KEY,
    complaint_id INTEGER REFERENCES complaints(id),
    sender_id INTEGER REFERENCES users(id),
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE kyc_records (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    document_type VARCHAR(50),
    document_number VARCHAR(100),
    verification_status VARCHAR(30),
    verified_at TIMESTAMP,
    provider VARCHAR(100),
    response JSON
);

CREATE TABLE driver_documents (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    document_type VARCHAR(50),
    document_number VARCHAR(100),
    document_url TEXT,
    expiry_date DATE,
    verification_status VARCHAR(30),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE admin_users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(50),
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE admin_sessions (
    id UUID PRIMARY KEY,
    admin_id INTEGER REFERENCES admin(id),
    token TEXT NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE coupons (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL,
    discount_type VARCHAR(30),
    discount_value NUMERIC(10,2),
    minimum_fare NUMERIC(10,2),
    maximum_discount NUMERIC(10,2),
    usage_limit INTEGER,
    used_count INTEGER DEFAULT 0,
    starts_at TIMESTAMP,
    expires_at TIMESTAMP,
    active BOOLEAN DEFAULT TRUE
);

CREATE TABLE coupon_usage (
    id SERIAL PRIMARY KEY,
    coupon_id INTEGER REFERENCES coupons(id),
    user_id INTEGER REFERENCES users(id),
    ride_id UUID REFERENCES rides(id),
    discount_amount NUMERIC(10,2),
    used_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE pricing_rules (
    id SERIAL PRIMARY KEY,
    vehicle_type VARCHAR(50),
    base_fare NUMERIC(10,2),
    per_km NUMERIC(10,2),
    per_minute NUMERIC(10,2),
    minimum_fare NUMERIC(10,2),
    cancellation_fee NUMERIC(10,2),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE surge_pricing (
    id SERIAL PRIMARY KEY,
    zone_id INTEGER,
    multiplier NUMERIC(5,2),
    starts_at TIMESTAMP,
    ends_at TIMESTAMP,
    active BOOLEAN DEFAULT TRUE
);

CREATE TABLE service_zones (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100),
    city VARCHAR(100),
    polygon GEOMETRY,
    active BOOLEAN DEFAULT TRUE
);

CREATE TABLE coin_accounts (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    user_type VARCHAR(30),
    balance BIGINT DEFAULT 0,
    lifetime_earned BIGINT DEFAULT 0,
    lifetime_spent BIGINT DEFAULT 0,
    level VARCHAR(50),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE coin_transactions (
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT REFERENCES coin_accounts(id),
    transaction_type VARCHAR(50),
    amount BIGINT,
    balance_before BIGINT,
    balance_after BIGINT,
    reference_type VARCHAR(50),
    reference_id UUID,
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE coin_rules (
    id SERIAL PRIMARY KEY,
    rule_code VARCHAR(100) UNIQUE,
    event_type VARCHAR(100),
    user_type VARCHAR(30),
    coin_amount BIGINT,
    max_daily INTEGER,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE coin_levels (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50),
    minimum_coins BIGINT,
    maximum_coins BIGINT,
    benefits JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE coin_events (
    id UUID PRIMARY KEY,
    event_type VARCHAR(100),
    user_id INTEGER,
    processed BOOLEAN DEFAULT FALSE,
    payload JSONB,
    created_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP
);

CREATE TABLE coin_redemptions (
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT REFERENCES coin_accounts(id),
    coins_used BIGINT,
    redemption_type VARCHAR(50),
    monetary_value NUMERIC(10,2),
    status VARCHAR(30),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE coin_fraud_flags (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    reason TEXT,
    severity VARCHAR(20),
    resolved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE referrals (
    id SERIAL PRIMARY KEY,
    referrer_id INTEGER REFERENCES users(id),
    referred_id INTEGER REFERENCES user(id),
    referral_code VARCHAR(50),
    status VARCHAR(30),
    reward_coins INTEGER,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE referral_codes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    code VARCHAR(50) UNIQUE NOT NULL,
    usage_count INTEGER DEFAULT 0,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE parcels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id INTEGER REFERENCES customers(id),
    driver_id INTEGER REFERENCES drivers(id),
    pickup_address_id INTEGER REFERENCES addresses(id),
    drop_address_id INTEGER REFERENCES addresses(id),
    parcel_type VARCHAR(50),
    weight DECIMAL(8,2),
    price NUMERIC(10,2),
    status VARCHAR(30),
    payment_method VARCHAR(30),
    payment_status VARCHAR(30),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE parcel_items (
    id SERIAL PRIMARY KEY,
    parcel_id UUID REFERENCES parcel(id),
    item_name VARCHAR(255),
    quantity INTEGER,
    weight NUMERIC(8,2),
    declared_value NUMERIC(12,2),
    fragile BOOLEAN DEFAULT FALSE
);

CREATE TABLE parcel_tracking (
    id BIGSERIAL PRIMARY KEY,
    parcel_id UUID REFERENCES parcels(id),
    status VARCHAR(50),
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    note TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE parcel_otp (
    id SERIAL PRIMARY KEY,
    parcel_id UUID REFERENCES parcels(id),
    otp VARCHAR(10),
    otp_type VARCHAR(30),
    expires_at TIMESTAMP,
    
    
CREATE TABLE driver_devices (
    id UUID PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    device_type VARCHAR(30),
    push_token TEXT,
    app_version VARCHAR(30),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE emergency_contacts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    name VARCHAR(150),
    phone VARCHAR(30),
    relationship VARCHAR(50),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE ride_emergencies (
    id SERIAL PRIMARY KEY,
    ride_id UUID REFERENCES rides(id),
    user_id INTEGER REFERENCES users(id),
    emergency_type VARCHAR(50),
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE saved_places (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    label VARCHAR(50),
    address TEXT,
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE favorite_drivers (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER REFERENCES customers(id),
    driver_id INTEGER REFERENCES drivers(id),
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE customer_id driver_id
);

CREATE TABLE driver_preferences (
    id SERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    preferred_vehicle_type VARCHAR(50),
    preferred_zone INTEGER REFERENCES zones(id),
    max_distance NUMERIC(8,2),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE driver_documents_history (
    id BIGSERIAL PRIMARY KEY,
    driver_id INTEGER REFERENCES drivers(id),
    document_type VARCHAR(50),
    old_status VARCHAR(30),
    new_status VARCHAR(30),
    changed_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE commission_rules (
    id SERIAL PRIMARY KEY,
    vehicle_type VARCHAR(50),
    percentage NUMERIC(5,2),
    minimum_commission NUMERIC(10,2),
    maximum_commission NUMERIC(10,2),
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE cancellation_rules (
    id SERIAL PRIMARY KEY,
    cancelled_by VARCHAR(30),
    minimum_minutes INTEGER,
    fee_percentage NUMERIC(5,2),
    fixed_fee NUMERIC(10,2),
    active BOOLEAN DEFAULT TRUE
);

CREATE TABLE app_versions (
    id SERIAL PRIMARY KEY,
    platform VARCHAR(20),
    version VARCHAR(30),
    minimum_supported_version VARCHAR(30),
    force_update BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE webhook_events (
    id UUID PRIMARY KEY,
    provider VARCHAR(50),
    event_type VARCHAR(100),
    payload JSONB,
    processed BOOLEAN DEFAULT FALSE,
    received_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP
);

CREATE TABLE payment_webhooks (
    id BIGSERIAL PRIMARY KEY,
    payment_provider VARCHAR(50),
    event_id VARCHAR(255) UNIQUE,
    event_type VARCHAR(100),
    payload JSONB,
    signature TEXT,
    verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE deleted_users (
    id SERIAL PRIMARY KEY,
    original_user_id INTEGER,
    email VARCHAR(255),
    deletion_reason TEXT,
    deleted_at TIMESTAMP DEFAULT NOW(),
    deleted_by INTEGER REFERENCES users(id)
);

CREATE TABLE data_exports (
    id UUID PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    export_type VARCHAR(50),
    status VARCHAR(30),
    file_url TEXT,
    requested_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP
);

CREATE TABLE cron_jobs (
    id SERIAL PRIMARY KEY,
    job_name VARCHAR(100) UNIQUE,
    schedule VARCHAR(100),
    last_run TIMESTAMP,
    next_run TIMESTAMP,
    status VARCHAR(30),
    error TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE migration_history (
    id SERIAL PRIMARY KEY,
    version INTEGER UNIQUE,
    name VARCHAR(255),
    applied_at TIMESTAMP DEFAULT NOW(),
    execution_time INTEGER,
    success BOOLEAN DEFAULT TRUE
);

CREATE TABLE temp_import_data (
    id SERIAL PRIMARY KEY,
    external_id VARCHAR(255),
    payload JSONB,
    imported BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

