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

		CREATE TABLE IF NOT EXISTS vehicles (
			id SERIAL PRIMARY KEY,
			driver_id INTEGER REFERENCES drivers(id),
			vehicle_type VARCHAR(50) NOT NULL,
			plate_number VARCHAR(30) UNIQUE NOT NULL,
			model VARCHAR(100)
		);

		CREATE TABLE IF NOT EXISTS driver_locations (
			driver_id INTEGER PRIMARY KEY REFERENCES drivers(id),
			latitude DECIMAL(10, 8),
			longitude DECIMAL(11, 8),
			updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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
	`
	_, err = db.Exec(extendedSchemaQuery)
	if err != nil {
		log.Printf("Warning: Failed to execute extended schema upgrades: %v", err)
	} else {
		log.Println("Database extended schema upgraded successfully.")
	}

	return db, nil
}
