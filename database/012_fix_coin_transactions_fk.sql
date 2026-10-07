-- Migration 012: Fix coin_transactions and coin_redemptions Foreign Key Data-Type Mismatch (Error 42804)
-- Preserves existing tables and safely binds account_id to the exact type of coin_accounts.id (UUID or INT)

DO $$ 
DECLARE 
    acc_id_type text;
BEGIN 
    SELECT data_type INTO acc_id_type 
    FROM information_schema.columns 
    WHERE table_name = 'coin_accounts' AND column_name = 'id';

    IF acc_id_type = 'uuid' THEN
        -- Check if coin_transactions exists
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

        -- Check if coin_redemptions exists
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
