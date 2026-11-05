package auth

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
// PRIORITY 4: PHONE NORMALIZATION TESTS
// ============================================================

func TestNormalizePhone(t *testing.T) {
	tests := []struct {
		name        string
		input       string
		expected    string
		expectError bool
	}{
		// +91XXXXXXXXXX
		{
			name:        "standard +91 format",
			input:       "+919876543210",
			expected:    "9876543210",
			expectError: false,
		},
		{
			name:        "+91 with 7 prefix",
			input:       "+917890123456",
			expected:    "7890123456",
			expectError: false,
		},
		{
			name:        "+91 with 6 prefix",
			input:       "+916123456789",
			expected:    "6123456789",
			expectError: false,
		},
		{
			name:        "+91 with 8 prefix",
			input:       "+918901234567",
			expected:    "8901234567",
			expectError: false,
		},

		// 91XXXXXXXXXX
		{
			name:        "standard 91 format without plus",
			input:       "919876543210",
			expected:    "9876543210",
			expectError: false,
		},
		{
			name:        "91 prefix with 7 series",
			input:       "917012345678",
			expected:    "7012345678",
			expectError: false,
		},

		// XXXXXXXXXX
		{
			name:        "plain 10-digit number",
			input:       "9876543210",
			expected:    "9876543210",
			expectError: false,
		},
		{
			name:        "plain 10-digit starting with 6",
			input:       "6234567890",
			expected:    "6234567890",
			expectError: false,
		},
		{
			name:        "plain 10-digit starting with 8",
			input:       "8123456789",
			expected:    "8123456789",
			expectError: false,
		},

		// Spaces and Formatting
		{
			name:        "+91 with spaces",
			input:       "+91 98765 43210",
			expected:    "9876543210",
			expectError: false,
		},
		{
			name:        "10-digit with leading and trailing spaces",
			input:       "   9876543210   ",
			expected:    "9876543210",
			expectError: false,
		},
		{
			name:        "dashes and spaces",
			input:       "+91-98765-43210",
			expected:    "9876543210",
			expectError: false,
		},
		{
			name:        "parentheses and spaces",
			input:       "(+91) 98765 43210",
			expected:    "9876543210",
			expectError: false,
		},

		// Edge Cases
		{
			name:        "leading zero 11-digit",
			input:       "09876543210",
			expected:    "9876543210",
			expectError: false,
		},

		// Invalid numbers
		{
			name:        "empty string",
			input:       "",
			expected:    "",
			expectError: true,
		},
		{
			name:        "whitespace only",
			input:       "   ",
			expected:    "",
			expectError: true,
		},
		{
			name:        "letters only",
			input:       "abcdefghij",
			expected:    "",
			expectError: true,
		},
		{
			name:        "too short (5 digits)",
			input:       "98765",
			expected:    "",
			expectError: true,
		},
		{
			name:        "too short (9 digits)",
			input:       "987654321",
			expected:    "",
			expectError: true,
		},
		{
			name:        "too long (14 digits)",
			input:       "+91919876543210",
			expected:    "",
			expectError: true,
		},
		{
			name:        "invalid Indian mobile prefix starting with 1",
			input:       "1234567890",
			expected:    "",
			expectError: true,
		},
		{
			name:        "invalid Indian mobile prefix starting with 5",
			input:       "5123456789",
			expected:    "",
			expectError: true,
		},
		{
			name:        "all zeros",
			input:       "0000000000",
			expected:    "",
			expectError: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			res, err := NormalizePhone(tc.input)
			if tc.expectError {
				if err == nil {
					t.Fatalf("expected error for input %q, got output %q", tc.input, res)
				}
			} else {
				if err != nil {
					t.Fatalf("unexpected error for input %q: %v", tc.input, err)
				}
				if res != tc.expected {
					t.Fatalf("expected %q, got %q", tc.expected, res)
				}
			}
		})
	}
}

// ============================================================
// AUTH HANDLER & SERVICE TESTS
// ============================================================

func newTestDB(t *testing.T) (*sql.DB, sqlmock.Sqlmock) {
	t.Helper()

	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to create sqlmock: %v", err)
	}

	t.Cleanup(func() {
		db.Close()
	})

	return db, mock
}

func newTestHandler(t *testing.T, db *sql.DB) *Handler {
	t.Helper()

	repo := NewRepository(db)
	service := NewService(repo, MessagingConfig{}, CleanPhone)
	return NewHandler(service)
}

func TestCheckPhone(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM users WHERE phone = \$1\)`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

	mock.ExpectQuery(`SELECT COALESCE\(gender, ''\) FROM users WHERE phone = \$1 LIMIT 1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"gender"}).AddRow("Male"))

	body := `{"phone": "+91 98123 45678"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/check-phone", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.CheckPhone(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"status":"ok"`) {
		t.Fatalf("expected ok status, got: %s", rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"exists":true`) {
		t.Fatalf("expected exists=true, got: %s", rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"gender":"Male"`) {
		t.Fatalf("expected gender=Male, got: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}

func TestCheckPhoneInvalidInput(t *testing.T) {
	db, _ := newTestDB(t)
	handler := newTestHandler(t, db)

	req := httptest.NewRequest(http.MethodPost, "/api/auth/check-phone", strings.NewReader(`{"phone":""}`))
	rec := httptest.NewRecorder()

	handler.CheckPhone(rec, req)

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422, got %d", rec.Code)
	}
}

func TestCheckPhoneMethodNotAllowed(t *testing.T) {
	db, _ := newTestDB(t)
	handler := newTestHandler(t, db)

	req := httptest.NewRequest(http.MethodGet, "/api/auth/check-phone", nil)
	rec := httptest.NewRecorder()

	handler.CheckPhone(rec, req)

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405, got %d", rec.Code)
	}
}

func TestRegister(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	mock.ExpectExec(`INSERT INTO users \(phone, full_name, gender, created_at\)`).
		WithArgs("9812345678", "Rahul Sharma", "Male", sqlmock.AnyArg()).
		WillReturnResult(sqlmock.NewResult(1, 1))
	mock.ExpectQuery(`SELECT id FROM users WHERE phone = \$1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(1))
	mock.ExpectQuery(`SELECT id FROM users WHERE phone = \$1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(1))

	body := `{"phone": "+919812345678", "name": "Rahul Sharma", "gender": "Male"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/register", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.Register(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"status":"success"`) || !strings.Contains(rec.Body.String(), `"user":{"coins":0,"id":1,"phone":"9812345678"}`) {
		t.Fatalf("expected documented success response with user details, got: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}

func TestRegisterDatabaseError(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	mock.ExpectExec(`INSERT INTO users`).
		WithArgs("9812345678", "Rahul Sharma", "Male", sqlmock.AnyArg()).
		WillReturnError(errors.New("connection failed"))

	body := `{"phone": "9812345678", "name": "Rahul Sharma", "gender": "Male"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/register", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.Register(rec, req)

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422, got %d", rec.Code)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}

func TestSendOTP(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	mock.ExpectExec(`INSERT INTO otp_storage \(phone, otp, created_at\)`).
		WithArgs("9812345678", sqlmock.AnyArg(), sqlmock.AnyArg()).
		WillReturnResult(sqlmock.NewResult(1, 1))

	body := `{"phone": "+91 98123 45678"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/send-otp", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.SendOTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"status":"ok"`) {
		t.Fatalf("expected ok status, got: %s", rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}

func TestVerifyOTPExistingUser(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	mock.ExpectQuery(`SELECT otp, created_at FROM otp_storage WHERE phone = \$1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"otp", "created_at"}).AddRow("123456", time.Now().Add(-1*time.Minute)))

	mock.ExpectQuery(`SELECT EXISTS\(SELECT 1 FROM users WHERE phone = \$1 AND full_name IS NOT NULL AND full_name != ''\)`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

	mock.ExpectQuery(`SELECT COALESCE\(full_name, ''\), COALESCE\(gender, ''\), COALESCE\(email, ''\) FROM users WHERE phone = \$1 LIMIT 1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"full_name", "gender", "email"}).AddRow("Priya Sharma", "Female", "priya@example.com"))
	mock.ExpectQuery(`SELECT id FROM users WHERE phone = \$1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(1))
	mock.ExpectQuery(`SELECT id FROM users WHERE phone = \$1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(1))

	body := `{"phone": "+919812345678", "code": "123456"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/verify-otp", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.VerifyOTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	res := rec.Body.String()
	if !strings.Contains(res, `"is_existing_user":true`) {
		t.Fatalf("expected is_existing_user:true, got: %s", res)
	}
	if !strings.Contains(res, `"name":"Priya Sharma"`) {
		t.Fatalf("expected name, got: %s", res)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}

func TestVerifyOTPInvalidCode(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	mock.ExpectQuery(`SELECT otp, created_at FROM otp_storage WHERE phone = \$1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"otp", "created_at"}).AddRow("123456", time.Now()))

	body := `{"phone": "9812345678", "code": "999999"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/verify-otp", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.VerifyOTP(rec, req)

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 for invalid OTP, got %d", rec.Code)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}

func TestVerifyOTPExpired(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	// OTP created 15 minutes ago (limit is 10 min)
	mock.ExpectQuery(`SELECT otp, created_at FROM otp_storage WHERE phone = \$1`).
		WithArgs("9812345678").
		WillReturnRows(sqlmock.NewRows([]string{"otp", "created_at"}).AddRow("123456", time.Now().Add(-15*time.Minute)))

	body := `{"phone": "9812345678", "code": "123456"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/verify-otp", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.VerifyOTP(rec, req)

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 for expired OTP, got %d", rec.Code)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}

func TestEnableBiometric(t *testing.T) {
	db, mock := newTestDB(t)
	handler := newTestHandler(t, db)

	mock.ExpectExec(`UPDATE users SET has_biometric = TRUE, biometric_type = \$2 WHERE phone = \$1`).
		WithArgs("9812345678", "fingerprint").
		WillReturnResult(sqlmock.NewResult(1, 1))

	body := `{"phone": "9812345678", "type": "fingerprint"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/biometric/enable", strings.NewReader(body))
	rec := httptest.NewRecorder()

	handler.EnableBiometric(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations not met: %v", err)
	}
}
