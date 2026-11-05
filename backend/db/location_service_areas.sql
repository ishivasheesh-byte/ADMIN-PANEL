CREATE TABLE IF NOT EXISTS service_areas (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  city VARCHAR(100) NOT NULL,
  latitude NUMERIC(10, 7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(11, 7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  radius_km NUMERIC(8, 2) NOT NULL CHECK (radius_km > 0 AND radius_km <= 500),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS location_area_notification_outbox (
  id BIGSERIAL PRIMARY KEY,
  area_id BIGINT NOT NULL REFERENCES service_areas(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS location_area_notify_pending_idx
  ON location_area_notification_outbox (next_attempt_at, created_at)
  WHERE status = 'pending';
