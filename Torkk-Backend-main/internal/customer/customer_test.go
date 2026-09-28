package customer

import (
	"database/sql"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
)

// ============================================================
// HELPERS
// ============================================================

func newMockDB(t *testing.T) (*sql.DB, sqlmock.Sqlmock) {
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

func newTestService(db *sql.DB) *Service {
	repo := NewRepository(db)

	normalizePhone := func(phone string) string {
		return strings.TrimSpace(phone)
	}

	return NewService(repo, normalizePhone)
}

func newTestHandler(db *sql.DB) *Handler {
	return NewHandler(newTestService(db))
}

// ============================================================
// HANDLER TESTS
// ============================================================

func TestSOS(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)

	rideID := 100

	mock.ExpectExec(`INSERT INTO sos_events`).
		WithArgs(&rideID, "9999999999", 28.6139, 77.2090).
		WillReturnResult(sqlmock.NewResult(1, 1))

	body := `{
		"ride_id": 100,
		"phone": "9999999999",
		"lat": 28.6139,
		"lng": 77.2090
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/customer/sos",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.SOS(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"status":"success"`) {
		t.Fatalf("expected success response, got: %s", rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), "SOS logged") {
		t.Fatalf("expected SOS message, got: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

func TestSOSDatabaseError(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)

	mock.ExpectExec(`INSERT INTO sos_events`).
		WithArgs(sqlmock.AnyArg(), "9999999999", 28.6139, 77.2090).
		WillReturnError(errors.New("database error"))

	body := `{
		"phone": "9999999999",
		"lat": 28.6139,
		"lng": 77.2090
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/customer/sos",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.SOS(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", rec.Code)
	}

	if !strings.Contains(rec.Body.String(), "Failed to log SOS") {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

func TestSOSInvalidJSON(t *testing.T) {
	db, _ := newMockDB(t)
	handler := newTestHandler(db)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/customer/sos",
		strings.NewReader(`invalid-json`),
	)

	rec := httptest.NewRecorder()

	handler.SOS(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
}

// ------------------------------------------------------------
// GetContacts
// ------------------------------------------------------------

func TestGetContacts(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)

	rows := sqlmock.NewRows(
		[]string{"contact_name", "contact_phone"},
	).
		AddRow("Mom", "9999999991").
		AddRow("Dad", "9999999992")

	mock.ExpectQuery(
		`SELECT contact_name, contact_phone FROM emergency_contacts WHERE customer_phone = \$1`,
	).
		WithArgs("9999999999").
		WillReturnRows(rows)

	req := httptest.NewRequest(
		http.MethodGet,
		"/api/customer/contacts?phone=9999999999",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.GetContacts(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}

	body := rec.Body.String()

	if !strings.Contains(body, `"status":"success"`) {
		t.Fatalf("expected success response: %s", body)
	}

	if !strings.Contains(body, "Mom") ||
		!strings.Contains(body, "9999999991") {
		t.Fatalf("expected Mom contact: %s", body)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

func TestGetContactsMissingPhone(t *testing.T) {
	db, _ := newMockDB(t)
	handler := newTestHandler(db)

	req := httptest.NewRequest(
		http.MethodGet,
		"/api/customer/contacts",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.GetContacts(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
}

// ------------------------------------------------------------
// SaveContacts
// ------------------------------------------------------------

// ------------------------------------------------------------
// RideHistory
// ------------------------------------------------------------

func TestRideHistory(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)

	createdAt := time.Date(
		2026, 9, 10,
		10, 30, 0, 0,
		time.UTC,
	)

	rows := sqlmock.NewRows(
		[]string{
			"id",
			"pickup_address",
			"drop_address",
			"estimated_fare",
			"status",
			"created_at",
		},
	).
		AddRow(
			100,
			"Delhi Airport",
			"Connaught Place",
			500.0,
			"completed",
			createdAt,
		)

	mock.ExpectQuery(
		`SELECT id, pickup_address, drop_address, estimated_fare, status, created_at FROM rides WHERE customer_phone = \$1 ORDER BY created_at DESC`,
	).
		WithArgs("9999999999").
		WillReturnRows(rows)

	req := httptest.NewRequest(
		http.MethodGet,
		"/api/customer/ride-history?phone=9999999999",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.RideHistory(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}

	body := rec.Body.String()

	if !strings.Contains(body, `"status":"success"`) {
		t.Fatalf("expected success: %s", body)
	}

	if !strings.Contains(body, "Delhi Airport") ||
		!strings.Contains(body, "Connaught Place") {
		t.Fatalf("expected ride addresses: %s", body)
	}

	if !strings.Contains(body, `"fare":500`) {
		t.Fatalf("expected fare 500: %s", body)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

// ------------------------------------------------------------
// UpdateLocation
// ------------------------------------------------------------

func TestUpdateLocation(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)

	mock.ExpectQuery(
		`SELECT current_latitude, current_longitude FROM users WHERE phone = \$1`,
	).
		WithArgs("9999999999").
		WillReturnRows(
			sqlmock.NewRows(
				[]string{"current_latitude", "current_longitude"},
			).AddRow(
				nil,
				nil,
			),
		)

	mock.ExpectExec(
		`UPDATE users SET current_latitude = \$1, current_longitude = \$2, current_location_address = \$3, current_location_updated_at = \$4 WHERE phone = \$5`,
	).
		WithArgs(
			28.6139,
			77.2090,
			"Delhi",
			sqlmock.AnyArg(),
			"9999999999",
		).
		WillReturnResult(sqlmock.NewResult(1, 1))

	body := `{
		"phone": "9999999999",
		"latitude": 28.6139,
		"longitude": 77.2090,
		"address": "Delhi"
	}`

	req := httptest.NewRequest(
		http.MethodPatch,
		"/api/customer/location",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.UpdateLocation(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf(
			"expected 200, got %d: %s",
			rec.Code,
			rec.Body.String(),
		)
	}

	if !strings.Contains(rec.Body.String(), `"updated":true`) {
		t.Fatalf(
			"expected updated=true: %s",
			rec.Body.String(),
		)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}
