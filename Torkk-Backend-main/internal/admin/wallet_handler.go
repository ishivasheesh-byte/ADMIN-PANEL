package admin

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"backend/internal/database"
)

// WalletCreditRequest defines input for topping up or crediting a wallet.
type WalletCreditRequest struct {
	Phone       string  `json:"phone"`
	CustomerID  int     `json:"customerId"`
	DriverID    int     `json:"driverId"`
	Amount      float64 `json:"amount"`
	Reason      string  `json:"reason"`
	Type        string  `json:"type"` // e.g. "topup", "credit", "bonus", "cashback"
	ReferenceID string  `json:"referenceId"`
	PaymentID   string  `json:"paymentId"`
}

// WalletDebitRequest defines input for deducting or withdrawing from a wallet.
type WalletDebitRequest struct {
	Phone       string  `json:"phone"`
	CustomerID  int     `json:"customerId"`
	DriverID    int     `json:"driverId"`
	Amount      float64 `json:"amount"`
	Reason      string  `json:"reason"`
	ReferenceID string  `json:"referenceId"`
}

// WalletRefundRequest defines input for refunding a customer or driver.
type WalletRefundRequest struct {
	TargetType  string  `json:"targetType"` // "customer" or "driver"
	TargetID    int     `json:"targetId"`
	Phone       string  `json:"phone"`
	Amount      float64 `json:"amount"`
	Reason      string  `json:"reason"`
	RideID      int     `json:"rideId"`
	ReferenceID string  `json:"referenceId"`
}

// CreditCustomerWalletHandler atomically credits a customer wallet and creates a ledger entry.
func CreditCustomerWalletHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req WalletCreditRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.Amount <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_AMOUNT", "Credit amount must be greater than zero")
			return
		}

		phone := req.Phone
		if phone == "" && req.CustomerID > 0 {
			_ = db.QueryRowContext(r.Context(), "SELECT phone FROM users WHERE id = $1", req.CustomerID).Scan(&phone)
		}
		if phone == "" {
			Error(w, r, http.StatusBadRequest, "MISSING_PHONE", "Customer phone or ID is required")
			return
		}

		var (
			walletID     int
			balanceAfter float64
			txID         int
		)

		err := database.WithTransaction(r.Context(), db, func(ctx context.Context, tx *sql.Tx) error {
			var currentBalance float64
			err := tx.QueryRowContext(ctx,
				"SELECT id, balance FROM customer_wallets WHERE customer_phone = $1 FOR UPDATE",
				phone,
			).Scan(&walletID, &currentBalance)

			if err == sql.ErrNoRows {
				err = tx.QueryRowContext(ctx,
					"INSERT INTO customer_wallets (customer_phone, balance, created_at, updated_at) VALUES ($1, 0.00, NOW(), NOW()) RETURNING id, balance",
					phone,
				).Scan(&walletID, &currentBalance)
				if err != nil {
					return fmt.Errorf("failed to create customer wallet: %w", err)
				}
			} else if err != nil {
				return fmt.Errorf("failed to lock customer wallet: %w", err)
			}

			balanceAfter = currentBalance + req.Amount
			_, err = tx.ExecContext(ctx,
				"UPDATE customer_wallets SET balance = $1, updated_at = NOW() WHERE id = $2",
				balanceAfter, walletID,
			)
			if err != nil {
				return fmt.Errorf("failed to update wallet balance: %w", err)
			}

			desc := req.Reason
			if desc == "" {
				desc = "Customer wallet credit"
			}
			paymentID := req.PaymentID
			if paymentID == "" {
				paymentID = req.ReferenceID
			}

			err = tx.QueryRowContext(ctx, `
				INSERT INTO customer_wallet_transactions (
					customer_phone, type, amount, balance_after, description, razorpay_payment_id, status, created_at
				) VALUES ($1, 'credit', $2, $3, $4, $5, 'completed', NOW())
				RETURNING id
			`, phone, req.Amount, balanceAfter, desc, paymentID).Scan(&txID)
			if err != nil {
				return fmt.Errorf("failed to insert ledger record: %w", err)
			}

			return nil
		})

		if err != nil {
			Error(w, r, http.StatusInternalServerError, "WALLET_TRANSACTION_FAILED", err.Error())
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"walletId":      walletID,
			"customerPhone": phone,
			"amount":        req.Amount,
			"balanceAfter":  balanceAfter,
			"transactionId": txID,
		}, "Customer wallet credited successfully")
	}
}

// DebitCustomerWalletHandler atomically debits a customer wallet with balance checks and ledger recording.
func DebitCustomerWalletHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req WalletDebitRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.Amount <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_AMOUNT", "Debit amount must be greater than zero")
			return
		}

		phone := req.Phone
		if phone == "" && req.CustomerID > 0 {
			_ = db.QueryRowContext(r.Context(), "SELECT phone FROM users WHERE id = $1", req.CustomerID).Scan(&phone)
		}
		if phone == "" {
			Error(w, r, http.StatusBadRequest, "MISSING_PHONE", "Customer phone or ID is required")
			return
		}

		var (
			walletID     int
			balanceAfter float64
			txID         int
			insufficient bool
		)

		err := database.WithTransaction(r.Context(), db, func(ctx context.Context, tx *sql.Tx) error {
			var currentBalance float64
			err := tx.QueryRowContext(ctx,
				"SELECT id, balance FROM customer_wallets WHERE customer_phone = $1 FOR UPDATE",
				phone,
			).Scan(&walletID, &currentBalance)
			if err == sql.ErrNoRows {
				return fmt.Errorf("wallet not found for customer")
			} else if err != nil {
				return fmt.Errorf("failed to lock customer wallet: %w", err)
			}

			if currentBalance < req.Amount {
				insufficient = true
				return fmt.Errorf("insufficient balance: current %.2f, required %.2f", currentBalance, req.Amount)
			}

			balanceAfter = currentBalance - req.Amount
			_, err = tx.ExecContext(ctx,
				"UPDATE customer_wallets SET balance = $1, updated_at = NOW() WHERE id = $2",
				balanceAfter, walletID,
			)
			if err != nil {
				return fmt.Errorf("failed to update wallet balance: %w", err)
			}

			desc := req.Reason
			if desc == "" {
				desc = "Customer wallet debit"
			}

			err = tx.QueryRowContext(ctx, `
				INSERT INTO customer_wallet_transactions (
					customer_phone, type, amount, balance_after, description, status, created_at
				) VALUES ($1, 'debit', $2, $3, $4, 'completed', NOW())
				RETURNING id
			`, phone, req.Amount, balanceAfter, desc).Scan(&txID)
			if err != nil {
				return fmt.Errorf("failed to insert ledger record: %w", err)
			}

			return nil
		})

		if insufficient {
			Error(w, r, http.StatusBadRequest, "INSUFFICIENT_WALLET_BALANCE", "Insufficient customer wallet balance")
			return
		} else if err != nil {
			Error(w, r, http.StatusInternalServerError, "WALLET_TRANSACTION_FAILED", err.Error())
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"walletId":      walletID,
			"customerPhone": phone,
			"amount":        req.Amount,
			"balanceAfter":  balanceAfter,
			"transactionId": txID,
		}, "Customer wallet debited successfully")
	}
}

// CreditDriverWalletHandler atomically credits a driver's wallet.
func CreditDriverWalletHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req WalletCreditRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.DriverID <= 0 || req.Amount <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_INPUT", "Driver ID and positive amount are required")
			return
		}

		var driverExists bool
		if err := db.QueryRowContext(r.Context(), "SELECT EXISTS(SELECT 1 FROM drivers WHERE id = $1)", req.DriverID).Scan(&driverExists); err != nil {
			Error(w, r, http.StatusInternalServerError, "DATABASE_ERROR", "Failed to validate driver")
			return
		}
		if !driverExists {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}

		var (
			walletID        int
			balanceAfter    float64
			alreadyCredited bool
		)

		err := database.WithTransaction(r.Context(), db, func(ctx context.Context, tx *sql.Tx) error {
			var currentBalance float64
			err := tx.QueryRowContext(ctx,
				"SELECT wallet_id, balance FROM driver_wallets WHERE driver_id = $1 FOR UPDATE",
				req.DriverID,
			).Scan(&walletID, &currentBalance)

			if err == sql.ErrNoRows {
				err = tx.QueryRowContext(ctx,
					"INSERT INTO driver_wallets (driver_id, balance, total_earnings) VALUES ($1, 0.00, 0.00) RETURNING wallet_id, balance",
					req.DriverID,
				).Scan(&walletID, &currentBalance)
				if err != nil {
					return fmt.Errorf("failed to create driver wallet: %w", err)
				}
			} else if err != nil {
				return fmt.Errorf("failed to lock driver wallet: %w", err)
			}

			// A payment may be delivered more than once through retries or webhooks.
			// Use its stable reference to avoid crediting the same captured payment twice.
			if req.ReferenceID != "" {
				var exists bool
				if err := tx.QueryRowContext(ctx,
					"SELECT EXISTS(SELECT 1 FROM driver_wallet_transactions WHERE driver_id = $1 AND reference = $2)",
					fmt.Sprintf("%d", req.DriverID), req.ReferenceID,
				).Scan(&exists); err != nil {
					return fmt.Errorf("failed to check duplicate driver wallet reference: %w", err)
				}
				if exists {
					balanceAfter = currentBalance
					alreadyCredited = true
					return nil
				}
			}

			balanceAfter = currentBalance + req.Amount
			_, err = tx.ExecContext(ctx,
				"UPDATE driver_wallets SET balance = $1 WHERE wallet_id = $2",
				balanceAfter, walletID,
			)
			if err != nil {
				return fmt.Errorf("failed to update driver wallet balance: %w", err)
			}

			txType := req.Type
			if txType == "" {
				txType = "topup"
			}
			desc := req.Reason
			if desc == "" {
				desc = "Driver wallet credit"
			}
			method := req.PaymentID
			if method == "" {
				method = "platform"
			}
			txID := fmt.Sprintf("DWT-%d-%d", req.DriverID, time.Now().UnixNano())
			_, err = tx.ExecContext(ctx, `
				INSERT INTO driver_wallet_transactions (
					id, wallet_id, driver_id, type, amount, balance_after, method, status, reference, description, created_at
				) VALUES ($1, $2, $3, $4, $5, $6, $7, 'completed', $8, $9, NOW())
			`, txID, fmt.Sprintf("%d", walletID), fmt.Sprintf("%d", req.DriverID), txType, req.Amount, balanceAfter, method, req.ReferenceID, desc)
			if err != nil {
				return fmt.Errorf("failed to record driver wallet transaction: %w", err)
			}

			return nil
		})

		if err != nil {
			Error(w, r, http.StatusInternalServerError, "WALLET_TRANSACTION_FAILED", err.Error())
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"walletId":        walletID,
			"driverId":        req.DriverID,
			"amount":          req.Amount,
			"balanceAfter":    balanceAfter,
			"alreadyCredited": alreadyCredited,
		}, "Driver wallet credited successfully")
	}
}

// DebitDriverWalletHandler atomically debits a driver's wallet with balance validation.
func DebitDriverWalletHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req WalletDebitRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.DriverID <= 0 || req.Amount <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_INPUT", "Driver ID and positive amount are required")
			return
		}

		var (
			walletID     int
			balanceAfter float64
			insufficient bool
		)

		err := database.WithTransaction(r.Context(), db, func(ctx context.Context, tx *sql.Tx) error {
			var currentBalance float64
			err := tx.QueryRowContext(ctx,
				"SELECT wallet_id, balance FROM driver_wallets WHERE driver_id = $1 FOR UPDATE",
				req.DriverID,
			).Scan(&walletID, &currentBalance)
			if err == sql.ErrNoRows {
				return fmt.Errorf("wallet not found for driver")
			} else if err != nil {
				return fmt.Errorf("failed to lock driver wallet: %w", err)
			}

			if currentBalance < req.Amount {
				insufficient = true
				return fmt.Errorf("insufficient balance")
			}

			balanceAfter = currentBalance - req.Amount
			_, err = tx.ExecContext(ctx,
				"UPDATE driver_wallets SET balance = $1 WHERE wallet_id = $2",
				balanceAfter, walletID,
			)
			if err != nil {
				return err
			}

			desc := req.Reason
			if desc == "" {
				desc = "Driver wallet debit"
			}
			txID := fmt.Sprintf("DWT-%d-%d", req.DriverID, time.Now().UnixNano())
			_, _ = tx.ExecContext(ctx, `
				INSERT INTO driver_wallet_transactions (
					id, wallet_id, driver_id, type, amount, balance_after, method, status, reference, description, created_at
				) VALUES ($1, $2, $3, 'withdrawal', $4, $5, 'wallet', 'completed', $6, $7, NOW())
			`, txID, fmt.Sprintf("%d", walletID), fmt.Sprintf("%d", req.DriverID), req.Amount, balanceAfter, req.ReferenceID, desc)

			return nil
		})

		if insufficient {
			Error(w, r, http.StatusBadRequest, "INSUFFICIENT_WALLET_BALANCE", "Insufficient driver wallet balance")
			return
		} else if err != nil {
			Error(w, r, http.StatusInternalServerError, "WALLET_TRANSACTION_FAILED", err.Error())
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"walletId":     walletID,
			"driverId":     req.DriverID,
			"amount":       req.Amount,
			"balanceAfter": balanceAfter,
		}, "Driver wallet debited successfully")
	}
}

// RefundWalletHandler handles refunds to either customer or driver wallets atomically.
func RefundWalletHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req WalletRefundRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.Amount <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_AMOUNT", "Refund amount must be positive")
			return
		}

		var balanceAfter float64

		if req.TargetType == "driver" {
			err := database.WithTransaction(r.Context(), db, func(ctx context.Context, tx *sql.Tx) error {
				var currentBalance float64
				var walletID int
				err := tx.QueryRowContext(ctx,
					"SELECT wallet_id, balance FROM driver_wallets WHERE driver_id = $1 FOR UPDATE",
					req.TargetID,
				).Scan(&walletID, &currentBalance)
				if err != nil {
					return fmt.Errorf("failed to find driver wallet: %w", err)
				}

				balanceAfter = currentBalance + req.Amount
				_, err = tx.ExecContext(ctx, "UPDATE driver_wallets SET balance = $1 WHERE wallet_id = $2", balanceAfter, walletID)
				if err != nil {
					return err
				}

				desc := req.Reason
				if desc == "" {
					desc = "Driver refund"
				}
				txID := fmt.Sprintf("DWT-%d-%d", req.TargetID, time.Now().UnixNano())
				_, _ = tx.ExecContext(ctx, `
					INSERT INTO driver_wallet_transactions (
						id, wallet_id, driver_id, type, amount, balance_after, method, status, reference, description, created_at
					) VALUES ($1, $2, $3, 'refund', $4, $5, 'wallet', 'completed', $6, $7, NOW())
				`, txID, fmt.Sprintf("%d", walletID), fmt.Sprintf("%d", req.TargetID), req.Amount, balanceAfter, req.ReferenceID, desc)

				return nil
			})
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "REFUND_FAILED", err.Error())
				return
			}
		} else {
			phone := req.Phone
			if phone == "" && req.TargetID > 0 {
				_ = db.QueryRowContext(r.Context(), "SELECT phone FROM users WHERE id = $1", req.TargetID).Scan(&phone)
			}
			if phone == "" {
				Error(w, r, http.StatusBadRequest, "MISSING_PHONE", "Customer phone or ID is required for refund")
				return
			}

			err := database.WithTransaction(r.Context(), db, func(ctx context.Context, tx *sql.Tx) error {
				var currentBalance float64
				var walletID int
				err := tx.QueryRowContext(ctx,
					"SELECT id, balance FROM customer_wallets WHERE customer_phone = $1 FOR UPDATE",
					phone,
				).Scan(&walletID, &currentBalance)
				if err != nil {
					return fmt.Errorf("failed to find customer wallet: %w", err)
				}

				balanceAfter = currentBalance + req.Amount
				_, err = tx.ExecContext(ctx, "UPDATE customer_wallets SET balance = $1, updated_at = NOW() WHERE id = $2", balanceAfter, walletID)
				if err != nil {
					return err
				}

				desc := req.Reason
				if desc == "" {
					desc = "Ride refund"
				}

				_, err = tx.ExecContext(ctx, `
					INSERT INTO customer_wallet_transactions (customer_phone, type, amount, balance_after, description, status, created_at)
					VALUES ($1, 'refund', $2, $3, $4, 'completed', NOW())
				`, phone, req.Amount, balanceAfter, desc)
				return err
			})
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "REFUND_FAILED", err.Error())
				return
			}
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"targetType":   req.TargetType,
			"amount":       req.Amount,
			"balanceAfter": balanceAfter,
			"rideId":       req.RideID,
		}, "Refund processed successfully")
	}
}
