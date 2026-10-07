package admin_test

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"backend/internal/admin"

	"github.com/DATA-DOG/go-sqlmock"
)

// 1. Cancel Ride - Success
func TestCancelRide_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(10).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(10, "9876543210", 6, "in_progress"))

	mock.ExpectExec(`UPDATE rides SET status = 'cancelled', updated_at = NOW\(\) WHERE id = \$1`).
		WithArgs(10).
		WillReturnResult(sqlmock.NewResult(1, 1))

	mux := setupTestMux(db)

	body := `{"reason": "Customer requested cancellation", "cancelledBy": "customer"}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/10/cancel", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("X-Request-ID", "req-cancel-001")
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp admin.SuccessResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal: %v", err)
	}
	if !resp.Success || resp.RequestID != "req-cancel-001" {
		t.Errorf("unexpected response: %+v", resp)
	}
}

// 2. Cancel Ride - Invalid cancelledBy
func TestCancelRide_InvalidCancelledBy(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	body := `{"reason": "Testing", "cancelledBy": "alien"}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/10/cancel", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid cancelledBy, got %d", rec.Code)
	}
}

// 3. Cancel Ride - Conflict Already Completed
func TestCancelRide_ConflictCompleted(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(10).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(10, "9876543210", 6, "completed"))

	mux := setupTestMux(db)

	body := `{"reason": "Late cancel", "cancelledBy": "admin"}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/10/cancel", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for completed ride cancel, got %d", rec.Code)
	}
}

// 4. Assign Ride - Success
func TestAssignRide_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// 1. Query ride
	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(20).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(20, "9999999999", nil, "requested"))

	// 2. Query driver (male)
	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), LOWER\(TRIM\(COALESCE\(gender, ''\)\)\), COALESCE\(is_active, TRUE\) FROM drivers WHERE id = \$1`).
		WithArgs(5).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "gender", "is_active"}).
			AddRow(5, "Rajesh Kumar", "male", true))

	// 3. Busy check
	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN .* AND id != \$2\)`).
		WithArgs(5, 20).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(false))

	// 4. Update ride
	mock.ExpectExec(`UPDATE rides SET driver_id = \$1, status = 'accepted', updated_at = NOW\(\) WHERE id = \$2`).
		WithArgs(5, 20).
		WillReturnResult(sqlmock.NewResult(1, 1))

	mux := setupTestMux(db)

	body := `{"driverId": 5}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/20/assign", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 5. Assign Ride - Driver Inactive Conflict
func TestAssignRide_DriverInactive(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(20).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(20, "9999999999", nil, "requested"))

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), LOWER\(TRIM\(COALESCE\(gender, ''\)\)\), COALESCE\(is_active, TRUE\) FROM drivers WHERE id = \$1`).
		WithArgs(5).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "gender", "is_active"}).
			AddRow(5, "Inactive Driver", "male", false))

	mux := setupTestMux(db)

	body := `{"driverId": 5}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/20/assign", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for inactive driver, got %d", rec.Code)
	}
}

// 6. Assign Ride - Driver Busy Conflict
func TestAssignRide_DriverBusy(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(20).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(20, "9999999999", nil, "requested"))

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), LOWER\(TRIM\(COALESCE\(gender, ''\)\)\), COALESCE\(is_active, TRUE\) FROM drivers WHERE id = \$1`).
		WithArgs(5).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "gender", "is_active"}).
			AddRow(5, "Busy Driver", "male", true))

	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN .* AND id != \$2\)`).
		WithArgs(5, 20).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

	mux := setupTestMux(db)

	body := `{"driverId": 5}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/20/assign", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for busy driver, got %d", rec.Code)
	}
}

// 7. Assign Ride - Women Safety Restriction (Female Driver + Male Customer)
func TestAssignRide_WomenSafetyRestriction(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// Ride with customer phone
	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(20).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(20, "8888888888", nil, "requested"))

	// Driver is female
	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), LOWER\(TRIM\(COALESCE\(gender, ''\)\)\), COALESCE\(is_active, TRUE\) FROM drivers WHERE id = \$1`).
		WithArgs(7).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "gender", "is_active"}).
			AddRow(7, "Priya Sharma", "female", true))

	// Busy check passes
	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN .* AND id != \$2\)`).
		WithArgs(7, 20).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(false))

	// Customer is male
	mock.ExpectQuery(`SELECT LOWER\(TRIM\(COALESCE\(gender, ''\)\)\) FROM users WHERE phone = \$1`).
		WithArgs("8888888888").
		WillReturnRows(sqlmock.NewRows([]string{"gender"}).AddRow("male"))

	mux := setupTestMux(db)

	body := `{"driverId": 7}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/20/assign", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for women safety violation, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp admin.ErrorResponse
	_ = json.Unmarshal(rec.Body.Bytes(), &resp)
	if resp.Code != "WOMEN_SAFETY_RESTRICTION" {
		t.Errorf("expected WOMEN_SAFETY_RESTRICTION, got %s", resp.Code)
	}
}

// 8. Reassign Ride - Success
func TestReassignRide_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(25).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(25, "9999999999", 5, "accepted"))

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), LOWER\(TRIM\(COALESCE\(gender, ''\)\)\), COALESCE\(is_active, TRUE\) FROM drivers WHERE id = \$1`).
		WithArgs(8).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "gender", "is_active"}).
			AddRow(8, "Sunil Kumar", "male", true))

	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN .* AND id != \$2\)`).
		WithArgs(8, 25).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(false))

	mock.ExpectExec(`UPDATE rides SET driver_id = \$1, status = 'accepted', updated_at = NOW\(\) WHERE id = \$2`).
		WithArgs(8, 25).
		WillReturnResult(sqlmock.NewResult(1, 1))

	mux := setupTestMux(db)

	body := `{"driverId": 8}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/25/reassign", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 9. Reassign Ride - Women Safety Restriction
func TestReassignRide_WomenSafetyRestriction(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status FROM rides WHERE id = \$1`).
		WithArgs(25).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status"}).
			AddRow(25, "7777777777", 5, "accepted"))

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), LOWER\(TRIM\(COALESCE\(gender, ''\)\)\), COALESCE\(is_active, TRUE\) FROM drivers WHERE id = \$1`).
		WithArgs(9).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "gender", "is_active"}).
			AddRow(9, "Anita Devi", "female", true))

	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN .* AND id != \$2\)`).
		WithArgs(9, 25).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(false))

	mock.ExpectQuery(`SELECT LOWER\(TRIM\(COALESCE\(gender, ''\)\)\) FROM users WHERE phone = \$1`).
		WithArgs("7777777777").
		WillReturnRows(sqlmock.NewRows([]string{"gender"}).AddRow("male"))

	mux := setupTestMux(db)

	body := `{"driverId": 9}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/25/reassign", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for women safety restriction on reassign, got %d", rec.Code)
	}
}

// 10. Start Ride - Success
func TestStartRide_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, status, driver_id FROM rides WHERE id = \$1`).
		WithArgs(30).
		WillReturnRows(sqlmock.NewRows([]string{"id", "status", "driver_id"}).
			AddRow(30, "accepted", 6))

	mock.ExpectExec(`UPDATE rides SET status = 'in_progress', is_picked_up = 1, updated_at = NOW\(\) WHERE id = \$1`).
		WithArgs(30).
		WillReturnResult(sqlmock.NewResult(1, 1))

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/30/start", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 11. Start Ride - Invalid Transition from requested
func TestStartRide_InvalidTransition(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, status, driver_id FROM rides WHERE id = \$1`).
		WithArgs(30).
		WillReturnRows(sqlmock.NewRows([]string{"id", "status", "driver_id"}).
			AddRow(30, "requested", nil))

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/30/start", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for start from requested, got %d", rec.Code)
	}
}

// 12. Complete Ride - Atomic Success with 80% split
func TestCompleteRide_AtomicSuccess(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// Initial ride: estimated_fare = 250.00
	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status, COALESCE\(estimated_fare, 0\) FROM rides WHERE id = \$1`).
		WithArgs(40).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status", "estimated_fare"}).
			AddRow(40, "9999999999", 6, "in_progress", 250.00))

	// BeginTx
	mock.ExpectBegin()

	// Update ride: fare=250.00, driverEarnings=200.00
	mock.ExpectExec(`UPDATE rides SET status = 'completed', estimated_fare = \$1, driver_earnings = \$2, is_dropped = 1, updated_at = NOW\(\) WHERE id = \$3`).
		WithArgs(250.00, 200.00, 40).
		WillReturnResult(sqlmock.NewResult(1, 1))

	// Update driver wallet: balance += 200.00, total_earnings += 200.00
	mock.ExpectExec(`INSERT INTO driver_wallets \(driver_id, balance, total_earnings, last_settled_at\) VALUES \(\$1, \$2, \$2, NOW\(\)\) ON CONFLICT \(driver_id\) DO UPDATE SET balance = driver_wallets\.balance \+ EXCLUDED\.balance, total_earnings = driver_wallets\.total_earnings \+ EXCLUDED\.total_earnings, last_settled_at = NOW\(\)`).
		WithArgs(6, 200.00).
		WillReturnResult(sqlmock.NewResult(1, 1))

	// Commit
	mock.ExpectCommit()

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/40/complete", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp struct {
		Success bool `json:"success"`
		Data    struct {
			FareFinal      float64 `json:"fareFinal"`
			DriverEarnings float64 `json:"driverEarnings"`
			PlatformFee    float64 `json:"platformFee"`
		} `json:"data"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &resp)
	if resp.Data.FareFinal != 250.00 || resp.Data.DriverEarnings != 200.00 || resp.Data.PlatformFee != 50.00 {
		t.Errorf("unexpected calculation results: %+v", resp.Data)
	}
}

// 13. Complete Ride - Rollback on Wallet Failure
func TestCompleteRide_RollbackOnWalletFailure(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status, COALESCE\(estimated_fare, 0\) FROM rides WHERE id = \$1`).
		WithArgs(40).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status", "estimated_fare"}).
			AddRow(40, "9999999999", 6, "in_progress", 250.00))

	mock.ExpectBegin()

	mock.ExpectExec(`UPDATE rides SET status = 'completed', estimated_fare = \$1, driver_earnings = \$2, is_dropped = 1, updated_at = NOW\(\) WHERE id = \$3`).
		WithArgs(250.00, 200.00, 40).
		WillReturnResult(sqlmock.NewResult(1, 1))

	// Wallet update fails
	mock.ExpectExec(`INSERT INTO driver_wallets`).
		WithArgs(6, 200.00).
		WillReturnError(errors.New("disk failure"))

	mock.ExpectRollback()

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/40/complete", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 on transaction rollback, got %d", rec.Code)
	}
}

// 14. Complete Ride - Already Completed Conflict
func TestCompleteRide_AlreadyCompleted(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, customer_phone, driver_id, status, COALESCE\(estimated_fare, 0\) FROM rides WHERE id = \$1`).
		WithArgs(40).
		WillReturnRows(sqlmock.NewRows([]string{"id", "customer_phone", "driver_id", "status", "estimated_fare"}).
			AddRow(40, "9999999999", 6, "completed", 250.00))

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/rides/40/complete", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for already completed, got %d", rec.Code)
	}
}
