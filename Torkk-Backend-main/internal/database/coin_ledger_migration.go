package database

import (
	"database/sql"
	"fmt"
	"strings"
)

// migrateUUIDCoinLedger converts the previous admin UUID schema to the Go
// user_type/user_id schema. Legacy tables and indexes are renamed and retained;
// balances are copied as snapshots and the old ledger is copied as history.
func migrateUUIDCoinLedger(db *sql.DB) error {
	var idType sql.NullString
	err := db.QueryRow(`SELECT data_type FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='coin_accounts' AND column_name='id'`).Scan(&idType)
	if err == sql.ErrNoRows {
		return nil
	}
	if err != nil {
		return fmt.Errorf("inspect coin account schema: %w", err)
	}
	if !idType.Valid || idType.String != "uuid" {
		return nil
	}

	tx, err := db.Begin()
	if err != nil {
		return fmt.Errorf("begin coin ledger migration: %w", err)
	}
	defer tx.Rollback()
	tables := []string{"coin_accounts", "coin_transactions", "coin_ledger", "coin_levels", "coin_rules", "coin_reward_events", "coin_redemptions", "coin_adjustments", "coin_fraud_flags", "coin_match_rewards"}
	for _, name := range tables {
		var exists bool
		if err = tx.QueryRow(`SELECT to_regclass($1) IS NOT NULL`, "public."+name).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			continue
		}
		archived := "legacy_uuid_" + name
		if err = tx.QueryRow(`SELECT to_regclass($1) IS NOT NULL`, "public."+archived).Scan(&exists); err != nil {
			return err
		}
		if exists {
			return fmt.Errorf("coin migration stopped: both %s and %s exist", name, archived)
		}
		if _, err = tx.Exec(fmt.Sprintf(`ALTER TABLE %q RENAME TO %q`, name, archived)); err != nil {
			return fmt.Errorf("archive %s: %w", name, err)
		}
	}
	// Renamed tables keep their index names. Rename those indexes too so new
	// canonical tables can safely receive their standard primary/unique indexes.
	rows, err := tx.Query(`SELECT indexname FROM pg_indexes WHERE schemaname=current_schema() AND tablename LIKE 'legacy_uuid_coin_%'`)
	if err != nil {
		return err
	}
	var indexNames []string
	for rows.Next() {
		var name string
		if err = rows.Scan(&name); err != nil {
			rows.Close()
			return err
		}
		indexNames = append(indexNames, name)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()
	for _, name := range indexNames {
		newName := "legacy_" + name
		if len(newName) > 63 {
			newName = newName[:63]
		}
		if _, err = tx.Exec(`ALTER INDEX ` + quoteIdent(name) + ` RENAME TO ` + quoteIdent(newName)); err != nil {
			return fmt.Errorf("archive coin index %s: %w", name, err)
		}
	}

	ddl := []string{
		`CREATE TABLE coin_levels (id SERIAL PRIMARY KEY,user_type VARCHAR(20) NOT NULL DEFAULT 'customer',name VARCHAR(120) NOT NULL,min_coins INT NOT NULL DEFAULT 0,max_coins INT,benefits JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
		`CREATE TABLE coin_accounts (id SERIAL PRIMARY KEY,user_type VARCHAR(20) NOT NULL CHECK(user_type IN ('customer','driver')),user_id INT NOT NULL,balance INT NOT NULL DEFAULT 0 CHECK(balance>=0),lifetime_earned INT NOT NULL DEFAULT 0 CHECK(lifetime_earned>=0),lifetime_redeemed INT NOT NULL DEFAULT 0 CHECK(lifetime_redeemed>=0),lifetime_expired INT NOT NULL DEFAULT 0 CHECK(lifetime_expired>=0),status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','blocked','closed')),level_id INT REFERENCES coin_levels(id),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE(user_type,user_id))`,
		`CREATE TABLE coin_transactions (id SERIAL PRIMARY KEY,account_id INT NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,transaction_type VARCHAR(20) NOT NULL CHECK(transaction_type IN ('credit','debit')),amount INT NOT NULL CHECK(amount>0),balance_after INT NOT NULL CHECK(balance_after>=0),reason TEXT NOT NULL,event_type VARCHAR(80),reference_type VARCHAR(50),reference_id INT,event_id VARCHAR(160),metadata JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
		`CREATE TABLE coin_rules (id SERIAL PRIMARY KEY,user_type VARCHAR(20) NOT NULL,rule_code VARCHAR(80) NOT NULL UNIQUE,name VARCHAR(160) NOT NULL,event_type VARCHAR(80) NOT NULL,reward_type VARCHAR(50) NOT NULL DEFAULT 'event',coin_amount INT NOT NULL CHECK(coin_amount>0),target_count INT,period_type VARCHAR(20),description TEXT,conditions JSONB NOT NULL DEFAULT '{}'::jsonb,is_active BOOLEAN NOT NULL DEFAULT TRUE,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
		`CREATE TABLE IF NOT EXISTS coin_events (id SERIAL PRIMARY KEY,event_id VARCHAR(160) NOT NULL UNIQUE,event_type VARCHAR(80) NOT NULL,user_type VARCHAR(20) NOT NULL,user_id INT NOT NULL,reference_type VARCHAR(50),reference_id INT,status VARCHAR(30) NOT NULL DEFAULT 'processed',metadata JSONB NOT NULL DEFAULT '{}'::jsonb,processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
		`CREATE TABLE coin_redemptions (id SERIAL PRIMARY KEY,account_id INT NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,coins_used INT NOT NULL CHECK(coins_used>0),benefit_amount DECIMAL(10,2) NOT NULL DEFAULT 0,reference_type VARCHAR(50),reference_id INT,reward_id UUID,voucher_code VARCHAR(80),redemption_key VARCHAR(160) UNIQUE,metadata JSONB NOT NULL DEFAULT '{}'::jsonb,status VARCHAR(30) NOT NULL DEFAULT 'completed',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
	}
	for _, statement := range ddl {
		if _, err = tx.Exec(statement); err != nil {
			return fmt.Errorf("create canonical coin schema: %w", err)
		}
	}
	var hasLevels bool
	if err = tx.QueryRow(`SELECT to_regclass('public.legacy_uuid_coin_levels') IS NOT NULL`).Scan(&hasLevels); err != nil {
		return err
	}
	if hasLevels {
		_, err = tx.Exec(`INSERT INTO coin_levels(user_type,name,min_coins,max_coins,benefits,created_at)
        SELECT audience.user_type,l.name,l.min_lifetime_earned,l.max_lifetime_earned,l.benefits,l.created_at
        FROM legacy_uuid_coin_levels l CROSS JOIN (VALUES('customer'),('driver')) AS audience(user_type)
        WHERE l.status='active' AND (l.audience=audience.user_type OR l.audience='both')`)
		if err != nil {
			return fmt.Errorf("copy active coin levels: %w", err)
		}
	}
	var hasRules bool
	if err = tx.QueryRow(`SELECT to_regclass('public.legacy_uuid_coin_rules') IS NOT NULL`).Scan(&hasRules); err != nil {
		return err
	}
	if hasRules {
		_, err = tx.Exec(`INSERT INTO coin_rules(user_type,rule_code,name,event_type,reward_type,coin_amount,description,conditions,is_active,created_at)
        SELECT audience.user_type,LEFT(r.code,68)||'_'||audience.user_type,r.name,LEFT(r.event_key,80),'event',r.fixed_coin_amount,r.description,
          jsonb_build_object('legacy_config',r.config,'daily_limit',r.daily_limit,'monthly_limit',r.monthly_limit,'valid_from',r.valid_from,'valid_until',r.valid_until,'priority',r.priority),r.is_enabled,r.created_at
        FROM legacy_uuid_coin_rules r CROSS JOIN (VALUES('customer'),('driver')) AS audience(user_type)
        WHERE r.audience=audience.user_type OR r.audience='both'`)
		if err != nil {
			return fmt.Errorf("copy coin earning rules: %w", err)
		}
	}

	if _, err = tx.Exec(`INSERT INTO coin_accounts(user_type,user_id,balance,lifetime_earned,lifetime_redeemed,lifetime_expired,status,level_id,created_at,updated_at)
      SELECT CASE WHEN customer_id IS NOT NULL THEN 'customer' ELSE 'driver' END,
             COALESCE(customer_id,driver_id),current_balance,lifetime_earned,lifetime_redeemed,lifetime_expired,status,
             (SELECT id FROM coin_levels cl WHERE cl.user_type=CASE WHEN customer_id IS NOT NULL THEN 'customer' ELSE 'driver' END AND cl.min_coins<=current_balance AND (cl.max_coins IS NULL OR cl.max_coins>=current_balance) ORDER BY cl.min_coins DESC LIMIT 1),created_at,updated_at
      FROM legacy_uuid_coin_accounts
      WHERE (customer_id IS NOT NULL) <> (driver_id IS NOT NULL)
			ON CONFLICT(user_type,user_id) DO UPDATE SET balance=EXCLUDED.balance,lifetime_earned=EXCLUDED.lifetime_earned,lifetime_redeemed=EXCLUDED.lifetime_redeemed,lifetime_expired=EXCLUDED.lifetime_expired,status=EXCLUDED.status,level_id=EXCLUDED.level_id,updated_at=EXCLUDED.updated_at`); err != nil {
		return fmt.Errorf("copy coin account balances: %w", err)
	}

	var hasLedger bool
	if err = tx.QueryRow(`SELECT to_regclass('public.legacy_uuid_coin_ledger') IS NOT NULL`).Scan(&hasLedger); err != nil {
		return err
	}
	if hasLedger {
		_, err = tx.Exec(`INSERT INTO coin_transactions(account_id,transaction_type,amount,balance_after,reason,event_type,reference_type,reference_id,event_id,metadata,created_at)
        SELECT ca.id,CASE WHEN l.signed_delta>0 THEN 'credit' ELSE 'debit' END,l.amount,l.balance_after,
		  COALESCE(NULLIF(l.metadata->>'reason',''),l.source||' '||l.reference_type||' '||l.reference_id),l.entry_type,l.reference_type,
		  CASE WHEN l.reference_id ~ '^[0-9]+$' THEN l.reference_id::integer ELSE NULL END,l.event_key,
		  COALESCE(l.metadata,'{}'::jsonb)||jsonb_build_object('legacy_source',l.source,'legacy_reference_id',l.reference_id,'legacy_actor_type',l.actor_type,'legacy_actor_id',l.actor_id,'legacy_entry_type',l.entry_type),l.created_at
        FROM legacy_uuid_coin_ledger l JOIN legacy_uuid_coin_accounts old ON old.id=l.account_id
        JOIN coin_accounts ca ON ca.user_type=CASE WHEN old.customer_id IS NOT NULL THEN 'customer' ELSE 'driver' END AND ca.user_id=COALESCE(old.customer_id,old.driver_id)
        ORDER BY l.created_at,l.id`)
		if err != nil {
			return fmt.Errorf("copy coin ledger history: %w", err)
		}
	}
	var hasTransactions bool
	if err = tx.QueryRow(`SELECT to_regclass('public.legacy_uuid_coin_transactions') IS NOT NULL`).Scan(&hasTransactions); err != nil {
		return err
	}
	if hasTransactions {
		_, err = tx.Exec(`INSERT INTO coin_transactions(account_id,transaction_type,amount,balance_after,reason,event_type,reference_type,reference_id,event_id,metadata,created_at)
        SELECT ca.id,t.transaction_type,t.amount,t.balance_after,t.reason,t.event_type,t.reference_type,t.reference_id,
          COALESCE(t.event_id,'legacy-tx:'||t.id::text),COALESCE(t.metadata,'{}'::jsonb),t.created_at
        FROM legacy_uuid_coin_transactions t JOIN legacy_uuid_coin_accounts old ON old.id=t.account_id
        JOIN coin_accounts ca ON ca.user_type=CASE WHEN old.customer_id IS NOT NULL THEN 'customer' ELSE 'driver' END AND ca.user_id=COALESCE(old.customer_id,old.driver_id)
        WHERE t.event_id IS NULL OR NOT EXISTS(SELECT 1 FROM coin_transactions current WHERE current.event_id=t.event_id)
        ORDER BY t.created_at,t.id`)
		if err != nil {
			return fmt.Errorf("copy legacy coin transactions: %w", err)
		}
	}

	if err = tx.Commit(); err != nil {
		return fmt.Errorf("commit coin ledger migration: %w", err)
	}
	return nil
}

func quoteIdent(value string) string { return `"` + strings.ReplaceAll(value, `"`, `""`) + `"` }
