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
