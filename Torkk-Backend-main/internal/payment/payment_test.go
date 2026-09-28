package payment

import (
	"database/sql"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
)

func newPaymentTestDB(t *testing.T) (*sql.DB, sqlmock.Sqlmock) {
	t.Helper()

	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create mock DB: %v", err)
	}

	t.Cleanup(func() {
		db.Close()
	})

	return db, mock
}

// ============================================================
// CREATE ORDER - VALIDATION
// ============================================================

func TestCreateOrderInvalidJSON(t *testing.T) {
	db, _ := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "test-secret")

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(`invalid-json`),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}

	if !strings.Contains(rec.Body.String(), "Invalid request") {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}
}

func TestCreateOrderMissingRideID(t *testing.T) {
	db, _ := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "test-secret")

	body := `{
		"amount": 500
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
}

func TestCreateOrderInvalidAmount(t *testing.T) {
	db, _ := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "test-secret")

	body := `{
		"ride_id": 100,
		"amount": 0
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
}

// ============================================================
// CREATE ORDER - METHOD
// ============================================================

func TestCreateOrderMethodNotAllowed(t *testing.T) {
	db, _ := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "test-secret")

	req := httptest.NewRequest(
		http.MethodGet,
		"/api/payments/create-order",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405, got %d", rec.Code)
	}
}

func TestCreateOrderOptions(t *testing.T) {
	db, _ := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "test-secret")

	req := httptest.NewRequest(
		http.MethodOptions,
		"/api/payments/create-order",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}

	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Fatalf("expected CORS header to be *")
	}

	if rec.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("expected JSON content type")
	}
}

// ============================================================
// CREATE ORDER - RIDE VALIDATION
// ============================================================

func TestCreateOrderRideNotFound(t *testing.T) {
	db, mock := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "test-secret")

	mock.ExpectQuery(
		`SELECT id FROM rides WHERE id = \$1`,
	).
		WithArgs(999).
		WillReturnError(sql.ErrNoRows)

	body := `{
		"ride_id": 999,
		"amount": 500
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", rec.Code)
	}

	if !strings.Contains(rec.Body.String(), "Ride not found") {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

func TestCreateOrderRideDatabaseError(t *testing.T) {
	db, mock := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "test-secret")

	mock.ExpectQuery(
		`SELECT id FROM rides WHERE id = \$1`,
	).
		WithArgs(100).
		WillReturnError(sql.ErrConnDone)

	body := `{
		"ride_id": 100,
		"amount": 500
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	// Current implementation treats any ride lookup error
	// as "Ride not found".
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", rec.Code)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

// ============================================================
// CREATE ORDER - PAYMENT CONFIGURATION
// ============================================================

func TestCreateOrderPaymentNotConfigured(t *testing.T) {
	db, mock := newPaymentTestDB(t)

	handler := NewHandler(db, "", "")

	mock.ExpectQuery(
		`SELECT id FROM rides WHERE id = \$1`,
	).
		WithArgs(100).
		WillReturnRows(
			sqlmock.NewRows([]string{"id"}).
				AddRow(100),
		)

	body := `{
		"ride_id": 100,
		"amount": 500
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", rec.Code)
	}

	if !strings.Contains(
		rec.Body.String(),
		"Payments are not configured",
	) {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

func TestCreateOrderMissingKeyID(t *testing.T) {
	db, mock := newPaymentTestDB(t)

	handler := NewHandler(db, "", "test-secret")

	mock.ExpectQuery(
		`SELECT id FROM rides WHERE id = \$1`,
	).
		WithArgs(100).
		WillReturnRows(
			sqlmock.NewRows([]string{"id"}).
				AddRow(100),
		)

	body := `{
		"ride_id": 100,
		"amount": 500
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", rec.Code)
	}

	if !strings.Contains(
		rec.Body.String(),
		"Payments are not configured",
	) {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

func TestCreateOrderMissingSecret(t *testing.T) {
	db, mock := newPaymentTestDB(t)

	handler := NewHandler(db, "test-key", "")

	mock.ExpectQuery(
		`SELECT id FROM rides WHERE id = \$1`,
	).
		WithArgs(100).
		WillReturnRows(
			sqlmock.NewRows([]string{"id"}).
				AddRow(100),
		)

	body := `{
		"ride_id": 100,
		"amount": 500
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/payments/create-order",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.CreateOrder(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", rec.Code)
	}

	if !strings.Contains(
		rec.Body.String(),
		"Payments are not configured",
	) {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}
