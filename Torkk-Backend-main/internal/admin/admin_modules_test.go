package admin_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"backend/internal/admin"

	"github.com/DATA-DOG/go-sqlmock"
)

func TestCustomerLifecycle(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	t.Run("Suspend Customer Success", func(t *testing.T) {
		mock.ExpectQuery(`SELECT phone, full_name, is_active FROM users WHERE id = \$1`).
			WithArgs(5).
			WillReturnRows(sqlmock.NewRows([]string{"phone", "full_name", "is_active"}).
				AddRow("+919876543210", "John Doe", true))

		mock.ExpectQuery(`SELECT COUNT\(\*\) FROM rides WHERE customer_phone = \$1 AND status IN`).
			WithArgs("+919876543210").
			WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(0))

		mock.ExpectExec(`UPDATE users SET is_active = FALSE WHERE id = \$1`).
			WithArgs(5).
			WillReturnResult(sqlmock.NewResult(1, 1))

		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/customers/5/suspend", bytes.NewBufferString(`{}`))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("Activate Customer Success", func(t *testing.T) {
		mock.ExpectQuery(`SELECT phone, full_name, is_active FROM users WHERE id = \$1`).
			WithArgs(5).
			WillReturnRows(sqlmock.NewRows([]string{"phone", "full_name", "is_active"}).
				AddRow("+919876543210", "John Doe", false))

		mock.ExpectExec(`UPDATE users SET is_active = TRUE WHERE id = \$1`).
			WithArgs(5).
			WillReturnResult(sqlmock.NewResult(1, 1))

		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/customers/5/activate", bytes.NewBufferString(`{}`))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("Block Customer Success", func(t *testing.T) {
		mock.ExpectExec(`UPDATE users SET is_active = FALSE WHERE id = \$1`).
			WithArgs(5).
			WillReturnResult(sqlmock.NewResult(1, 1))

		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/customers/5/block", bytes.NewBufferString(`{}`))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	})
}

func TestKycApproval(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	t.Run("Approve Document and Fully Verify Driver", func(t *testing.T) {
		mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM drivers WHERE id = \$1\)`).
			WithArgs(10).
			WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

		mock.ExpectExec(`UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW\(\) WHERE doc_id = \$1 AND driver_id = \$2`).
			WithArgs(101, 10).
			WillReturnResult(sqlmock.NewResult(1, 1))

		mock.ExpectQuery(`SELECT COUNT\(DISTINCT CASE`).
			WithArgs(10).
			WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(6))

		mock.ExpectExec(`UPDATE drivers SET is_verified = \$1, kyc_status = CASE WHEN \$1 THEN 'approved' ELSE 'pending' END WHERE id = \$2`).
			WithArgs(true, 10).
			WillReturnResult(sqlmock.NewResult(1, 1))

		body := `{"docId": 101}`
		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/kyc/approve", bytes.NewBufferString(body))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("Reject Document", func(t *testing.T) {
		mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM drivers WHERE id = \$1\)`).
			WithArgs(10).
			WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

		mock.ExpectExec(`UPDATE driver_documents SET verification_status = \$1, uploaded_at = NOW\(\) WHERE doc_id = \$2 AND driver_id = \$3`).
			WithArgs("REJECTED", 101, 10).
			WillReturnResult(sqlmock.NewResult(1, 1))

		mock.ExpectExec(`UPDATE drivers SET is_verified = FALSE, kyc_status = CASE WHEN UPPER\(\$1\) = 'REJECTED' THEN 'rejected' ELSE 'pending' END WHERE id = \$2`).
			WithArgs("REJECTED", 10).
			WillReturnResult(sqlmock.NewResult(1, 1))

		body := `{"docId": 101, "reason": "Blurred photo"}`
		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/kyc/reject", bytes.NewBufferString(body))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	})
}

func TestWalletOperations(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	t.Run("Credit Driver Wallet rejects unknown driver", func(t *testing.T) {
		mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM drivers WHERE id = \$1\)`).
			WithArgs(999999).
			WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(false))

		body := `{"driverId": 999999, "amount": 100, "reason": "Audit test"}`
		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/wallet/driver/credit", bytes.NewBufferString(body))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusNotFound {
			t.Fatalf("expected 404 for unknown driver, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("Credit Customer Wallet", func(t *testing.T) {
		mock.ExpectBegin()
		mock.ExpectQuery(`SELECT id, balance FROM customer_wallets WHERE customer_phone = \$1 FOR UPDATE`).
			WithArgs("+919999999999").
			WillReturnRows(sqlmock.NewRows([]string{"id", "balance"}).AddRow(1, 100.00))

		mock.ExpectExec(`UPDATE customer_wallets SET balance = \$1, updated_at = NOW\(\) WHERE id = \$2`).
			WithArgs(150.00, 1).
			WillReturnResult(sqlmock.NewResult(1, 1))

		mock.ExpectQuery(`INSERT INTO customer_wallet_transactions`).
			WithArgs("+919999999999", 50.00, 150.00, "Refund credit", "TXN-REF-1").
			WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(10))

		mock.ExpectCommit()

		body := `{"phone": "+919999999999", "amount": 50.00, "reason": "Refund credit", "referenceId": "TXN-REF-1"}`
		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/wallet/customer/credit", bytes.NewBufferString(body))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("Debit Driver Wallet Insufficient Balance", func(t *testing.T) {
		mock.ExpectBegin()
		mock.ExpectQuery(`SELECT wallet_id, balance FROM driver_wallets WHERE driver_id = \$1 FOR UPDATE`).
			WithArgs(20).
			WillReturnRows(sqlmock.NewRows([]string{"wallet_id", "balance"}).AddRow(2, 20.00))
		mock.ExpectRollback()

		body := `{"driverId": 20, "amount": 50.00}`
		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/wallet/driver/debit", bytes.NewBufferString(body))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for insufficient balance, got %d: %s", rec.Code, rec.Body.String())
		}
	})
}

func TestSosAndDashboard(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	t.Run("Update SOS Status", func(t *testing.T) {
		mock.ExpectQuery(`UPDATE sos_events SET status = \$1 WHERE id = \$2 RETURNING id, ride_id, status`).
			WithArgs("resolved", 4).
			WillReturnRows(sqlmock.NewRows([]string{"id", "ride_id", "status"}).AddRow(4, 100, "resolved"))

		body := `{"status": "resolved", "notes": "Officer arrived"}`
		req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/sos/4/status", bytes.NewBufferString(body))
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("Dashboard KPIs", func(t *testing.T) {
		mock.ExpectQuery(`SELECT count\(\*\)::int, count\(\*\) FILTER .* FROM users`).
			WillReturnRows(sqlmock.NewRows([]string{"c1", "c2", "c3"}).AddRow(100, 90, 10))

		mock.ExpectQuery(`SELECT count\(\*\)::int, count\(\*\) FILTER .* FROM drivers`).
			WillReturnRows(sqlmock.NewRows([]string{"d1", "d2", "d3", "d4"}).AddRow(50, 45, 20, 40))

		mock.ExpectQuery(`SELECT count\(\*\)::int, count\(\*\) FILTER .* FROM rides`).
			WillReturnRows(sqlmock.NewRows([]string{"r1", "r2", "r3", "r4", "r5", "r6", "rev1", "rev2"}).
				AddRow(500, 40, 450, 20, 5, 2, 125000.0, 10500.0))

		mock.ExpectQuery(`SELECT count\(\*\)::int, count\(\*\) FILTER .* FROM parcels`).
			WillReturnRows(sqlmock.NewRows([]string{"p1", "p2", "p3", "p4"}).AddRow(80, 70, 5, 5))

		mock.ExpectQuery(`SELECT count\(\*\)::int FROM sos_events WHERE status = 'active'`).
			WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(1))

		req := httptest.NewRequest(http.MethodGet, "/internal/v1/admin/dashboard", nil)
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testServiceToken)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}

		var resp admin.SuccessResponse
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("failed to parse dashboard response: %v", err)
		}
		data, ok := resp.Data.(map[string]interface{})
		if !ok || data["customers"] == nil || data["revenue"] == nil {
			t.Fatalf("expected dashboard data envelope, got %v", resp.Data)
		}
	})
}
