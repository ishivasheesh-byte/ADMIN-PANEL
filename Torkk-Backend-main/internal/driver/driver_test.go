package driver

import (
	"database/sql"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
)

// ============================================================
// TEST HELPERS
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

func newTestHandler(db *sql.DB) *Handler {
	repo := NewRepository(db)
	service := NewService(repo)

	cleanPhone := func(phone string) string {
		return strings.TrimSpace(phone)
	}

	vehicleTypesMatch := func(driverVehicleType, rideVehicleType string) bool {
		return strings.EqualFold(
			strings.TrimSpace(driverVehicleType),
			strings.TrimSpace(rideVehicleType),
		)
	}

	return NewHandler(service, cleanPhone, vehicleTypesMatch)
}

// ============================================================
// HANDLER TESTS
// ============================================================

// TestRegister
func TestRegister(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)

	mock.ExpectExec(`INSERT INTO drivers`).
		WithArgs(
			"9999999999",
			"Test Driver",
			"Male",
			"test@example.com",
			"123456789012",
			"DL123456",
			"RC123456",
		).
		WillReturnResult(sqlmock.NewResult(1, 1))

	mock.ExpectQuery(`SELECT id FROM drivers WHERE phone = \$1`).
		WithArgs("9999999999").
		WillReturnRows(
			sqlmock.NewRows([]string{"id"}).AddRow(1),
		)

	mock.ExpectExec(`INSERT INTO driver_wallets`).
		WithArgs(1).
		WillReturnResult(sqlmock.NewResult(1, 1))

	body := `{
		"phone": "9999999999",
		"name": "Test Driver",
		"gender": "Male",
		"email": "test@example.com",
		"aadhaar_number": "123456789012",
		"dl_number": "DL123456",
		"rc_number": "RC123456"
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/driver/register",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.Register(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf(
			"expected status %d, got %d",
			http.StatusOK,
			rec.Code,
		)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

// TestCheckPhone

// TestAcceptRide
func TestAcceptRide(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)

	mock.ExpectQuery(
		`SELECT id, COALESCE\(vehicle_type, ''\) FROM drivers WHERE phone = \$1`,
	).
		WithArgs("9999999999").
		WillReturnRows(
			sqlmock.NewRows([]string{"id", "vehicle_type"}).
				AddRow(1, "sedan"),
		)

	mock.ExpectBegin()

	mock.ExpectQuery(
		`SELECT status, driver_id, COALESCE\(vehicle_type, ''\) FROM rides WHERE id = \$1 FOR UPDATE`,
	).
		WithArgs(100).
		WillReturnRows(
			sqlmock.NewRows(
				[]string{"status", "driver_id", "vehicle_type"},
			).AddRow(
				"requested",
				nil,
				"sedan",
			),
		)

	mock.ExpectExec(
		`UPDATE rides SET driver_id = \$1, status = 'accepted', updated_at = NOW\(\) WHERE id = \$2`,
	).
		WithArgs(1, 100).
		WillReturnResult(
			sqlmock.NewResult(1, 1),
		)

	mock.ExpectCommit()

	body := `{
		"ride_id": 100,
		"driver_phone": "9999999999"
	}`

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/driver/accept-ride",
		strings.NewReader(body),
	)

	rec := httptest.NewRecorder()

	handler.AcceptRide(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf(
			"expected status %d, got %d, body: %s",
			http.StatusOK,
			rec.Code,
			rec.Body.String(),
		)
	}

	if !strings.Contains(
		rec.Body.String(),
		"Ride accepted successfully",
	) {
		t.Fatalf(
			"expected success message, got: %s",
			rec.Body.String(),
		)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

// ============================================================
// SERVICE TESTS
// ============================================================

// TestRegisterDriver
// TestGetDriverIDNotFound
func TestGetDriverIDNotFound(t *testing.T) {
	db, mock := newMockDB(t)
	repo := NewRepository(db)

	mock.ExpectQuery(
		`SELECT id FROM drivers WHERE phone = \$1`,
	).
		WithArgs("9999999999").
		WillReturnError(sql.ErrNoRows)

	driverID, err := repo.GetDriverID("9999999999")

	if !errors.Is(err, sql.ErrNoRows) {
		t.Fatalf(
			"expected sql.ErrNoRows, got %v",
			err,
		)
	}

	if driverID != 0 {
		t.Fatalf(
			"expected driver ID 0, got %d",
			driverID,
		)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}

// TestStartRideNotFound

// TestCompleteRideRepository
func TestCompleteRideRepository(t *testing.T) {
	db, mock := newMockDB(t)
	repo := NewRepository(db)

	mock.ExpectBegin()

	mock.ExpectQuery(
		`SELECT estimated_fare, status FROM rides WHERE id = \$1 AND driver_id = \$2`,
	).
		WithArgs(100, 1).
		WillReturnRows(
			sqlmock.NewRows(
				[]string{"estimated_fare", "status"},
			).AddRow(
				1000.00,
				"in_progress",
			),
		)

	mock.ExpectExec(
		`UPDATE rides`,
	).
		WithArgs(
			800.00,
			"upi",
			100,
		).
		WillReturnResult(
			sqlmock.NewResult(1, 1),
		)

	mock.ExpectExec(
		`INSERT INTO driver_wallets`,
	).
		WithArgs(
			1,
			800.00,
		).
		WillReturnResult(
			sqlmock.NewResult(1, 1),
		)

	mock.ExpectCommit()

	fare, method, already, err :=
		repo.CompleteRide(
			100,
			1,
			"upi",
		)

	if err != nil {
		t.Fatalf(
			"expected no error, got %v",
			err,
		)
	}

	if fare != 1000.00 {
		t.Fatalf(
			"expected fare 1000, got %.2f",
			fare,
		)
	}

	if method != "upi" {
		t.Fatalf(
			"expected method upi, got %s",
			method,
		)
	}

	if already {
		t.Fatal("expected ride to be newly completed")
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}
