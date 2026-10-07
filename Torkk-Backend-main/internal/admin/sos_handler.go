package admin

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// TriggerSosRequest defines payload for triggering an SOS event.
type TriggerSosRequest struct {
	RideID        int     `json:"rideId"`
	CustomerPhone string  `json:"customerPhone"`
	Lat           float64 `json:"lat"`
	Lng           float64 `json:"lng"`
	Reason        string  `json:"reason"`
}

// UpdateSosStatusRequest defines payload for transitioning SOS event state.
type UpdateSosStatusRequest struct {
	Status   string `json:"status"` // "acknowledged", "resolved", "false_alarm", "active"
	Reason   string `json:"reason"`
	Notes    string `json:"notes"`
	AdminID  string `json:"adminId"`
}

// extractSosID parses SOS event ID from URL path.
func extractSosID(r *http.Request) (int, error) {
	idStr := r.PathValue("id")
	if idStr == "" {
		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		for i, part := range parts {
			if part == "sos" && i+1 < len(parts) {
				idStr = parts[i+1]
				break
			}
		}
	}

	id, err := strconv.Atoi(idStr)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid SOS ID format")
	}
	return id, nil
}

// UpdateSosStatusHandler authoritatively updates an SOS event's status.
func UpdateSosStatusHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost && r.Method != http.MethodPut {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		id, err := extractSosID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_SOS_ID", "Invalid SOS event ID format")
			return
		}

		var req UpdateSosStatusRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		validStatuses := map[string]bool{
			"active":       true,
			"acknowledged": true,
			"resolved":     true,
			"false_alarm":  true,
		}
		if !validStatuses[req.Status] {
			Error(w, r, http.StatusBadRequest, "INVALID_STATUS", fmt.Sprintf("Invalid status: %s. Allowed: active, acknowledged, resolved, false_alarm", req.Status))
			return
		}

		var (
			retID     int
			retRideID sql.NullInt64
			retStatus string
		)
		err = db.QueryRowContext(r.Context(),
			"UPDATE sos_events SET status = $1 WHERE id = $2 RETURNING id, ride_id, status",
			req.Status, id,
		).Scan(&retID, &retRideID, &retStatus)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "SOS_NOT_FOUND", "SOS event not found")
			return
		} else if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", fmt.Sprintf("Failed to update SOS status: %v", err))
			return
		}

		var rideID int
		if retRideID.Valid {
			rideID = int(retRideID.Int64)
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id":     retID,
			"rideId": rideID,
			"status": retStatus,
			"notes":  req.Notes,
		}, fmt.Sprintf("SOS event marked as %s", retStatus))
	}
}

// TriggerSosHandler inserts a new SOS event authoritatively.
func TriggerSosHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req TriggerSosRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.RideID <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_RIDE_ID", "Ride ID is required")
			return
		}

		phone := req.CustomerPhone
		if phone == "" {
			_ = db.QueryRowContext(r.Context(), "SELECT customer_phone FROM rides WHERE id = $1", req.RideID).Scan(&phone)
		}

		var (
			retID        int
			retCreatedAt time.Time
		)
		err := db.QueryRowContext(r.Context(), `
			INSERT INTO sos_events (ride_id, customer_phone, lat, lng, status, created_at)
			VALUES ($1, $2, $3, $4, 'active', NOW())
			RETURNING id, created_at
		`, req.RideID, phone, req.Lat, req.Lng).Scan(&retID, &retCreatedAt)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_ERROR", fmt.Sprintf("Failed to trigger SOS: %v", err))
			return
		}

		JSON(w, r, http.StatusCreated, map[string]interface{}{
			"id":            retID,
			"rideId":        req.RideID,
			"customerPhone": phone,
			"lat":           req.Lat,
			"lng":           req.Lng,
			"status":        "active",
			"createdAt":     retCreatedAt,
		}, "SOS event triggered successfully")
	}
}
