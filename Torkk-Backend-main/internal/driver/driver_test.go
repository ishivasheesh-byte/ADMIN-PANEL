package driver

import (
	"backend/internal/middleware"
	"backend/internal/usertoken"
	"database/sql"
	"encoding/json"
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
			"1990-01-01",
			"123456789012",
			"ABCDE1234F",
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
		"dob": "1990-01-01",
		"aadhaar_number": "123456789012",
		"pan_number": "ABCDE1234F",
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

func TestUpdateBankDetailsAcceptsPostAndPut(t *testing.T) {
	db, mock := newMockDB(t)
	handler := newTestHandler(db)
	secret := "bank-details-test-jwt-secret-32chars"
	t.Setenv("BANK_ACCOUNT_ENCRYPTION_KEY", strings.Repeat("00", 32))

	token, err := usertoken.Sign(secret, usertoken.Claims{UserID: 21, UserType: "driver", Phone: "9016920044"})
	if err != nil {
		t.Fatal(err)
	}
	body := `{"account_holder_name":"Komal Vaswani","account_number":"987654321012","ifsc_code":"SBIN0001234","bank_name":"State Bank of India","branch_name":"Nana Chiloda Branch"}`

	for _, method := range []string{http.MethodPost, http.MethodPut} {
		mock.ExpectBegin()
		mock.ExpectQuery(`SELECT id FROM drivers WHERE id = \$1 FOR UPDATE`).
			WithArgs(21).
			WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(21))
		mock.ExpectExec(`INSERT INTO driver_bank_accounts`).
			WithArgs(21, "Komal Vaswani", "State Bank of India", "Nana Chiloda Branch",
				sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), "1012", "SBIN0001234", nil).
			WillReturnResult(sqlmock.NewResult(0, 1))
		mock.ExpectCommit()

		req := httptest.NewRequest(method, "/api/driver/bank-details", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		middleware.UserJWT(secret, http.HandlerFunc(handler.UpdateBankDetails)).ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s returned %d: %s", method, rec.Code, rec.Body.String())
		}
		var response map[string]interface{}
		if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
			t.Fatalf("decode %s response: %v", method, err)
		}
		if response["status"] != "success" || response["branch_name"] != "Nana Chiloda Branch" || response["account_number_masked"] != "•••• 1012" {
			t.Fatalf("unexpected %s response: %s", method, rec.Body.String())
		}
		if strings.Contains(rec.Body.String(), "987654321012") {
			t.Fatalf("%s response leaked the full account number", method)
		}
	}

	customerToken, err := usertoken.Sign(secret, usertoken.Claims{UserID: 45, UserType: "customer", Phone: "9016920000"})
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/driver/bank-details", strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+customerToken)
	rec := httptest.NewRecorder()
	middleware.UserJWT(secret, http.HandlerFunc(handler.UpdateBankDetails)).ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("customer token should be rejected, got %d: %s", rec.Code, rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("database expectations were not met: %v", err)
	}
}
