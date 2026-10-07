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

// SuspendDriverRequest defines the optional request payload for suspending a driver.
type SuspendDriverRequest struct {
	Reason       string `json:"reason"`
	SuspendedBy  string `json:"suspendedBy"`
	NotifyDriver bool   `json:"notifyDriver"`
}

// ActivateDriverRequest defines the optional request payload for reactivating a driver.
type ActivateDriverRequest struct {
	Reason      string `json:"reason"`
	ActivatedBy string `json:"activatedBy"`
}

// ForceOfflineDriverRequest defines the optional request payload for forcing a driver offline.
type ForceOfflineDriverRequest struct {
	Reason   string `json:"reason"`
	ForcedBy string `json:"forcedBy"`
}

// extractDriverID parses and validates the driver ID from the URL path.
func extractDriverID(r *http.Request) (int, error) {
	idStr := r.PathValue("id")
	if idStr == "" {
		// Fallback path segment extraction: e.g. /internal/v1/admin/drivers/{id}/suspend
		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		for i, part := range parts {
			if part == "drivers" && i+1 < len(parts) {
				idStr = parts[i+1]
				break
			}
		}
	}

	id, err := strconv.Atoi(idStr)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid driver ID format")
	}
	return id, nil
}

// SuspendDriverHandler suspends an active driver, marks them offline, and terminates matching.
// Invariants enforced:
// 1. Valid driver ID.
// 2. Driver must exist (404 DRIVER_NOT_FOUND).
// 3. Driver must not already be suspended (409 DRIVER_ALREADY_SUSPENDED).
// 4. Driver must not have an active ride in progress (409 DRIVER_ACTIVE_ON_RIDE).
func SuspendDriverHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		driverID, err := extractDriverID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "Invalid driver ID format")
			return
		}

		var req SuspendDriverRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}
		if req.Reason == "" {
			req.Reason = "Administrative suspension"
		}

		var driver struct {
			ID       int
			FullName string
			Phone    string
			IsActive bool
			IsOnline bool
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, COALESCE(full_name, ''), COALESCE(phone, ''), COALESCE(is_active, TRUE), COALESCE(is_online, FALSE) FROM drivers WHERE id = $1",
			driverID,
		).Scan(&driver.ID, &driver.FullName, &driver.Phone, &driver.IsActive, &driver.IsOnline)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve driver record")
			return
		}

		if !driver.IsActive {
			Error(w, r, http.StatusConflict, "DRIVER_ALREADY_SUSPENDED", "The specified driver is already suspended.")
			return
		}

		var hasActiveRide bool
		err = db.QueryRowContext(r.Context(),
			"SELECT EXISTS(SELECT 1 FROM rides WHERE driver_id = $1 AND status IN ('accepted', 'in_progress'))",
			driverID,
		).Scan(&hasActiveRide)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to verify active ride status")
			return
		}
		if hasActiveRide {
			Error(w, r, http.StatusConflict, "DRIVER_ACTIVE_ON_RIDE", "Cannot suspend driver while an active ride is in progress")
			return
		}

		now := time.Now().UTC()
		_, err = db.ExecContext(r.Context(),
			"UPDATE drivers SET is_active = FALSE, is_online = FALSE WHERE id = $1",
			driverID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to update driver status to suspended")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"driverId":    driver.ID,
			"fullName":    driver.FullName,
			"phone":       driver.Phone,
			"isActive":    false,
			"isOnline":    false,
			"status":      "suspended",
			"suspendedAt": now.Format(time.RFC3339),
			"reason":      req.Reason,
		}, "Driver suspended successfully")
	}
}

// ActivateDriverHandler reactivates a suspended driver.
// Invariants enforced:
// 1. Valid driver ID.
// 2. Driver must exist (404 DRIVER_NOT_FOUND).
func ActivateDriverHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		driverID, err := extractDriverID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "Invalid driver ID format")
			return
		}

		var req ActivateDriverRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}
		if req.Reason == "" {
			req.Reason = "Administrative activation"
		}

		var driver struct {
			ID       int
			FullName string
			Phone    string
			IsActive bool
			IsOnline bool
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, COALESCE(full_name, ''), COALESCE(phone, ''), COALESCE(is_active, TRUE), COALESCE(is_online, FALSE) FROM drivers WHERE id = $1",
			driverID,
		).Scan(&driver.ID, &driver.FullName, &driver.Phone, &driver.IsActive, &driver.IsOnline)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve driver record")
			return
		}

		now := time.Now().UTC()
		_, err = db.ExecContext(r.Context(),
			"UPDATE drivers SET is_active = TRUE WHERE id = $1",
			driverID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to activate driver")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"driverId":    driver.ID,
			"fullName":    driver.FullName,
			"phone":       driver.Phone,
			"isActive":    true,
			"isOnline":    driver.IsOnline,
			"status":      "active",
			"activatedAt": now.Format(time.RFC3339),
			"reason":      req.Reason,
		}, "Driver activated successfully")
	}
}

// ForceOfflineDriverHandler sets an active driver to offline status.
// Invariants enforced:
// 1. Valid driver ID.
// 2. Driver must exist (404 DRIVER_NOT_FOUND).
func ForceOfflineDriverHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		driverID, err := extractDriverID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "Invalid driver ID format")
			return
		}

		var req ForceOfflineDriverRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}
		if req.Reason == "" {
			req.Reason = "Administrative force-offline"
		}

		var driver struct {
			ID       int
			FullName string
			Phone    string
			IsActive bool
			IsOnline bool
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, COALESCE(full_name, ''), COALESCE(phone, ''), COALESCE(is_active, TRUE), COALESCE(is_online, FALSE) FROM drivers WHERE id = $1",
			driverID,
		).Scan(&driver.ID, &driver.FullName, &driver.Phone, &driver.IsActive, &driver.IsOnline)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve driver record")
			return
		}

		now := time.Now().UTC()
		_, err = db.ExecContext(r.Context(),
			"UPDATE drivers SET is_online = FALSE WHERE id = $1",
			driverID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to set driver offline")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"driverId":  driver.ID,
			"fullName":  driver.FullName,
			"phone":     driver.Phone,
			"isActive":  driver.IsActive,
			"isOnline":  false,
			"status":    "offline",
			"updatedAt": now.Format(time.RFC3339),
			"reason":    req.Reason,
		}, "Driver forced offline successfully")
	}
}

// DeleteDriverHandler performs a soft-delete on a driver record.
// Invariants enforced:
// 1. Valid driver ID.
// 2. Driver must exist (404 DRIVER_NOT_FOUND).
// 3. Driver must not have an active ride in progress (409 DRIVER_ACTIVE_ON_RIDE).
// 4. Updates drivers SET is_active = FALSE, is_online = FALSE, full_name = COALESCE(full_name, '') || ' (deleted)' WHERE id = $1
func DeleteDriverHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodDelete {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		driverID, err := extractDriverID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "Invalid driver ID format")
			return
		}

		var driver struct {
			ID       int
			FullName string
			IsActive bool
			IsOnline bool
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, COALESCE(full_name, ''), COALESCE(is_active, TRUE), COALESCE(is_online, FALSE) FROM drivers WHERE id = $1",
			driverID,
		).Scan(&driver.ID, &driver.FullName, &driver.IsActive, &driver.IsOnline)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve driver record")
			return
		}

		var hasActiveRide bool
		err = db.QueryRowContext(r.Context(),
			"SELECT EXISTS(SELECT 1 FROM rides WHERE driver_id = $1 AND status IN ('accepted', 'in_progress', 'driver_assigned', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp'))",
			driverID,
		).Scan(&hasActiveRide)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to verify active ride status")
			return
		}
		if hasActiveRide {
			Error(w, r, http.StatusConflict, "DRIVER_ACTIVE_ON_RIDE", "Cannot delete driver while an active ride is in progress")
			return
		}

		_, err = db.ExecContext(r.Context(),
			"UPDATE drivers SET is_active = FALSE, is_online = FALSE, full_name = COALESCE(full_name, '') || ' (deleted)' WHERE id = $1",
			driverID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to soft delete driver")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"driverId": driver.ID,
			"status":   "deleted",
		}, "Driver deleted successfully")
	}
}

// UpdateDriverRequest defines fields for updating a driver profile.
type UpdateDriverRequest struct {
	Name  string `json:"name"`
	Email string `json:"email"`
	Phone string `json:"phone"`
	City  string `json:"city"`
}

// UpdateDriverHandler updates driver profile fields authoritatively.
func UpdateDriverHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut && r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		driverID, err := extractDriverID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "Invalid driver ID format")
			return
		}

		var req UpdateDriverRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		sets := []string{}
		params := []interface{}{}

		if req.Name != "" {
			params = append(params, req.Name)
			sets = append(sets, fmt.Sprintf("full_name = $%d", len(params)))
		}
		if req.Email != "" {
			params = append(params, req.Email)
			sets = append(sets, fmt.Sprintf("email = $%d", len(params)))
		}
		if req.Phone != "" {
			params = append(params, req.Phone)
			sets = append(sets, fmt.Sprintf("phone = $%d", len(params)))
		}
		if req.City != "" {
			params = append(params, req.City)
			sets = append(sets, fmt.Sprintf("city = $%d", len(params)))
		}

		if len(sets) > 0 {
			params = append(params, driverID)
			query := fmt.Sprintf("UPDATE drivers SET %s WHERE id = $%d", strings.Join(sets, ", "), len(params))
			_, err = db.ExecContext(r.Context(), query, params...)
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to update driver profile")
				return
			}
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"driverId": driverID,
			"name":     req.Name,
			"email":    req.Email,
			"phone":    req.Phone,
			"city":     req.City,
		}, "Driver updated successfully")
	}
}

