package database

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"

	"backend/internal/config"

	_ "github.com/lib/pq"
)

// TxFunc defines the callback signature executed within a managed transaction.
type TxFunc func(ctx context.Context, tx *sql.Tx) error

// WithTransaction executes fn inside a database transaction with automatic rollback and commit.
func WithTransaction(ctx context.Context, db *sql.DB, fn TxFunc) error {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{
		Isolation: sql.LevelReadCommitted,
	})
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}

	defer func() {
		if p := recover(); p != nil {
			_ = tx.Rollback()
			panic(p) // Re-throw panic after safe rollback
		}
	}()

	if err := fn(ctx, tx); err != nil {
		if rbErr := tx.Rollback(); rbErr != nil && !errors.Is(rbErr, sql.ErrTxDone) {
			return fmt.Errorf("transaction error: %w, rollback error: %v", err, rbErr)
		}
		return err
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	return nil
}

// InitPostgres initializes the PostgreSQL database connection and runs schemas.
func InitPostgres(cfg *config.Config) (*sql.DB, error) {
	host := cfg.DBHost
	port := cfg.DBPort
	user := cfg.DBUser
	password := cfg.DBPassword
	dbname := cfg.DBName
	sslmode := cfg.DBSSLMode

	connStr := fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=%s", host, port, user, password, dbname, sslmode)

	db, err := sql.Open("postgres", connStr)
	if err != nil {
		log.Fatalf("Error opening database connection: %v", err)
	}

	err = db.Ping()
	if err != nil {
		log.Printf("Warning: Database ping failed: %v. Database functionality might be limited.", err)
	} else {
		log.Println("Successfully connected to PostgreSQL database.")
	}

	// Alter users table to support DOB, Aadhaar, and biometric columns dynamically
	alterQuery := `
		CREATE TABLE IF NOT EXISTS users (
			id SERIAL PRIMARY KEY,
			phone VARCHAR(20) UNIQUE NOT NULL,
			full_name VARCHAR(100),
			gender VARCHAR(20),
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
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		ALTER TABLE users 
		ADD COLUMN IF NOT EXISTS dob VARCHAR(50), 
		ADD COLUMN IF NOT EXISTS aadhaar_number VARCHAR(30),
		ADD COLUMN IF NOT EXISTS has_biometric BOOLEAN DEFAULT FALSE,
		ADD COLUMN IF NOT EXISTS biometric_type VARCHAR(20),
		ADD COLUMN IF NOT EXISTS email VARCHAR(255),
		ADD COLUMN IF NOT EXISTS current_latitude DECIMAL(10, 8),
		ADD COLUMN IF NOT EXISTS current_longitude DECIMAL(11, 8),
		ADD COLUMN IF NOT EXISTS current_location_address TEXT,
		ADD COLUMN IF NOT EXISTS current_location_updated_at TIMESTAMP,
		ADD COLUMN IF NOT EXISTS aadhaar_photo_base64 TEXT;
	`
	_, err = db.Exec(alterQuery)
	if err != nil {
		log.Printf("Warning: Failed to execute users table schema upgrades: %v", err)
	} else {
		log.Println("Database schema upgraded with dob and aadhaar_number columns successfully.")
	}

	// Cut over the previous UUID-based admin coin tables before the core API
	// starts serving requests. The migration keeps archived tables and copies
	// their balances and ledger history into the customer/driver ledger.
	if err = migrateUUIDCoinLedger(db); err != nil {
		return nil, fmt.Errorf("migrate coin ledger to shared customer/driver schema: %w", err)
	}

	extendedSchemaQuery := `
		DO $$ 
		BEGIN 
		  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'phone_unique') THEN 
			ALTER TABLE users ADD CONSTRAINT phone_unique UNIQUE (phone); 
		  END IF; 
		END $$;
		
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
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		ALTER TABLE drivers ALTER COLUMN full_name DROP NOT NULL;
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS email VARCHAR(100);
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS dob VARCHAR(50);
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS aadhaar_number VARCHAR(30);
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS pan_number VARCHAR(20);
		CREATE UNIQUE INDEX IF NOT EXISTS drivers_pan_number_key ON drivers(pan_number);
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS driving_licence_number VARCHAR(50);
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS rc_number VARCHAR(50);
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS profile_photo_url TEXT;
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS vehicle_type VARCHAR(50);
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS fcm_token TEXT;
		ALTER TABLE drivers ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT FALSE;

		CREATE TABLE IF NOT EXISTS fcm_tokens (
			id SERIAL PRIMARY KEY,
			phone VARCHAR(20) NOT NULL,
			user_type VARCHAR(20) NOT NULL DEFAULT 'driver',
			fcm_token TEXT NOT NULL,
			updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			UNIQUE (phone, user_type)
		);

		CREATE TABLE IF NOT EXISTS location_notification_subscriptions (
			id BIGSERIAL PRIMARY KEY,
			token_hash BYTEA NOT NULL UNIQUE,
			fcm_token TEXT NOT NULL,
			latitude NUMERIC(10, 7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
			longitude NUMERIC(11, 7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
			status VARCHAR(16) NOT NULL DEFAULT 'pending'
				CHECK (status IN ('pending', 'processing', 'notified', 'invalid')),
			attempts INTEGER NOT NULL DEFAULT 0,
			processing_started_at TIMESTAMPTZ,
			next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			notified_at TIMESTAMPTZ,
			last_error TEXT,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_location_notify_pending ON location_notification_subscriptions(status, id)
			WHERE status IN ('pending', 'processing');
		ALTER TABLE location_notification_subscriptions ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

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
		ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS insurance_provider VARCHAR(120);
		ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS insurance_policy_number VARCHAR(80);
		ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS insurance_expiry_date DATE;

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

		CREATE TABLE IF NOT EXISTS driver_documents (
			doc_id SERIAL PRIMARY KEY,
			driver_id INT REFERENCES drivers(id) ON DELETE CASCADE,
			doc_type VARCHAR(50),
			extracted_data JSONB,
			verification_status VARCHAR(20) DEFAULT 'PENDING',
			uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS driver_wallets (
			wallet_id SERIAL PRIMARY KEY,
			driver_id INT UNIQUE REFERENCES drivers(id) ON DELETE CASCADE,
			balance DECIMAL(10,2) DEFAULT 0.00,
			total_earnings DECIMAL(10,2) DEFAULT 0.00,
			last_settled_at TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS driver_bank_accounts (
			driver_id INTEGER PRIMARY KEY REFERENCES drivers(id) ON DELETE CASCADE,
			account_holder_name VARCHAR(150) NOT NULL,
			bank_name VARCHAR(150),
			branch_name VARCHAR(150),
			account_number_ciphertext TEXT NOT NULL,
			account_number_iv VARCHAR(24) NOT NULL,
			account_number_auth_tag VARCHAR(32) NOT NULL,
			account_last4 VARCHAR(4) NOT NULL,
			ifsc_code VARCHAR(11) NOT NULL,
			account_type VARCHAR(20),
			verification_status VARCHAR(20) NOT NULL DEFAULT 'pending'
				CHECK (verification_status IN ('pending', 'verified', 'rejected')),
			verified_at TIMESTAMPTZ,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			CHECK (account_type IS NULL OR account_type IN ('savings', 'current', 'salary', 'other'))
		);
		ALTER TABLE driver_bank_accounts ADD COLUMN IF NOT EXISTS branch_name VARCHAR(150);

		CREATE TABLE IF NOT EXISTS customer_wallets (
			id SERIAL PRIMARY KEY,
			customer_phone VARCHAR(20) NOT NULL UNIQUE,
			balance DECIMAL(10,2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS customer_wallet_transactions (
			id SERIAL PRIMARY KEY,
			customer_phone VARCHAR(20) NOT NULL,
			type VARCHAR(20) NOT NULL CHECK (type IN ('topup', 'payment', 'refund', 'cashback', 'credit', 'debit')),
			amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
			balance_after DECIMAL(10,2) NOT NULL CHECK (balance_after >= 0),
			description TEXT,
			razorpay_payment_id VARCHAR(100),
			status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'pending', 'failed', 'refunded')),
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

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
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);
		
		ALTER TABLE rides ADD COLUMN IF NOT EXISTS driver_earnings DECIMAL(8,2);
		ALTER TABLE rides ADD COLUMN IF NOT EXISTS transaction_id VARCHAR(100);
		ALTER TABLE rides ADD COLUMN IF NOT EXISTS upi_id VARCHAR(100);
		ALTER TABLE rides ADD COLUMN IF NOT EXISTS pickup_otp VARCHAR(10);
		ALTER TABLE rides ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20);
		ALTER TABLE rides ADD COLUMN IF NOT EXISTS is_picked_up INTEGER DEFAULT 0;
		ALTER TABLE rides ADD COLUMN IF NOT EXISTS is_dropped INTEGER DEFAULT 0;
		
		CREATE INDEX IF NOT EXISTS idx_rides_status ON rides(status);
		CREATE INDEX IF NOT EXISTS idx_rides_customer ON rides(customer_phone);

		CREATE TABLE IF NOT EXISTS sos_events (
			id SERIAL PRIMARY KEY,
			ride_id INTEGER REFERENCES rides(id),
			customer_phone VARCHAR(20),
			lat DECIMAL(10, 8),
			lng DECIMAL(11, 8),
			status VARCHAR(50) DEFAULT 'active',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);
		ALTER TABLE sos_events ADD COLUMN IF NOT EXISTS reason TEXT;
		ALTER TABLE sos_events ADD COLUMN IF NOT EXISTS resolution TEXT;
		ALTER TABLE sos_events ADD COLUMN IF NOT EXISTS notes TEXT;
		ALTER TABLE sos_events ADD COLUMN IF NOT EXISTS triggered_by VARCHAR(20) DEFAULT 'customer';
		ALTER TABLE sos_events ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT 'critical';
		ALTER TABLE sos_events ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMP;
		ALTER TABLE sos_events ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP;

		CREATE TABLE IF NOT EXISTS emergency_contacts (
			id SERIAL PRIMARY KEY,
			customer_phone VARCHAR(20) REFERENCES users(phone),
			contact_phone VARCHAR(20),
			contact_name VARCHAR(100),
			UNIQUE(customer_phone, contact_phone)
		);

		CREATE TABLE IF NOT EXISTS otp_storage (
			phone VARCHAR(20) PRIMARY KEY,
			otp VARCHAR(10) NOT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		-- Coin tables
		CREATE TABLE IF NOT EXISTS coin_levels (
			id SERIAL PRIMARY KEY,
			user_type VARCHAR(20) NOT NULL DEFAULT 'customer',
			name VARCHAR(120) NOT NULL,
			min_coins INT NOT NULL DEFAULT 0,
			max_coins INT,
			benefits JSONB NOT NULL DEFAULT '{}'::jsonb,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS coin_rewards (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			code VARCHAR(80) NOT NULL UNIQUE,
			name VARCHAR(160) NOT NULL,
			description TEXT,
			audience VARCHAR(16) NOT NULL CHECK (audience IN ('customer','driver','both')),
			coin_cost BIGINT NOT NULL CHECK (coin_cost > 0),
			eligibility JSONB NOT NULL DEFAULT '{}'::jsonb,
			inventory_cap BIGINT,
			inventory_issued BIGINT NOT NULL DEFAULT 0,
			validity JSONB NOT NULL DEFAULT '{}'::jsonb,
			status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive')),
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		INSERT INTO coin_rewards(code,name,description,audience,coin_cost,status)
		VALUES ('voucher_20off','₹20 Off Ride','Redeem 100 coins for a ride discount','both',100,'active')
		ON CONFLICT (code) DO NOTHING;

		-- Coin tables with dynamic foreign key type resolution
		DO $$ 
		DECLARE 
			acc_id_type text;
		BEGIN 
			SELECT data_type INTO acc_id_type 
			FROM information_schema.columns 
			WHERE table_name = 'coin_accounts' AND column_name = 'id';

			IF acc_id_type = 'uuid' THEN
				IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'coin_transactions') THEN
					CREATE TABLE coin_transactions (
						id SERIAL PRIMARY KEY,
						account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,
						transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('credit', 'debit')),
						amount INT NOT NULL CHECK (amount > 0),
						balance_after INT NOT NULL CHECK (balance_after >= 0),
						reason TEXT NOT NULL,
						event_type VARCHAR(80),
						reference_type VARCHAR(50),
						reference_id INT,
						event_id VARCHAR(160),
						metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
						created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
					);
				END IF;

				IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'coin_redemptions') THEN
					CREATE TABLE coin_redemptions (
						id SERIAL PRIMARY KEY,
						account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,
						coins_used INT NOT NULL CHECK (coins_used > 0),
						benefit_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
						reference_type VARCHAR(50),
						reference_id INT,
						status VARCHAR(30) NOT NULL DEFAULT 'completed',
						created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
					);
				END IF;
			ELSE
				IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'coin_accounts') THEN
					CREATE TABLE coin_accounts (
						id SERIAL PRIMARY KEY,
						user_type VARCHAR(20) NOT NULL,
						user_id INT NOT NULL,
						balance INT NOT NULL DEFAULT 0 CHECK (balance >= 0),
						lifetime_earned INT NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
						lifetime_redeemed INT NOT NULL DEFAULT 0 CHECK (lifetime_redeemed >= 0),
						lifetime_expired INT NOT NULL DEFAULT 0 CHECK (lifetime_expired >= 0),
						status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','blocked','closed')),
						level_id INT,
						created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
						updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
						UNIQUE (user_type, user_id)
					);
				END IF;

				IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'coin_transactions') THEN
					CREATE TABLE coin_transactions (
						id SERIAL PRIMARY KEY,
						account_id INT NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,
						transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('credit', 'debit')),
						amount INT NOT NULL CHECK (amount > 0),
						balance_after INT NOT NULL CHECK (balance_after >= 0),
						reason TEXT NOT NULL,
						event_type VARCHAR(80),
						reference_type VARCHAR(50),
						reference_id INT,
						event_id VARCHAR(160),
						metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
						created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
					);
				END IF;

				IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'coin_redemptions') THEN
					CREATE TABLE coin_redemptions (
						id SERIAL PRIMARY KEY,
						account_id INT NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,
						coins_used INT NOT NULL CHECK (coins_used > 0),
						benefit_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
						reference_type VARCHAR(50),
						reference_id INT,
						status VARCHAR(30) NOT NULL DEFAULT 'completed',
						created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
					);
				END IF;
			END IF;
		END $$;

		ALTER TABLE coin_accounts ADD COLUMN IF NOT EXISTS lifetime_expired INT NOT NULL DEFAULT 0;
		ALTER TABLE coin_accounts ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active';
		ALTER TABLE coin_transactions ADD COLUMN IF NOT EXISTS event_type VARCHAR(80);
		ALTER TABLE coin_transactions ADD COLUMN IF NOT EXISTS reference_type VARCHAR(50);
		ALTER TABLE coin_transactions ADD COLUMN IF NOT EXISTS reference_id INT;
		ALTER TABLE coin_transactions ADD COLUMN IF NOT EXISTS event_id VARCHAR(160);
		ALTER TABLE coin_transactions ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
		ALTER TABLE coin_redemptions ADD COLUMN IF NOT EXISTS reward_id UUID;
		ALTER TABLE coin_redemptions ADD COLUMN IF NOT EXISTS voucher_code VARCHAR(80);
		ALTER TABLE coin_redemptions ADD COLUMN IF NOT EXISTS redemption_key VARCHAR(160);
		ALTER TABLE coin_redemptions ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
		CREATE UNIQUE INDEX IF NOT EXISTS uq_coin_redemptions_redemption_key ON coin_redemptions(redemption_key) WHERE redemption_key IS NOT NULL;

		CREATE TABLE IF NOT EXISTS coin_rules (
			id SERIAL PRIMARY KEY,
			user_type VARCHAR(20) NOT NULL,
			rule_code VARCHAR(80) NOT NULL UNIQUE,
			name VARCHAR(160) NOT NULL,
			event_type VARCHAR(80) NOT NULL,
			reward_type VARCHAR(50) NOT NULL DEFAULT 'event',
			coin_amount INT NOT NULL CHECK (coin_amount > 0),
			target_count INT,
			period_type VARCHAR(20),
			description TEXT,
			conditions JSONB NOT NULL DEFAULT '{}'::jsonb,
			is_active BOOLEAN NOT NULL DEFAULT TRUE,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS coin_events (
			id SERIAL PRIMARY KEY,
			event_id VARCHAR(160) NOT NULL UNIQUE,
			event_type VARCHAR(80) NOT NULL,
			user_type VARCHAR(20) NOT NULL,
			user_id INT NOT NULL,
			reference_type VARCHAR(50),
			reference_id INT,
			status VARCHAR(30) NOT NULL DEFAULT 'processed',
			metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
			processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS admin_scratch_cards (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			title VARCHAR(128) NOT NULL,
			description TEXT,
			coin_amount INT NOT NULL CHECK (coin_amount > 0),
			target_type VARCHAR(32) NOT NULL DEFAULT 'all_users'
				CHECK (target_type IN ('all_users', 'new_users', 'custom_segment')),
			target_user_type VARCHAR(16) NOT NULL DEFAULT 'both'
				CHECK (target_user_type IN ('customer', 'driver', 'both')),
			target_user_ids INT[] NOT NULL DEFAULT '{}',
			valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			valid_until TIMESTAMPTZ,
			is_active BOOLEAN NOT NULL DEFAULT TRUE,
			created_by TEXT,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			CHECK (valid_until IS NULL OR valid_until > valid_from),
			CHECK (target_type <> 'custom_segment' OR cardinality(target_user_ids) > 0)
		);

		CREATE TABLE IF NOT EXISTS user_scratch_cards (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			user_type VARCHAR(16) NOT NULL CHECK (user_type IN ('customer', 'driver')),
			user_id INT NOT NULL,
			scratch_card_id UUID NOT NULL REFERENCES admin_scratch_cards(id) ON DELETE CASCADE,
			is_scratched BOOLEAN NOT NULL DEFAULT FALSE,
			scratched_at TIMESTAMPTZ,
			coins_awarded INT NOT NULL CHECK (coins_awarded > 0),
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			CONSTRAINT unique_user_scratch_card UNIQUE (user_type, user_id, scratch_card_id)
		);

		CREATE INDEX IF NOT EXISTS idx_scratch_campaign_active_validity
			ON admin_scratch_cards(is_active, valid_from, valid_until);
		CREATE INDEX IF NOT EXISTS idx_user_scratch_unclaimed
			ON user_scratch_cards(user_type, user_id, is_scratched, created_at DESC);
		CREATE INDEX IF NOT EXISTS idx_user_scratch_campaign
			ON user_scratch_cards(scratch_card_id, is_scratched);
	`
	_, err = db.Exec(extendedSchemaQuery)
	if err != nil {
		log.Printf("Warning: Failed to execute extended schema upgrades: %v", err)
	} else {
		log.Println("Database extended schema upgraded successfully.")
	}

	chatSchemaQuery := `
		CREATE TABLE IF NOT EXISTS chat_conversations (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			user_id INTEGER NOT NULL,
			user_type VARCHAR(20) NOT NULL CHECK (user_type IN ('driver', 'customer')),
			status VARCHAR(30) NOT NULL DEFAULT 'ai_active'
				CHECK (status IN ('ai_active', 'pending_support', 'agent_active', 'dismissed', 'closed')),
			assigned_agent_id TEXT,
			escalation_reason TEXT,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE TABLE IF NOT EXISTS chat_messages (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			conversation_id UUID NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
			sender_type VARCHAR(20) NOT NULL CHECK (sender_type IN ('user', 'ai', 'agent', 'system')),
			sender_id TEXT,
			message TEXT NOT NULL,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_chat_conversations_user
			ON chat_conversations(user_id, user_type, created_at DESC);
		CREATE INDEX IF NOT EXISTS idx_chat_conversations_support_queue
			ON chat_conversations(status, updated_at DESC)
			WHERE status IN ('pending_support', 'agent_active');
		CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation
			ON chat_messages(conversation_id, created_at ASC);
	`
	if _, err = db.Exec(chatSchemaQuery); err != nil {
		log.Printf("Warning: Failed to ensure AI chat handoff schema: %v", err)
	} else {
		log.Println("AI chat handoff schema is ready.")
	}

	return db, nil
}
