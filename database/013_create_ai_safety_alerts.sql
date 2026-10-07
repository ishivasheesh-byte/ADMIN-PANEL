-- =============================================================
-- 013_create_ai_safety_alerts.sql
-- Torkk AI Live Ride Tracking & Operations MVP
-- Idempotent schema additions for AI monitoring and operations
-- =============================================================

-- 1. Ensure new operational columns on rides table
DO $$
BEGIN
  -- started_at
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'started_at'
  ) THEN
    ALTER TABLE rides ADD COLUMN started_at TIMESTAMP;
  END IF;

  -- completed_at
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'completed_at'
  ) THEN
    ALTER TABLE rides ADD COLUMN completed_at TIMESTAMP;
  END IF;

  -- cancelled_at
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'cancelled_at'
  ) THEN
    ALTER TABLE rides ADD COLUMN cancelled_at TIMESTAMP;
  END IF;

  -- planned_polyline
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'planned_polyline'
  ) THEN
    ALTER TABLE rides ADD COLUMN planned_polyline TEXT;
  END IF;

  -- eta_seconds
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'eta_seconds'
  ) THEN
    ALTER TABLE rides ADD COLUMN eta_seconds INTEGER;
  END IF;

  -- risk_score
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'risk_score'
  ) THEN
    ALTER TABLE rides ADD COLUMN risk_score INTEGER DEFAULT 0;
  END IF;

  -- anomaly_flags
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'anomaly_flags'
  ) THEN
    ALTER TABLE rides ADD COLUMN anomaly_flags JSONB DEFAULT '[]'::jsonb;
  END IF;
END $$;

-- 2. Create ai_safety_alerts table
CREATE TABLE IF NOT EXISTS ai_safety_alerts (
  id                       SERIAL            PRIMARY KEY,
  ride_id                  INTEGER           REFERENCES rides(id) ON DELETE CASCADE,
  driver_id                INTEGER           REFERENCES drivers(id) ON DELETE SET NULL,
  type                     VARCHAR(50)       NOT NULL,
  -- types: route_deviation, long_stop, eta_delay, destination_deviation, gps_issue, speed_anomaly, sos
  severity                 VARCHAR(20)       NOT NULL DEFAULT 'warning',
  -- severities: info, warning, high, critical
  status                   VARCHAR(30)       NOT NULL DEFAULT 'active',
  -- statuses: active, acknowledged, assigned, resolved, escalated
  title                    VARCHAR(255)      NOT NULL,
  description              TEXT              NOT NULL,
  explanation              TEXT,
  recommended_action       TEXT,
  evidence                 JSONB             DEFAULT '{}'::jsonb,
  confidence               DECIMAL(3,2)      DEFAULT 0.90,
  acknowledged_at          TIMESTAMP,
  acknowledged_by          TEXT,
  assigned_to              TEXT,
  resolved_at              TIMESTAMP,
  resolved_by              TEXT,
  resolution_notes         TEXT,
  escalated_at             TIMESTAMP,
  escalated_by             TEXT,
  escalation_reason        TEXT,
  created_at               TIMESTAMP         DEFAULT NOW(),
  updated_at               TIMESTAMP         DEFAULT NOW()
);

-- 3. Indexes for fast operational querying
CREATE INDEX IF NOT EXISTS idx_ai_alerts_ride_status ON ai_safety_alerts(ride_id, status);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_severity_status ON ai_safety_alerts(severity, status);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_created_at ON ai_safety_alerts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_type ON ai_safety_alerts(type);
CREATE INDEX IF NOT EXISTS idx_rides_driver_status ON rides(driver_id, status);
CREATE INDEX IF NOT EXISTS idx_ride_locations_ride_time ON ride_locations(ride_id, recorded_at);
