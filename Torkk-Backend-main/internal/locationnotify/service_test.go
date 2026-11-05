package locationnotify

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
)

type senderStub struct {
	results []DeliveryResult
	err     error
	calls   int
}

func (s *senderStub) Send(_ context.Context, _ []string, title, body string, _ map[string]string) ([]DeliveryResult, error) {
	s.calls++
	if title != NotificationTitle || body != NotificationMessage {
		return nil, errors.New("unexpected notification content")
	}
	return s.results, s.err
}

func TestNotifyAreaSendsPendingSubscriptionsAndMarksDelivered(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	sender := &senderStub{results: []DeliveryResult{{Success: true}}}
	service := New(db, sender, log.New(io.Discard, "", 0))

	mock.ExpectQuery(`SELECT latitude, longitude, radius_km\s+FROM service_areas WHERE id = \$1 AND is_active = TRUE`).
		WithArgs(int64(5)).WillReturnRows(sqlmock.NewRows([]string{"latitude", "longitude", "radius_km"}).AddRow(28.6139, 77.209, 12.0))
	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT id, fcm_token\s+FROM location_notification_subscriptions`).
		WithArgs(28.6139, 77.209, 12.0, maxNotificationBatch).
		WillReturnRows(sqlmock.NewRows([]string{"id", "fcm_token"}).AddRow(int64(7), "fcm-customer-token"))
	mock.ExpectExec(regexp.QuoteMeta("UPDATE location_notification_subscriptions\n\t\t\tSET status = 'processing'")).
		WithArgs(int64(7)).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	mock.ExpectExec(regexp.QuoteMeta("UPDATE location_notification_subscriptions\n\t\t\tSET status = $2, notified_at = CASE WHEN $2 = 'notified' THEN NOW() ELSE notified_at END,")).
		WithArgs(int64(7), "notified", "").WillReturnResult(sqlmock.NewResult(0, 1))

	summary, err := service.NotifyArea(context.Background(), 5)
	if err != nil {
		t.Fatalf("NotifyArea returned error: %v", err)
	}
	if summary.Matched != 1 || summary.Sent != 1 || summary.Retrying != 0 {
		t.Fatalf("unexpected summary: %+v", summary)
	}
	if sender.calls != 1 {
		t.Fatalf("expected one FCM call, got %d", sender.calls)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestNotifyAreaKeepsTransientFCMFailuresPending(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	sender := &senderStub{results: []DeliveryResult{{Error: "Unavailable"}}}
	service := New(db, sender, log.New(io.Discard, "", 0))

	mock.ExpectQuery(`SELECT latitude, longitude, radius_km\s+FROM service_areas WHERE id = \$1 AND is_active = TRUE`).
		WithArgs(int64(5)).WillReturnRows(sqlmock.NewRows([]string{"latitude", "longitude", "radius_km"}).AddRow(28.6139, 77.209, 12.0))
	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT id, fcm_token\s+FROM location_notification_subscriptions`).
		WithArgs(28.6139, 77.209, 12.0, maxNotificationBatch).
		WillReturnRows(sqlmock.NewRows([]string{"id", "fcm_token"}).AddRow(int64(7), "fcm-customer-token"))
	mock.ExpectExec(regexp.QuoteMeta("UPDATE location_notification_subscriptions\n\t\t\tSET status = 'processing'")).
		WithArgs(int64(7)).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	mock.ExpectExec(regexp.QuoteMeta("UPDATE location_notification_subscriptions\n\t\t\tSET status = $2, notified_at = CASE WHEN $2 = 'notified' THEN NOW() ELSE notified_at END,")).
		WithArgs(int64(7), "pending", "Unavailable").WillReturnResult(sqlmock.NewResult(0, 1))

	summary, err := service.NotifyArea(context.Background(), 5)
	if err != nil {
		t.Fatalf("transient delivery should stay queued, got: %v", err)
	}
	if summary.Matched != 1 || summary.Retrying != 1 || summary.Sent != 0 {
		t.Fatalf("unexpected summary: %+v", summary)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (fn roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) { return fn(req) }

func TestFCMSenderBuildsNotificationAndClassifiesInvalidToken(t *testing.T) {
	sender := NewFCMSender("test-server-key")
	sender.Endpoint = "https://fcm.invalid/send"
	sender.Client = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("Authorization") != "key=test-server-key" {
			t.Errorf("FCM auth header missing")
		}
		if req.Method != http.MethodPost {
			t.Errorf("expected POST, got %s", req.Method)
		}
		if !strings.Contains(req.URL.Path, "/send") {
			t.Errorf("unexpected FCM URL: %s", req.URL)
		}
		return &http.Response{StatusCode: 200, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(`{"success":1,"failure":1,"results":[{"message_id":"m-1"},{"error":"NotRegistered"}]}`))}, nil
	})}
	results, err := sender.Send(context.Background(), []string{"good", "expired"}, NotificationTitle, NotificationMessage, map[string]string{"type": "location_available"})
	if err != nil {
		t.Fatal(err)
	}
	if len(results) != 2 || !results[0].Success || !results[1].Permanent {
		t.Fatalf("unexpected FCM results: %+v", results)
	}
}

func TestNotifyAreaUnavailable(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	service := New(db, &senderStub{}, log.New(io.Discard, "", 0))
	mock.ExpectQuery(`SELECT latitude, longitude, radius_km\s+FROM service_areas WHERE id = \$1 AND is_active = TRUE`).
		WithArgs(int64(99)).WillReturnError(sql.ErrNoRows)
	_, err = service.NotifyArea(context.Background(), 99)
	if !errors.Is(err, ErrAreaUnavailable) {
		t.Fatalf("expected ErrAreaUnavailable, got %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestNotifyAreaHandlerContract(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	service := New(db, &senderStub{}, log.New(io.Discard, "", 0))
	mux := http.NewServeMux()
	mux.Handle("/internal/v1/location/areas/{areaID}/notify", http.HandlerFunc(service.NotifyAreaHandler))
	mock.ExpectQuery(`SELECT latitude, longitude, radius_km\s+FROM service_areas WHERE id = \$1 AND is_active = TRUE`).
		WithArgs(int64(5)).WillReturnRows(sqlmock.NewRows([]string{"latitude", "longitude", "radius_km"}).AddRow(28.6139, 77.209, 12.0))
	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT id, fcm_token\s+FROM location_notification_subscriptions`).
		WithArgs(28.6139, 77.209, 12.0, maxNotificationBatch).
		WillReturnRows(sqlmock.NewRows([]string{"id", "fcm_token"}))
	mock.ExpectCommit()
	req := httptest.NewRequest(http.MethodPost, "/internal/v1/location/areas/5/notify", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"success":true`) || !strings.Contains(rec.Body.String(), "Location notifications processed successfully.") {
		t.Fatalf("unexpected response: %s", rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestRegisterSubscriptionValidatesAndStoresTokenCoordinates(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	service := New(db, &senderStub{}, log.New(io.Discard, "", 0))
	mock.ExpectExec(`INSERT INTO location_notification_subscriptions`).
		WithArgs(sqlmock.AnyArg(), "device-token-123", 28.6139, 77.209).
		WillReturnResult(sqlmock.NewResult(1, 1))
	req := httptest.NewRequest(http.MethodPost, "/api/location/notify-me", strings.NewReader(`{"latitude":28.6139,"longitude":77.209,"fcmToken":"device-token-123"}`))
	rec := httptest.NewRecorder()
	service.RegisterSubscriptionHandler(rec, req)
	if rec.Code != http.StatusAccepted {
		t.Fatalf("expected 202, got %d: %s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestRegisterSubscriptionRejectsInvalidCoordinates(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	service := New(db, &senderStub{}, log.New(io.Discard, "", 0))
	req := httptest.NewRequest(http.MethodPost, "/api/location/notify-me", strings.NewReader(`{"latitude":120,"longitude":77.209,"fcmToken":"device-token-123"}`))
	rec := httptest.NewRecorder()
	service.RegisterSubscriptionHandler(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
