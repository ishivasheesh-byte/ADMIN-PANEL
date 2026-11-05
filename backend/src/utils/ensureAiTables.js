const { pool } = require('../config/pg');

/**
 * Ensures AI operations columns on `rides` table and creates `ai_safety_alerts` table
 * in an idempotent, safe manner without dropping any data.
 */
async function ensureAiTables() {
  try {
    // 1. Add missing columns to rides table
    await pool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'started_at'
        ) THEN
          ALTER TABLE rides ADD COLUMN started_at TIMESTAMP;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'completed_at'
        ) THEN
          ALTER TABLE rides ADD COLUMN completed_at TIMESTAMP;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'cancelled_at'
        ) THEN
          ALTER TABLE rides ADD COLUMN cancelled_at TIMESTAMP;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'planned_polyline'
        ) THEN
          ALTER TABLE rides ADD COLUMN planned_polyline TEXT;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'eta_seconds'
        ) THEN
          ALTER TABLE rides ADD COLUMN eta_seconds INTEGER;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'risk_score'
        ) THEN
          ALTER TABLE rides ADD COLUMN risk_score INTEGER DEFAULT 0;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'rides' AND column_name = 'anomaly_flags'
        ) THEN
          ALTER TABLE rides ADD COLUMN anomaly_flags JSONB DEFAULT '[]'::jsonb;
        END IF;

        -- Ensure sos_events triage and resolution columns exist
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'sos_events' AND column_name = 'reason'
        ) THEN
          ALTER TABLE sos_events ADD COLUMN reason TEXT;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'sos_events' AND column_name = 'triggered_by'
        ) THEN
          ALTER TABLE sos_events ADD COLUMN triggered_by VARCHAR(20) DEFAULT 'customer';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'sos_events' AND column_name = 'priority'
        ) THEN
          ALTER TABLE sos_events ADD COLUMN priority VARCHAR(20) DEFAULT 'critical';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'sos_events' AND column_name = 'resolution'
        ) THEN
          ALTER TABLE sos_events ADD COLUMN resolution TEXT;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'sos_events' AND column_name = 'notes'
        ) THEN
          ALTER TABLE sos_events ADD COLUMN notes TEXT;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'sos_events' AND column_name = 'acknowledged_at'
        ) THEN
          ALTER TABLE sos_events ADD COLUMN acknowledged_at TIMESTAMP;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'sos_events' AND column_name = 'resolved_at'
        ) THEN
          ALTER TABLE sos_events ADD COLUMN resolved_at TIMESTAMP;
        END IF;
      END $$;
    `);

    // 2. Create ai_safety_alerts table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ai_safety_alerts (
        id                       SERIAL            PRIMARY KEY,
        ride_id                  INTEGER           REFERENCES rides(id) ON DELETE CASCADE,
        driver_id                INTEGER           REFERENCES drivers(id) ON DELETE SET NULL,
        type                     VARCHAR(50)       NOT NULL,
        severity                 VARCHAR(20)       NOT NULL DEFAULT 'warning',
        status                   VARCHAR(30)       NOT NULL DEFAULT 'active',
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

      CREATE INDEX IF NOT EXISTS idx_ai_alerts_ride_status ON ai_safety_alerts(ride_id, status);
      CREATE INDEX IF NOT EXISTS idx_ai_alerts_severity_status ON ai_safety_alerts(severity, status);
      CREATE INDEX IF NOT EXISTS idx_ai_alerts_created_at ON ai_safety_alerts(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_ai_alerts_type ON ai_safety_alerts(type);
      CREATE INDEX IF NOT EXISTS idx_rides_driver_status ON rides(driver_id, status);
      CREATE INDEX IF NOT EXISTS idx_ride_locations_ride_time ON ride_locations(ride_id, recorded_at);
    `);

    console.log('[ensureAiTables] AI live operations tables and columns verified.');
  } catch (err) {
    console.error('[ensureAiTables] Notice during table check:', err.message);
  }
}

module.exports = { ensureAiTables };
