-- ============================================================
-- CUSTOMER WALLET
-- ============================================================

CREATE TABLE IF NOT EXISTS customer_wallets (
    id SERIAL PRIMARY KEY,
    customer_phone VARCHAR(20) NOT NULL UNIQUE,
    balance DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_customer_wallet_user
        FOREIGN KEY (customer_phone)
        REFERENCES users(phone)
        ON DELETE CASCADE
);


-- ============================================================
-- CUSTOMER WALLET TRANSACTIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS customer_wallet_transactions (
    id SERIAL PRIMARY KEY,

    customer_phone VARCHAR(20) NOT NULL,

    type VARCHAR(20) NOT NULL
        CHECK (type IN ('credit', 'debit')),

    amount DECIMAL(10,2) NOT NULL
        CHECK (amount > 0),

    balance_after DECIMAL(10,2) NOT NULL,

    description TEXT,

    razorpay_payment_id VARCHAR(100),

    status VARCHAR(20) NOT NULL DEFAULT 'completed'
        CHECK (status IN ('pending', 'completed', 'failed')),

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_wallet_transaction_user
        FOREIGN KEY (customer_phone)
        REFERENCES users(phone)
        ON DELETE CASCADE
);

ALTER TABLE customer_wallet_transactions
ADD COLUMN ride_id INTEGER;


-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_customer_wallet_transactions_phone
    ON customer_wallet_transactions(customer_phone);

CREATE INDEX IF NOT EXISTS idx_customer_wallet_transactions_created_at
    ON customer_wallet_transactions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_wallet_transactions_payment_id
    ON customer_wallet_transactions(razorpay_payment_id);