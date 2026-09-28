package coin

import (
	"backend/internal/config"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"os"
	"regexp"
	"sync"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/joho/godotenv"
	_ "github.com/lib/pq"
)

func TestValidateEventRequest(t *testing.T) {
	tests := []struct {
		name    string
		request EventRequest
		wantErr error
	}{
		{
			name: "valid customer event",
			request: EventRequest{
				EventID:   "profile-completed-user-1",
				EventType: "PROFILE_COMPLETED",
				UserType:  UserTypeCustomer,
				UserID:    1,
			},
			wantErr: nil,
		},
		{
			name: "valid driver event",
			request: EventRequest{
				EventID:   "driver-verified-1",
				EventType: "DRIVER_VERIFIED",
				UserType:  UserTypeDriver,
				UserID:    1,
			},
			wantErr: nil,
		},
		{
			name: "invalid user type",
			request: EventRequest{
				EventID:   "event-1",
				EventType: "PROFILE_COMPLETED",
				UserType:  "admin",
				UserID:    1,
			},
			wantErr: ErrInvalidUserType,
		},
		{
			name: "invalid user id",
			request: EventRequest{
				EventID:   "event-1",
				EventType: "PROFILE_COMPLETED",
				UserType:  UserTypeCustomer,
				UserID:    0,
			},
			wantErr: ErrInvalidUserID,
		},
		{
			name: "empty event id",
			request: EventRequest{
				EventID:   "",
				EventType: "PROFILE_COMPLETED",
				UserType:  UserTypeCustomer,
				UserID:    1,
			},
			wantErr: ErrInvalidEventID,
		},
		{
			name: "empty event type",
			request: EventRequest{
				EventID:   "event-1",
				EventType: "",
				UserType:  UserTypeCustomer,
				UserID:    1,
			},
			wantErr: ErrInvalidEventType,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateEventRequest(tt.request)

			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected error %v, got %v", tt.wantErr, err)
			}
		})
	}
}

func TestProcessEvent_InvalidRequestDoesNotTouchDatabase(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	repository := NewRepository(db)
	service := NewService(repository)

	_, err = service.ProcessEvent(EventRequest{
		EventID:   "",
		EventType: "PROFILE_COMPLETED",
		UserType:  UserTypeCustomer,
		UserID:    1,
	})

	if !errors.Is(err, ErrInvalidEventID) {
		t.Fatalf("expected ErrInvalidEventID, got %v", err)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unexpected database calls: %v", err)
	}
}

func TestProcessEvent_CustomerProfileCompletedAwards50Coins(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	repository := NewRepository(db)
	service := NewService(repository)

	eventID := "profile-completed-user-1"
	eventType := "PROFILE_COMPLETED"

	createdAt := time.Now()
	updatedAt := createdAt

	// 1. Idempotency check.
	mock.ExpectQuery(regexp.QuoteMeta(`
		SELECT EXISTS (
			SELECT 1
			FROM coin_events
			WHERE event_id = $1
			  AND status = 'processed'
		)
	`)).
		WithArgs(eventID).
		WillReturnRows(
			sqlmock.NewRows([]string{"exists"}).
				AddRow(false),
		)

	// 2. Find active rule.
	mock.ExpectQuery(regexp.QuoteMeta(`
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
	`)).
		WithArgs(UserTypeCustomer, eventType).
		WillReturnRows(
			sqlmock.NewRows([]string{
				"id",
				"user_type",
				"rule_code",
				"name",
				"event_type",
				"reward_type",
				"coin_amount",
				"target_count",
				"period_type",
				"description",
				"conditions",
				"is_active",
			}).AddRow(
				1,
				UserTypeCustomer,
				"PROFILE_COMPLETION",
				"Profile Completion",
				eventType,
				"event",
				50,
				nil,
				nil,
				nil,
				[]byte(`{}`),
				true,
			),
		)

	// 3. Begin atomic Coin transaction.
	mock.ExpectBegin()

	// 4. Create account if needed.
	mock.ExpectExec(regexp.QuoteMeta(`
		INSERT INTO coin_accounts (
			user_type,
			user_id,
			balance,
			lifetime_earned,
			lifetime_redeemed
		)
		VALUES ($1, $2, 0, 0, 0)
		ON CONFLICT (user_type, user_id) DO NOTHING
	`)).
		WithArgs(UserTypeCustomer, 1).
		WillReturnResult(sqlmock.NewResult(1, 1))

	// 5. Lock account.
	mock.ExpectQuery(regexp.QuoteMeta(`
		SELECT id, balance
		FROM coin_accounts
		WHERE user_type = $1 AND user_id = $2
		FOR UPDATE
	`)).
		WithArgs(UserTypeCustomer, 1).
		WillReturnRows(
			sqlmock.NewRows([]string{"id", "balance"}).
				AddRow(10, 0),
		)

	// 6. Idempotency check inside transaction.
	mock.ExpectQuery(regexp.QuoteMeta(`
		SELECT EXISTS (
			SELECT 1
			FROM coin_events
			WHERE event_id = $1
		)
	`)).
		WithArgs(eventID).
		WillReturnRows(
			sqlmock.NewRows([]string{"exists"}).
				AddRow(false),
		)

	// 7. Update account balance.
	mock.ExpectExec(regexp.QuoteMeta(`
		UPDATE coin_accounts
		SET
			balance = $1,
			lifetime_earned = lifetime_earned + $2,
			updated_at = NOW()
		WHERE id = $3
	`)).
		WithArgs(50, 50, 10).
		WillReturnResult(sqlmock.NewResult(0, 1))

	// 8. Insert Coin ledger transaction.
	mock.ExpectQuery(regexp.QuoteMeta(`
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
	`)).
		WithArgs(
			10,
			50,
			50,
			"Profile Completion",
			eventType,
			nil,
			nil,
			eventID,
			[]byte(`{}`),
		).
		WillReturnRows(
			sqlmock.NewRows([]string{"id"}).
				AddRow(100),
		)

	// 9. Record processed event.
	mock.ExpectExec(regexp.QuoteMeta(`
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
	`)).
		WithArgs(
			eventID,
			eventType,
			UserTypeCustomer,
			1,
			nil,
			nil,
			[]byte(`{}`),
		).
		WillReturnResult(sqlmock.NewResult(1, 1))

	// 10. Determine level inside transaction.
	mock.ExpectQuery(regexp.QuoteMeta(`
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
	`)).
		WithArgs(UserTypeCustomer, 50).
		WillReturnRows(
			sqlmock.NewRows([]string{
				"id",
				"user_type",
				"name",
				"min_coins",
				"max_coins",
				"benefits",
			}).AddRow(
				1,
				UserTypeCustomer,
				"Starter",
				0,
				499,
				[]byte(`{}`),
			),
		)

	// 11. Update account level.
	mock.ExpectExec(regexp.QuoteMeta(`
		UPDATE coin_accounts
		SET level_id = $1,
		    updated_at = NOW()
		WHERE id = $2
	`)).
		WithArgs(1, 10).
		WillReturnResult(sqlmock.NewResult(0, 1))

	mock.ExpectCommit()

	// 12. Read final account.
	mock.ExpectQuery(regexp.QuoteMeta(`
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
	`)).
		WithArgs(UserTypeCustomer, 1).
		WillReturnRows(
			sqlmock.NewRows([]string{
				"id",
				"user_type",
				"user_id",
				"balance",
				"lifetime_earned",
				"lifetime_redeemed",
				"level_id",
				"created_at",
				"updated_at",
			}).AddRow(
				10,
				UserTypeCustomer,
				1,
				50,
				50,
				0,
				1,
				createdAt,
				updatedAt,
			),
		)

	// 13. Read final level.
	mock.ExpectQuery(regexp.QuoteMeta(`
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
	`)).
		WithArgs(UserTypeCustomer, 50).
		WillReturnRows(
			sqlmock.NewRows([]string{
				"id",
				"user_type",
				"name",
				"min_coins",
				"max_coins",
				"benefits",
			}).AddRow(
				1,
				UserTypeCustomer,
				"Starter",
				0,
				499,
				[]byte(`{}`),
			),
		)

	result, err := service.ProcessEvent(EventRequest{
		EventID:   eventID,
		EventType: eventType,
		UserType:  UserTypeCustomer,
		UserID:    1,
		Metadata:  map[string]interface{}{},
	})

	if err != nil {
		t.Fatalf("ProcessEvent returned error: %v", err)
	}

	if result.CoinsAwarded != 50 {
		t.Fatalf("expected 50 Coins, got %d", result.CoinsAwarded)
	}

	if result.NewBalance != 50 {
		t.Fatalf("expected balance 50, got %d", result.NewBalance)
	}

	if result.RuleCode != "PROFILE_COMPLETION" {
		t.Fatalf("expected PROFILE_COMPLETION, got %s", result.RuleCode)
	}

	if result.Level == nil {
		t.Fatal("expected level to be returned")
	}

	if result.Level.Name != "Starter" {
		t.Fatalf("expected Starter level, got %s", result.Level.Name)
	}

	if result.Transaction == nil {
		t.Fatal("expected transaction to be returned")
	}

	if result.Transaction.Amount != 50 {
		t.Fatalf(
			"expected transaction amount 50, got %d",
			result.Transaction.Amount,
		)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("database expectations were not met: %v", err)
	}
}

func TestRedeemCoins_ConcurrentRequestsCannotOverspend(t *testing.T) {
	// This is a real PostgreSQL integration test.
	//
	// Enable it explicitly with:
	//
	// PowerShell:
	// $env:RUN_COIN_DB_TESTS="1"
	//
	// Then:
	// go test ./internal/coin -run TestRedeemCoins_ConcurrentRequestsCannotOverspend -v
	if os.Getenv("RUN_COIN_DB_TESTS") != "1" {
		t.Skip("set RUN_COIN_DB_TESTS=1 to run PostgreSQL concurrency tests")
	}

	// Load the project's local .env when available.
	// We never print or expose any credentials.
	_ = godotenv.Load("../../.env")

	cfg := config.LoadConfig()

	connStr := fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		cfg.DBHost,
		cfg.DBPort,
		cfg.DBUser,
		cfg.DBPassword,
		cfg.DBName,
		cfg.DBSSLMode,
	)

	db, err := sql.Open("postgres", connStr)
	if err != nil {
		t.Fatalf("failed to open PostgreSQL connection: %v", err)
	}
	defer db.Close()

	if err := db.Ping(); err != nil {
		t.Fatalf("failed to connect to PostgreSQL: %v", err)
