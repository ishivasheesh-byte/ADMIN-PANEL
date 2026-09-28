package ride

import (
	"database/sql"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
)

func newRideTestDB(t *testing.T) (*sql.DB, sqlmock.Sqlmock) {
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

func newRideHandler(t *testing.T, db *sql.DB) *Handler {
	t.Helper()

	repo := NewRepository(db)

	service := NewService(
		repo,
		func(phone string) string {
			return phone
		},
		nil,
	)

	return NewHandler(service)
}

// ============================================================
// ESTIMATE
// ============================================================

func TestEstimate(t *testing.T) {
	db, _ := newRideTestDB(t)

	handler := newRideHandler(t, db)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/rides/estimate",
		strings.NewReader(`{
			"pickup_lat": 12.9716,
			"pickup_lng": 77.5946,
			"drop_lat": 12.9352,
			"drop_lng": 77.6245,
			"vehicle": "Auto"
		}`),
	)

	rec := httptest.NewRecorder()

	handler.Estimate(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}

	if !strings.Contains(rec.Body.String(), `"status":"success"`) {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"distance_km"`) {
		t.Fatalf("distance_km missing: %s", rec.Body.String())
	}

	if !strings.Contains(rec.Body.String(), `"fare"`) {
		t.Fatalf("fare missing: %s", rec.Body.String())
	}
}

func TestEstimateMethodNotAllowed(t *testing.T) {
	db, _ := newRideTestDB(t)

	handler := newRideHandler(t, db)

	req := httptest.NewRequest(
		http.MethodGet,
		"/api/rides/estimate",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.Estimate(rec, req)

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405, got %d", rec.Code)
	}
}

// ============================================================
// RIDE REQUEST
// ============================================================


func TestRideRequestMethodNotAllowed(t *testing.T) {
	db, _ := newRideTestDB(t)

	handler := newRideHandler(t, db)

	req := httptest.NewRequest(
		http.MethodGet,
		"/api/rides/request",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.RideRequest(rec, req)

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405, got %d", rec.Code)
	}
}

// ============================================================
// RIDE MATCH
// ============================================================

func TestRideMatchInvalidInput(t *testing.T) {
	db, _ := newRideTestDB(t)

	handler := newRideHandler(t, db)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/rides/match",
		strings.NewReader(`{
			"ride_id": 0
		}`),
	)

	rec := httptest.NewRecorder()

	handler.RideMatch(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
}

// ============================================================
// RIDE STATUS
// ============================================================



func TestRideStatusNotFound(t *testing.T) {
	db, mock := newRideTestDB(t)

	handler := newRideHandler(t, db)

	mock.ExpectQuery(
		`SELECT\s+status,\s+driver_id`,
	).
		WithArgs("999").
		WillReturnError(sql.ErrNoRows)

	req := httptest.NewRequest(
		http.MethodGet,
		"/api/rides/status?ride_id=999",
		nil,
	)

	rec := httptest.NewRecorder()

	handler.RideStatus(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", rec.Code)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("DB expectations were not met: %v", err)
	}
}



// ============================================================
// ESTIMATE SERVICE LOGIC
// ============================================================

func TestEstimateVehicleRates(t *testing.T) {
	db, _ := newRideTestDB(t)

	service := NewService(
		NewRepository(db),
		func(phone string) string {
			return phone
		},
		nil,
	)

	request := EstimateRequest{
		PickupLat: 12.9716,
		PickupLng: 77.5946,
		DropLat:   12.9352,
		DropLng:   77.6245,
	}

	_, autoFare := service.Estimate(
		EstimateRequest{
			PickupLat: request.PickupLat,
			PickupLng: request.PickupLng,
			DropLat:   request.DropLat,
			DropLng:   request.DropLng,
			Vehicle:   "Auto",
		},
	)

	_, bikeFare := service.Estimate(
		EstimateRequest{
			PickupLat: request.PickupLat,
			PickupLng: request.PickupLng,
			DropLat:   request.DropLat,
			DropLng:   request.DropLng,
			Vehicle:   "Bike",
		},
	)

	_, defaultFare := service.Estimate(
		EstimateRequest{
			PickupLat: request.PickupLat,
			PickupLng: request.PickupLng,
			DropLat:   request.DropLat,
			DropLng:   request.DropLng,
			Vehicle:   "Car",
		},
	)

	if autoFare <= 0 {
		t.Fatalf("expected Auto fare > 0, got %f", autoFare)
	}

	if bikeFare <= 0 {
		t.Fatalf("expected Bike fare > 0, got %f", bikeFare)
	}

	if defaultFare <= 0 {
		t.Fatalf("expected default fare > 0, got %f", defaultFare)
	}

	if bikeFare >= autoFare {
		t.Fatalf("expected Bike fare < Auto fare, got Bike=%f Auto=%f", bikeFare, autoFare)
	}
}
