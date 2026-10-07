package admin_test

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"backend/internal/admin"
	"backend/internal/middleware"

	"github.com/DATA-DOG/go-sqlmock"
)

const testServiceToken = "test-service-token-phase2"

func setupTestMux(db *sql.DB) *http.ServeMux {
	mux := http.NewServeMux()
	admin.RegisterInternalRoutes(mux, db, testServiceToken, "1.0.0-phase2")
	return mux
}

// 1. Invalid Driver ID Test
func TestSuspendDriver_InvalidID(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/abc/suspend", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected status 400 for invalid driver ID, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp admin.ErrorResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}
	if resp.Code != "INVALID_DRIVER_ID" {
		t.Errorf("expected error code INVALID_DRIVER_ID, got %s", resp.Code)
	}
}

// 2. Driver Not Found Test
func TestSuspendDriver_NotFound(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(phone, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(9999).
		WillReturnError(sql.ErrNoRows)

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/9999/suspend", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected status 404 for driver not found, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp admin.ErrorResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}
	if resp.Code != "DRIVER_NOT_FOUND" {
		t.Errorf("expected error code DRIVER_NOT_FOUND, got %s", resp.Code)
	}
}

// 3. Unauthorized Service Request Test (missing service name)
func TestDriverLifecycle_UnauthorizedServiceName(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/suspend", bytes.NewBufferString(`{}`))
	// Wrong service name
	req.Header.Set("X-Service-Name", "external-attacker")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected status 403 FORBIDDEN_SERVICE, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 4. Invalid Service Token Test
func TestDriverLifecycle_InvalidToken(t *testing.T) {
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/suspend", bytes.NewBufferString(`{}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer wrong-token")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected status 401 UNAUTHORIZED_SERVICE, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 5. Suspend Driver Already Suspended Test
func TestSuspendDriver_AlreadySuspended(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// is_active = false
	rows := sqlmock.NewRows([]string{"id", "full_name", "phone", "is_active", "is_online"}).
		AddRow(10, "Test Driver", "9876543210", false, false)

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(phone, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(10).
		WillReturnRows(rows)

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/suspend", bytes.NewBufferString(`{"reason":"Violation"}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected status 409 conflict, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp admin.ErrorResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}
	if resp.Code != "DRIVER_ALREADY_SUSPENDED" {
		t.Errorf("expected error code DRIVER_ALREADY_SUSPENDED, got %s", resp.Code)
	}
}

// 6. Suspend Driver Active on Ride Test
func TestSuspendDriver_ActiveRideInProgress(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// Driver is active
	rows := sqlmock.NewRows([]string{"id", "full_name", "phone", "is_active", "is_online"}).
		AddRow(10, "Active Driver", "9876543210", true, true)

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(phone, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(10).
		WillReturnRows(rows)

	// Has active ride
	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN \('accepted', 'in_progress'\)\)`).
		WithArgs(10).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/suspend", bytes.NewBufferString(`{"reason":"Violation"}`))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected status 409 conflict for active ride, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp admin.ErrorResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}
	if resp.Code != "DRIVER_ACTIVE_ON_RIDE" {
		t.Errorf("expected error code DRIVER_ACTIVE_ON_RIDE, got %s", resp.Code)
	}
}

// 7. Successful Suspend Test
func TestSuspendDriver_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// Driver is active and online
	rows := sqlmock.NewRows([]string{"id", "full_name", "phone", "is_active", "is_online"}).
		AddRow(10, "Ravi Verma", "9876543210", true, true)

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(phone, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(10).
		WillReturnRows(rows)

	// No active ride
	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN \('accepted', 'in_progress'\)\)`).
		WithArgs(10).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(false))

	// Update query
	mock.ExpectExec(`UPDATE drivers SET is_active = FALSE, is_online = FALSE WHERE id = \$1`).
		WithArgs(10).
		WillReturnResult(sqlmock.NewResult(0, 1))

	mux := setupTestMux(db)

	body := `{"reason":"Customer complaint confirmed","suspendedBy":"adm_test123"}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/suspend", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("X-Request-ID", "test-req-suspend-001")
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp struct {
		Success   bool                   `json:"success"`
		Data      map[string]interface{} `json:"data"`
		Message   string                 `json:"message"`
		RequestID string                 `json:"requestId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}

	if !resp.Success {
		t.Errorf("expected success: true, got %v", resp.Success)
	}
	if resp.Data["isActive"] != false {
		t.Errorf("expected isActive false, got %v", resp.Data["isActive"])
	}
	if resp.Data["isOnline"] != false {
		t.Errorf("expected isOnline false, got %v", resp.Data["isOnline"])
	}
	if resp.Data["status"] != "suspended" {
		t.Errorf("expected status suspended, got %v", resp.Data["status"])
	}
	if resp.RequestID != "test-req-suspend-001" {
		t.Errorf("expected requestId test-req-suspend-001, got %s", resp.RequestID)
	}
}

// 8. Successful Activate Test
func TestActivateDriver_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// Driver is currently suspended (isActive=false, isOnline=false)
	rows := sqlmock.NewRows([]string{"id", "full_name", "phone", "is_active", "is_online"}).
		AddRow(10, "Ravi Verma", "9876543210", false, false)

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(phone, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(10).
		WillReturnRows(rows)

	// Update query
	mock.ExpectExec(`UPDATE drivers SET is_active = TRUE WHERE id = \$1`).
		WithArgs(10).
		WillReturnResult(sqlmock.NewResult(0, 1))

	mux := setupTestMux(db)

	body := `{"reason":"Documents cleared","activatedBy":"adm_test123"}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/activate", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("X-Request-ID", "test-req-activate-001")
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp struct {
		Success   bool                   `json:"success"`
		Data      map[string]interface{} `json:"data"`
		Message   string                 `json:"message"`
		RequestID string                 `json:"requestId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}

	if !resp.Success {
		t.Errorf("expected success: true, got %v", resp.Success)
	}
	if resp.Data["isActive"] != true {
		t.Errorf("expected isActive true, got %v", resp.Data["isActive"])
	}
	if resp.Data["status"] != "active" {
		t.Errorf("expected status active, got %v", resp.Data["status"])
	}
}

// 9. Successful Force-Offline Test
func TestForceOfflineDriver_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	// Driver is currently active and online
	rows := sqlmock.NewRows([]string{"id", "full_name", "phone", "is_active", "is_online"}).
		AddRow(10, "Ravi Verma", "9876543210", true, true)

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(phone, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(10).
		WillReturnRows(rows)

	// Update query
	mock.ExpectExec(`UPDATE drivers SET is_online = FALSE WHERE id = \$1`).
		WithArgs(10).
		WillReturnResult(sqlmock.NewResult(0, 1))

	mux := setupTestMux(db)

	body := `{"reason":"Admin break request","forcedBy":"adm_test123"}`
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/admin/drivers/10/force-offline", bytes.NewBufferString(body))
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)
	req.Header.Set("X-Request-ID", "test-req-force-offline-001")
	req.Header.Set("Content-Type", "application/json")

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var resp struct {
		Success   bool                   `json:"success"`
		Data      map[string]interface{} `json:"data"`
		Message   string                 `json:"message"`
		RequestID string                 `json:"requestId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}

	if !resp.Success {
		t.Errorf("expected success: true, got %v", resp.Success)
	}
	if resp.Data["isOnline"] != false {
		t.Errorf("expected isOnline false, got %v", resp.Data["isOnline"])
	}
	if resp.Data["status"] != "offline" {
		t.Errorf("expected status offline, got %v", resp.Data["status"])
	}
}

// 11. Delete Driver - Success
func TestDeleteDriver_Success(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(12).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "is_active", "is_online"}).
			AddRow(12, "Driver To Delete", false, false))

	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN .*\)`).
		WithArgs(12).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(false))

	mock.ExpectExec(`UPDATE drivers SET is_active = FALSE, is_online = FALSE, full_name = COALESCE\(full_name, ''\) \|\| ' \(deleted\)' WHERE id = \$1`).
		WithArgs(12).
		WillReturnResult(sqlmock.NewResult(1, 1))

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodDelete, "/internal/v1/admin/drivers/12", nil)
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 12. Delete Driver - Active Ride Conflict
func TestDeleteDriver_ActiveRideConflict(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, COALESCE\(full_name, ''\), COALESCE\(is_active, TRUE\), COALESCE\(is_online, FALSE\) FROM drivers WHERE id = \$1`).
		WithArgs(12).
		WillReturnRows(sqlmock.NewRows([]string{"id", "full_name", "is_active", "is_online"}).
			AddRow(12, "Active Driver", true, true))

	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM rides WHERE driver_id = \$1 AND status IN .*\)`).
		WithArgs(12).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

	mux := setupTestMux(db)

	req := httptest.NewRequest(http.MethodDelete, "/internal/v1/admin/drivers/12", nil)
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("Authorization", "Bearer "+testServiceToken)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for active ride conflict, got %d", rec.Code)
	}
}

// Ensure unused import reference
var _ = middleware.GetRequestID

