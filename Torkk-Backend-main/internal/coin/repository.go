package coin

import (
	"database/sql"
	"encoding/json"
)

// Repository provides thread-safe, transaction-ready database operations for Coins.
type Repository struct {
	db *sql.DB
}

// NewRepository constructs a new Coin Repository.
func NewRepository(db *sql.DB) *Repository {
	return &Repository{db: db}
}

// EventAlreadyProcessed checks if an event has already been successfully recorded.
func (r *Repository) EventAlreadyProcessed(eventID string) (bool, error) {
	var exists bool
	query := `
		SELECT EXISTS (
			SELECT 1
			FROM coin_events
			WHERE event_id = $1
			  AND status = 'processed'
		)
	`
	err := r.db.QueryRow(query, eventID).Scan(&exists)
	return exists, err
}

// FindActiveRule looks up the active coin rule for the given user type and event type.
func (r *Repository) FindActiveRule(userType, eventType string) (*Rule, error) {
	var rule Rule
	var targetCount sql.NullInt64
	var periodType, description sql.NullString
	var conditionsBytes []byte

	query := `
		SELECT
			id,
			user_type,
			rule_code,
			name,
			event_type,
			reward_type,
			coin_amount,
			target_count,
			period_type,
			description,
			conditions,
			is_active
		FROM coin_rules
		WHERE user_type = $1
		  AND event_type = $2
		  AND is_active = TRUE
		ORDER BY id
		LIMIT 1
	`

	err := r.db.QueryRow(query, userType, eventType).Scan(
		&rule.ID,
		&rule.UserType,
		&rule.RuleCode,
		&rule.Name,
		&rule.EventType,
		&rule.RewardType,
		&rule.CoinAmount,
		&targetCount,
		&periodType,
		&description,
		&conditionsBytes,
		&rule.IsActive,
	)
	if err != nil {
		return nil, err
	}

	if targetCount.Valid {
		val := int(targetCount.Int64)
		rule.TargetCount = &val
	}
	if periodType.Valid {
		rule.PeriodType = &periodType.String
	}
	if description.Valid {
		rule.Description = &description.String
	}
	if len(conditionsBytes) > 0 {
		_ = json.Unmarshal(conditionsBytes, &rule.Conditions)
	}

	return &rule, nil
}

// EnsureAccount creates an account record with 0 balance if it does not yet exist.
func (r *Repository) EnsureAccount(tx *sql.Tx, userType string, userID int) error {
	query := `
		INSERT INTO coin_accounts (
			user_type,
			user_id,
			balance,
			lifetime_earned,
			lifetime_redeemed
		)
		VALUES ($1, $2, 0, 0, 0)
		ON CONFLICT (user_type, user_id) DO NOTHING
	`
	_, err := tx.Exec(query, userType, userID)
	return err
}

// GetAccountForUpdate locks the user's account row for atomic balance calculations.
func (r *Repository) GetAccountForUpdate(tx *sql.Tx, userType string, userID int) (*Account, error) {
	var account Account
	query := `
		SELECT id, balance
		FROM coin_accounts
		WHERE user_type = $1 AND user_id = $2
		FOR UPDATE
	`
	err := tx.QueryRow(query, userType, userID).Scan(&account.ID, &account.Balance)
	if err != nil {
		return nil, err
	}
	account.UserType = userType
	account.UserID = userID
	return &account, nil
}

// EventExistsTx checks idempotency inside the active transaction.
func (r *Repository) EventExistsTx(tx *sql.Tx, eventID string) (bool, error) {
	var exists bool
	query := `
		SELECT EXISTS (
			SELECT 1
			FROM coin_events
			WHERE event_id = $1
		)
	`
	err := tx.QueryRow(query, eventID).Scan(&exists)
	return exists, err
}

// UpdateAccountBalance updates balance and lifetime earned in the database.
func (r *Repository) UpdateAccountBalance(tx *sql.Tx, accountID int, newBalance int, deltaEarned int) error {
	query := `
		UPDATE coin_accounts
		SET
			balance = $1,
			lifetime_earned = lifetime_earned + $2,
			updated_at = NOW()
		WHERE id = $3
	`
	_, err := tx.Exec(query, newBalance, deltaEarned, accountID)
	return err
}

// InsertTransaction appends an immutable credit transaction to the Coin ledger.
func (r *Repository) InsertTransaction(tx *sql.Tx, t *Transaction) (int, error) {
	var id int
	metadataBytes, _ := json.Marshal(t.Metadata)
	if len(metadataBytes) == 0 {
		metadataBytes = []byte(`{}`)
	}

	query := `
		INSERT INTO coin_transactions (
			account_id,
			transaction_type,
			amount,
			balance_after,
			reason,
			event_type,
			reference_type,
			reference_id,
			event_id,
			metadata
		)
		VALUES (
			$1,
			'credit',
			$2,
			$3,
			$4,
			$5,
			$6,
			$7,
			$8,
			$9
		)
		RETURNING id
	`

	err := tx.QueryRow(
		query,
		t.AccountID,
		t.Amount,
		t.BalanceAfter,
		t.Reason,
		t.EventType,
		t.ReferenceType,
		t.ReferenceID,
		t.EventID,
		metadataBytes,
	).Scan(&id)

	return id, err
}

// RecordEvent records a successfully processed event.
func (r *Repository) RecordEvent(tx *sql.Tx, evt *Event) error {
	metadataBytes, _ := json.Marshal(evt.Metadata)
	if len(metadataBytes) == 0 {
		metadataBytes = []byte(`{}`)
	}

	query := `
		INSERT INTO coin_events (
			event_id,
			event_type,
			user_type,
			user_id,
			reference_type,
			reference_id,
			status,
			metadata,
			processed_at
		)
		VALUES (
			$1,
			$2,
			$3,
			$4,
			$5,
			$6,
			'processed',
			$7,
			NOW()
		)
	`
	_, err := tx.Exec(
		query,
		evt.EventID,
		evt.EventType,
		evt.UserType,
		evt.UserID,
		evt.ReferenceType,
		evt.ReferenceID,
		metadataBytes,
	)
	return err
}

// DetermineLevel calculates the tier based on lifetime earned.
func (r *Repository) DetermineLevel(tx *sql.Tx, userType string, lifetimeEarned int) (*Level, error) {
	var level Level
	var maxCoins sql.NullInt64
	var benefitsBytes []byte

	query := `
		SELECT
			id,
			user_type,
			name,
			min_coins,
			max_coins,
			benefits
		FROM coin_levels
		WHERE user_type = $1
		  AND min_coins <= $2
		  AND (max_coins IS NULL OR max_coins >= $2)
		ORDER BY min_coins DESC
		LIMIT 1
	`

	var row *sql.Row
	if tx != nil {
		row = tx.QueryRow(query, userType, lifetimeEarned)
	} else {
		row = r.db.QueryRow(query, userType, lifetimeEarned)
	}

	err := row.Scan(
		&level.ID,
		&level.UserType,
		&level.Name,
		&level.MinCoins,
		&maxCoins,
		&benefitsBytes,
	)
	if err != nil {
		return nil, err
	}

	if maxCoins.Valid {
		val := int(maxCoins.Int64)
		level.MaxCoins = &val
	}
	if len(benefitsBytes) > 0 {
		_ = json.Unmarshal(benefitsBytes, &level.Benefits)
	}

	return &level, nil
}

// UpdateAccountLevel sets the level ID of the account.
func (r *Repository) UpdateAccountLevel(tx *sql.Tx, accountID int, levelID int) error {
	query := `
		UPDATE coin_accounts
		SET level_id = $1,
		    updated_at = NOW()
		WHERE id = $2
	`
	_, err := tx.Exec(query, levelID, accountID)
	return err
}

// GetAccount loads the current state of a coin account.
func (r *Repository) GetAccount(userType string, userID int) (*Account, error) {
	var a Account
	var levelID sql.NullInt64

	query := `
		SELECT
			id,
			user_type,
			user_id,
			balance,
			lifetime_earned,
			lifetime_redeemed,
			level_id,
			created_at,
			updated_at
		FROM coin_accounts
		WHERE user_type = $1 AND user_id = $2
	`

	err := r.db.QueryRow(query, userType, userID).Scan(
		&a.ID,
		&a.UserType,
		&a.UserID,
		&a.Balance,
		&a.LifetimeEarned,
		&a.LifetimeRedeemed,
		&levelID,
		&a.CreatedAt,
		&a.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}

	if levelID.Valid {
		val := int(levelID.Int64)
		a.LevelID = &val
	}

	return &a, nil
}

// GetCustomerIDByPhone resolves a user's ID by phone.
func (r *Repository) GetCustomerIDByPhone(phone string) (int, error) {
	var id int
	err := r.db.QueryRow("SELECT id FROM users WHERE phone = $1", phone).Scan(&id)
	return id, err
}

// GetDriverIDByPhone resolves a driver's ID by phone.
func (r *Repository) GetDriverIDByPhone(phone string) (int, error) {
	var id int
	err := r.db.QueryRow("SELECT id FROM drivers WHERE phone = $1", phone).Scan(&id)
	return id, err
}

// GetRideCustomerAndDriver fetches participant IDs for a completed ride.
func (r *Repository) GetRideCustomerAndDriver(rideID int) (customerID int, driverID int, err error) {
	var dID sql.NullInt64
	var cID sql.NullInt64

	query := `
		SELECT u.id, r.driver_id
		FROM rides r
		LEFT JOIN users u ON r.customer_phone = u.phone
		WHERE r.id = $1
	`
	err = r.db.QueryRow(query, rideID).Scan(&cID, &dID)
	if err != nil {
		return 0, 0, err
	}
	if cID.Valid {
		customerID = int(cID.Int64)
	}
	if dID.Valid {
		driverID = int(dID.Int64)
	}
	return customerID, driverID, nil
}

// GetTransactions retrieves the recent ledger entries for an account.
func (r *Repository) GetTransactions(accountID int, limit int) ([]Transaction, error) {
	return r.GetTransactionsPage(accountID, limit, 0)
}

func (r *Repository) GetTransactionsPage(accountID int, limit int, offset int) ([]Transaction, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}

	query := `
		SELECT
			id,
			account_id,
			transaction_type,
			amount,
			balance_after,
			reason,
			created_at
		FROM coin_transactions
		WHERE account_id = $1
		ORDER BY created_at DESC
		LIMIT $2 OFFSET $3
	`

	rows, err := r.db.Query(query, accountID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var txs []Transaction
	for rows.Next() {
		var t Transaction
		if err := rows.Scan(
			&t.ID,
			&t.AccountID,
			&t.TransactionType,
			&t.Amount,
			&t.BalanceAfter,
			&t.Reason,
			&t.CreatedAt,
		); err != nil {
			continue
		}
		txs = append(txs, t)
	}

	if txs == nil {
		txs = []Transaction{}
	}
	return txs, nil
}

// DebitAccount atomically subtracts coins from account balance and records redeemed total.
func (r *Repository) DebitAccount(tx *sql.Tx, accountID int, coins int, newBalance int) error {
	query := `
		UPDATE coin_accounts
		SET balance = $1,
		    lifetime_redeemed = lifetime_redeemed + $2,
		    updated_at = NOW()
		WHERE id = $3
	`
	_, err := tx.Exec(query, newBalance, coins, accountID)
	return err
}

// InsertDebitTransaction writes a debit record to coin_transactions.
func (r *Repository) InsertDebitTransaction(tx *sql.Tx, t *Transaction) (int, error) {
	var id int
	metadataBytes, _ := json.Marshal(t.Metadata)
	if len(metadataBytes) == 0 {
		metadataBytes = []byte(`{}`)
	}
	query := `
		INSERT INTO coin_transactions (
			account_id,
			transaction_type,
			amount,
			balance_after,
			reason,
			reference_type,
			reference_id,
			event_type,
			event_id,
			metadata
		)
		VALUES (
			$1,
			'debit',
			$2,
			$3,
			$4,
			$5,
			$6,
			$7,
			$8,
			$9
		)
		RETURNING id
	`
	err := tx.QueryRow(
		query,
		t.AccountID,
		t.Amount,
		t.BalanceAfter,
		t.Reason,
		t.ReferenceType,
		t.ReferenceID,
		t.EventType,
		t.EventID,
		metadataBytes,
	).Scan(&id)
	return id, err
}

// InsertRedemption records a redemption entry in coin_redemptions.
func (r *Repository) InsertRedemption(tx *sql.Tx, red *Redemption) (int, error) {
	var id int
	query := `
		INSERT INTO coin_redemptions (
			account_id,
			coins_used,
			benefit_amount,
			reference_type,
			reference_id,
			status
		)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id
	`
	err := tx.QueryRow(
		query,
		red.AccountID,
		red.CoinsUsed,
		red.BenefitAmount,
		red.ReferenceType,
		red.ReferenceID,
		red.Status,
	).Scan(&id)
	return id, err
}
