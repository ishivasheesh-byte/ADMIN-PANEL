package locationnotify

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	NotificationTitle    = "Torkk is now available!"
	NotificationMessage  = "Great news! Torkk services are now available in your area."
	maxNotificationBatch = 500
)

var ErrAreaUnavailable = errors.New("service area not found or inactive")

type DeliveryResult struct {
	Success   bool
	Permanent bool
	Error     string
}

type Sender interface {
	Send(context.Context, []string, string, string, map[string]string) ([]DeliveryResult, error)
}

type Summary struct {
	Matched  int `json:"matched"`
	Sent     int `json:"sent"`
	Retrying int `json:"retrying"`
	Invalid  int `json:"invalid"`
}

type Service struct {
	db     *sql.DB
	sender Sender
	logger *log.Logger
}

type notificationTarget struct {
	id    int64
	token string
}

func New(db *sql.DB, sender Sender, logger *log.Logger) *Service {
	if logger == nil {
		logger = log.Default()
	}
	return &Service{db: db, sender: sender, logger: logger}
}

type RegisterRequest struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
	FCMToken  string  `json:"fcmToken"`
}

func (s *Service) RegisterSubscriptionHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]interface{}{"success": false, "message": "Method not allowed."})
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	var req RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"success": false, "message": "Invalid JSON request."})
		return
	}
	req.FCMToken = strings.TrimSpace(req.FCMToken)
	if math.IsNaN(req.Latitude) || math.IsInf(req.Latitude, 0) || req.Latitude < -90 || req.Latitude > 90 ||
		math.IsNaN(req.Longitude) || math.IsInf(req.Longitude, 0) || req.Longitude < -180 || req.Longitude > 180 ||
		req.FCMToken == "" || len(req.FCMToken) > 4096 {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"success": false, "message": "Valid latitude, longitude, and FCM token are required."})
		return
	}
	tokenHash := sha256.Sum256([]byte(req.FCMToken))
	_, err := s.db.ExecContext(r.Context(), `
		INSERT INTO location_notification_subscriptions
			(token_hash, fcm_token, latitude, longitude, status, created_at, updated_at)
		VALUES ($1, $2, $3, $4, 'pending', NOW(), NOW())
		ON CONFLICT (token_hash) DO UPDATE SET
			fcm_token = EXCLUDED.fcm_token,
			latitude = EXCLUDED.latitude,
			longitude = EXCLUDED.longitude,
			status = CASE
				WHEN location_notification_subscriptions.latitude IS DISTINCT FROM EXCLUDED.latitude
				  OR location_notification_subscriptions.longitude IS DISTINCT FROM EXCLUDED.longitude
				THEN 'pending'
				ELSE location_notification_subscriptions.status
			END,
			attempts = CASE
				WHEN location_notification_subscriptions.latitude IS DISTINCT FROM EXCLUDED.latitude
				  OR location_notification_subscriptions.longitude IS DISTINCT FROM EXCLUDED.longitude
				THEN 0
				ELSE location_notification_subscriptions.attempts
			END,
			notified_at = CASE
				WHEN location_notification_subscriptions.latitude IS DISTINCT FROM EXCLUDED.latitude
				  OR location_notification_subscriptions.longitude IS DISTINCT FROM EXCLUDED.longitude
				THEN NULL
				ELSE location_notification_subscriptions.notified_at
			END,
			processing_started_at = NULL,
			next_attempt_at = CASE
				WHEN location_notification_subscriptions.latitude IS DISTINCT FROM EXCLUDED.latitude
				  OR location_notification_subscriptions.longitude IS DISTINCT FROM EXCLUDED.longitude
				THEN NOW()
				ELSE location_notification_subscriptions.next_attempt_at
			END,
			last_error = NULL,
			updated_at = NOW()
	`, tokenHash[:], req.FCMToken, req.Latitude, req.Longitude)
	if err != nil {
		s.logger.Printf("[location-notify] failed to save subscription: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{"success": false, "message": "Could not save notification subscription."})
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]interface{}{
		"success": true,
		"message": "You will be notified when Torkk becomes available in your area.",
	})
}

func (s *Service) NotifyAreaHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]interface{}{"success": false, "message": "Method not allowed."})
		return
	}
	areaID, err := strconv.ParseInt(r.PathValue("areaID"), 10, 64)
	if err != nil || areaID < 1 {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"success": false, "message": "A valid service area ID is required."})
		return
	}
	summary, err := s.NotifyArea(r.Context(), areaID)
	if errors.Is(err, ErrAreaUnavailable) {
		writeJSON(w, http.StatusNotFound, map[string]interface{}{"success": false, "message": "Active service area not found."})
		return
	}
	if err != nil {
		s.logger.Printf("[location-notify] area %d processing failed: %v", areaID, err)
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{"success": false, "message": "Could not process location notifications."})
		return
	}
	s.logger.Printf("[location-notify] area %d processed: matched=%d sent=%d retrying=%d invalid=%d", areaID, summary.Matched, summary.Sent, summary.Retrying, summary.Invalid)
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Location notifications processed successfully.",
		"data":    summary,
	})
}

func (s *Service) NotifyArea(ctx context.Context, areaID int64) (Summary, error) {
	var latitude, longitude, radiusKM float64
	err := s.db.QueryRowContext(ctx, `
		SELECT latitude, longitude, radius_km
		FROM service_areas WHERE id = $1 AND is_active = TRUE
	`, areaID).Scan(&latitude, &longitude, &radiusKM)
	if errors.Is(err, sql.ErrNoRows) {
		return Summary{}, ErrAreaUnavailable
	}
	if err != nil {
		return Summary{}, fmt.Errorf("load active area: %w", err)
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Summary{}, fmt.Errorf("begin subscription claim: %w", err)
	}
	defer tx.Rollback()
	rows, err := tx.QueryContext(ctx, `
		SELECT id, fcm_token
		FROM location_notification_subscriptions
		WHERE ((status = 'pending' AND next_attempt_at <= NOW()) OR (status = 'processing' AND processing_started_at < NOW() - INTERVAL '5 minutes'))
		  AND 6371.0 * 2.0 * ASIN(SQRT(LEAST(1.0,
			POWER(SIN(RADIANS(latitude - $1) / 2.0), 2.0) +
			COS(RADIANS($1)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - $2) / 2.0), 2.0)
		  ))) <= $3
		ORDER BY id
		FOR UPDATE SKIP LOCKED
		LIMIT $4
	`, latitude, longitude, radiusKM, maxNotificationBatch)
	if err != nil {
		return Summary{}, fmt.Errorf("claim matching subscriptions: %w", err)
	}
	targets := make([]notificationTarget, 0, maxNotificationBatch)
	for rows.Next() {
		var item notificationTarget
		if err := rows.Scan(&item.id, &item.token); err != nil {
			rows.Close()
			return Summary{}, fmt.Errorf("scan subscription: %w", err)
		}
		targets = append(targets, item)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return Summary{}, fmt.Errorf("read subscriptions: %w", err)
	}
	rows.Close()
	for _, item := range targets {
		if _, err := tx.ExecContext(ctx, `
			UPDATE location_notification_subscriptions
			SET status = 'processing', attempts = attempts + 1, processing_started_at = NOW(), updated_at = NOW()
			WHERE id = $1
		`, item.id); err != nil {
			return Summary{}, fmt.Errorf("mark subscription processing: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return Summary{}, fmt.Errorf("commit subscription claim: %w", err)
	}

	summary := Summary{Matched: len(targets)}
	if len(targets) == 0 {
		return summary, nil
	}
	if s.sender == nil {
		return s.releaseForRetry(ctx, targets, summary, "FCM sender is not configured")
	}
	tokens := make([]string, len(targets))
	for i := range targets {
		tokens[i] = targets[i].token
	}
	results, sendErr := s.sender.Send(ctx, tokens, NotificationTitle, NotificationMessage, map[string]string{
		"type": "location_available", "area_id": strconv.FormatInt(areaID, 10),
	})
	if sendErr != nil {
		return s.releaseForRetry(ctx, targets, summary, sendErr.Error())
	}
	if len(results) != len(targets) {
		return s.releaseForRetry(ctx, targets, summary, "FCM returned an incomplete result set")
	}
	for i, target := range targets {
		result := results[i]
		status := "pending"
		switch {
		case result.Success:
			status = "notified"
			summary.Sent++
		case result.Permanent:
			status = "invalid"
			summary.Invalid++
		default:
			summary.Retrying++
		}
		if _, err := s.db.ExecContext(ctx, `
			UPDATE location_notification_subscriptions
			SET status = $2, notified_at = CASE WHEN $2 = 'notified' THEN NOW() ELSE notified_at END,
				processing_started_at = NULL,
				next_attempt_at = CASE WHEN $2 = 'pending'
					THEN NOW() + LEAST(INTERVAL '1 hour', INTERVAL '2 seconds' * POWER(2, LEAST(attempts, 10)))
					ELSE next_attempt_at END,
				last_error = NULLIF($3, ''), updated_at = NOW()
			WHERE id = $1 AND status = 'processing'
		`, target.id, status, result.Error); err != nil {
			return summary, fmt.Errorf("save delivery result for subscription %d: %w", target.id, err)
		}
		if !result.Success && !result.Permanent {
			s.logger.Printf("[location-notify] transient FCM failure for subscription %d; queued for retry: %s", target.id, result.Error)
		}
	}
	return summary, nil
}

func (s *Service) releaseForRetry(ctx context.Context, targets []notificationTarget, summary Summary, reason string) (Summary, error) {
	for _, item := range targets {
		if _, err := s.db.ExecContext(ctx, `
			UPDATE location_notification_subscriptions
			SET status = 'pending', processing_started_at = NULL,
				next_attempt_at = NOW() + LEAST(INTERVAL '1 hour', INTERVAL '2 seconds' * POWER(2, LEAST(attempts, 10))),
				last_error = LEFT($2, 2000), updated_at = NOW()
			WHERE id = $1 AND status = 'processing'
		`, item.id, reason); err != nil {
			return summary, fmt.Errorf("requeue subscription %d after FCM failure: %w", item.id, err)
		}
	}
	summary.Retrying = len(targets)
	s.logger.Printf("[location-notify] FCM batch failed; requeued %d subscriptions: %s", len(targets), reason)
	return summary, nil
}

func (s *Service) RetryPending(ctx context.Context) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT DISTINCT a.id
		FROM service_areas a
		JOIN location_notification_subscriptions s ON
			((s.status = 'pending' AND s.next_attempt_at <= NOW()) OR (s.status = 'processing' AND s.processing_started_at < NOW() - INTERVAL '5 minutes'))
			AND 6371.0 * 2.0 * ASIN(SQRT(LEAST(1.0,
				POWER(SIN(RADIANS(s.latitude - a.latitude) / 2.0), 2.0) +
				COS(RADIANS(a.latitude)) * COS(RADIANS(s.latitude)) * POWER(SIN(RADIANS(s.longitude - a.longitude) / 2.0), 2.0)
			))) <= a.radius_km
		WHERE a.is_active = TRUE ORDER BY a.id
	`)
	if err != nil {
		s.logger.Printf("[location-notify] retry scan failed: %v", err)
		return
	}
	defer rows.Close()
	var areaIDs []int64
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			s.logger.Printf("[location-notify] retry scan row failed: %v", err)
			return
		}
		areaIDs = append(areaIDs, id)
	}
	if err := rows.Err(); err != nil {
		s.logger.Printf("[location-notify] retry scan rows failed: %v", err)
		return
	}
	for _, id := range areaIDs {
		if _, err := s.NotifyArea(ctx, id); err != nil && !errors.Is(err, ErrAreaUnavailable) {
			s.logger.Printf("[location-notify] retry for area %d failed: %v", id, err)
		}
	}
}

func (s *Service) RunRetryWorker(ctx context.Context, interval time.Duration) {
	if interval <= 0 {
		interval = 30 * time.Second
	}
	s.RetryPending(ctx)
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.RetryPending(ctx)
		}
	}
}

func writeJSON(w http.ResponseWriter, status int, body interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
