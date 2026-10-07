package admin

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
)

// CancelRideRequest defines the payload for cancelling a ride.
type CancelRideRequest struct {
	Reason      string `json:"reason"`
	CancelledBy string `json:"cancelledBy"`
}

// AssignRideRequest defines the payload for assigning a driver to a ride.
type AssignRideRequest struct {
	DriverID int `json:"driverId"`
}

// ReassignRideRequest defines the payload for reassigning a driver to a ride.
type ReassignRideRequest struct {
	DriverID int `json:"driverId"`
}

// CompleteRideRequest defines the payload for completing a ride.
type CompleteRideRequest struct {
	FareFinal *float64 `json:"fareFinal"`
}

// roundCurrency rounds a float64 to two decimal places using standard half-up rounding.
func roundCurrency(val float64) float64 {
	if math.IsNaN(val) {
		return 0
	}
	return math.Round(val*100) / 100
}

// extractRideID parses and validates the ride ID from the URL path.
func extractRideID(r *http.Request) (int, error) {
	idStr := r.PathValue("id")
	if idStr == "" {
		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		for i, part := range parts {
			if part == "rides" && i+1 < len(parts) {
				idStr = parts[i+1]
				break
			}
		}
	}

	id, err := strconv.Atoi(idStr)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid ride ID format")
	}
	return id, nil
}

var validCancelledBy = map[string]bool{
	"customer": true,
	"driver":   true,
	"admin":    true,
	"system":   true,
}

// CancelRideHandler cancels an active ride.
// Invariants enforced:
// 1. Valid ride ID.
// 2. Ride must exist (404 RIDE_NOT_FOUND).
// 3. Valid cancelledBy (400 INVALID_CANCELLED_BY).
// 4. Cannot cancel ride in completed, cancelled, or expired state (409 INVALID_RIDE_TRANSITION).
func CancelRideHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		rideID, err := extractRideID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_RIDE_ID", "Invalid ride ID format")
			return
		}

		var req CancelRideRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}

		req.CancelledBy = strings.ToLower(strings.TrimSpace(req.CancelledBy))
		if !validCancelledBy[req.CancelledBy] {
			Error(w, r, http.StatusBadRequest, "INVALID_CANCELLED_BY", "cancelledBy is required and must be one of: customer, driver, admin, system")
			return
		}

		var ride struct {
			ID            int
			CustomerPhone sql.NullString
			DriverID      sql.NullInt64
			Status        string
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, customer_phone, driver_id, status FROM rides WHERE id = $1",
			rideID,
		).Scan(&ride.ID, &ride.CustomerPhone, &ride.DriverID, &ride.Status)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "RIDE_NOT_FOUND", "Ride not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve ride record")
			return
		}

		if ride.Status == "completed" || ride.Status == "cancelled" || ride.Status == "expired" {
			Error(w, r, http.StatusConflict, "INVALID_RIDE_TRANSITION", fmt.Sprintf("Cannot cancel ride in status: %s", ride.Status))
			return
		}

		_, err = db.ExecContext(r.Context(),
			"UPDATE rides SET status = 'cancelled', updated_at = NOW() WHERE id = $1",
			rideID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to update ride status to cancelled")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"rideId":         ride.ID,
			"status":         "cancelled",
			"previousStatus": ride.Status,
			"cancelledBy":    req.CancelledBy,
			"reason":         req.Reason,
		}, "Ride cancelled successfully")
	}
}

// AssignRideHandler assigns an available driver to a ride.
// Invariants enforced:
// 1. Valid ride ID and driver ID.
// 2. Ride must exist (404 RIDE_NOT_FOUND).
// 3. Ride must be in an assignable state (requested, searching, driver_assigned, accepted).
// 4. Driver must exist (404 DRIVER_NOT_FOUND) and be active (409 DRIVER_INACTIVE).
// 5. Driver must not have another active ride in progress (409 DRIVER_BUSY).
// 6. Women-safety invariant: Female driver cannot be assigned to non-female customer (400 WOMEN_SAFETY_RESTRICTION).
func AssignRideHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		rideID, err := extractRideID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_RIDE_ID", "Invalid ride ID format")
			return
		}

		var req AssignRideRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}
		if req.DriverID <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "A valid driverId is required")
			return
		}

		var ride struct {
			ID            int
			CustomerPhone sql.NullString
			DriverID      sql.NullInt64
			Status        string
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, customer_phone, driver_id, status FROM rides WHERE id = $1",
			rideID,
		).Scan(&ride.ID, &ride.CustomerPhone, &ride.DriverID, &ride.Status)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "RIDE_NOT_FOUND", "Ride not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve ride record")
			return
		}

		// Validate transition to accepted
		switch ride.Status {
		case "requested", "searching", "driver_assigned", "accepted":
			// Allowed
		default:
			Error(w, r, http.StatusConflict, "INVALID_RIDE_TRANSITION", fmt.Sprintf("Cannot assign driver to ride in status: %s", ride.Status))
			return
		}

		// Retrieve and validate driver
		var driver struct {
			ID       int
			FullName string
			Gender   string
			IsActive bool
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, COALESCE(full_name, ''), LOWER(TRIM(COALESCE(gender, ''))), COALESCE(is_active, TRUE) FROM drivers WHERE id = $1",
			req.DriverID,
		).Scan(&driver.ID, &driver.FullName, &driver.Gender, &driver.IsActive)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve driver record")
			return
		}

		if !driver.IsActive {
			Error(w, r, http.StatusConflict, "DRIVER_INACTIVE", "Cannot assign an inactive or suspended driver")
			return
		}

		// Check if driver has another active ride
		var isDriverBusy bool
		err = db.QueryRowContext(r.Context(),
			"SELECT EXISTS(SELECT 1 FROM rides WHERE driver_id = $1 AND status IN ('accepted', 'in_progress', 'driver_assigned', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp') AND id != $2)",
			req.DriverID, rideID,
		).Scan(&isDriverBusy)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to verify driver availability")
			return
		}
		if isDriverBusy {
			Error(w, r, http.StatusConflict, "DRIVER_BUSY", "Driver already has an active ride in progress")
			return
		}

		// Women-safety invariant check
		if driver.Gender == "female" {
			var customerGender string
			if ride.CustomerPhone.Valid && ride.CustomerPhone.String != "" {
				_ = db.QueryRowContext(r.Context(),
					"SELECT LOWER(TRIM(COALESCE(gender, ''))) FROM users WHERE phone = $1",
					ride.CustomerPhone.String,
				).Scan(&customerGender)
			}

			if customerGender != "female" {
				custDisplay := customerGender
				if custDisplay == "" {
					custDisplay = "non-female"
				}
				Error(w, r, http.StatusBadRequest, "WOMEN_SAFETY_RESTRICTION",
					fmt.Sprintf("Female driver \"%s\" cannot be assigned to a %s customer. Female drivers are exclusively for female customers.", driver.FullName, custDisplay))
				return
			}
		}

		_, err = db.ExecContext(r.Context(),
			"UPDATE rides SET driver_id = $1, status = 'accepted', updated_at = NOW() WHERE id = $2",
			req.DriverID, rideID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to assign driver to ride")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"rideId":         ride.ID,
			"driverId":       req.DriverID,
			"driverName":     driver.FullName,
			"status":         "accepted",
			"previousStatus": ride.Status,
		}, "Driver assigned successfully")
	}
}

// ReassignRideHandler reassigns a ride to a different driver.
// Invariants enforced:
// 1. Valid ride ID and driver ID.
// 2. Ride must exist (404 RIDE_NOT_FOUND).
// 3. Ride must be in a reassignable state (not in_progress, completed, cancelled, expired).
// 4. New driver must exist (404 DRIVER_NOT_FOUND) and be active (409 DRIVER_INACTIVE).
// 5. New driver must not have another active ride in progress (409 DRIVER_BUSY).
// 6. Women-safety invariant enforced.
func ReassignRideHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		rideID, err := extractRideID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_RIDE_ID", "Invalid ride ID format")
			return
		}

		var req ReassignRideRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}
		if req.DriverID <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "A valid driverId is required")
			return
		}

		var ride struct {
			ID            int
			CustomerPhone sql.NullString
			DriverID      sql.NullInt64
			Status        string
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, customer_phone, driver_id, status FROM rides WHERE id = $1",
			rideID,
		).Scan(&ride.ID, &ride.CustomerPhone, &ride.DriverID, &ride.Status)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "RIDE_NOT_FOUND", "Ride not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve ride record")
			return
		}

		switch ride.Status {
		case "requested", "searching", "driver_assigned", "driver_arriving", "arrived_pickup", "accepted":
			// Allowed
		default:
			Error(w, r, http.StatusConflict, "INVALID_RIDE_TRANSITION", fmt.Sprintf("Cannot reassign ride in status: %s", ride.Status))
			return
		}

		var driver struct {
			ID       int
			FullName string
			Gender   string
			IsActive bool
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, COALESCE(full_name, ''), LOWER(TRIM(COALESCE(gender, ''))), COALESCE(is_active, TRUE) FROM drivers WHERE id = $1",
			req.DriverID,
		).Scan(&driver.ID, &driver.FullName, &driver.Gender, &driver.IsActive)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve driver record")
			return
		}

		if !driver.IsActive {
			Error(w, r, http.StatusConflict, "DRIVER_INACTIVE", "Cannot reassign to an inactive or suspended driver")
			return
		}

		var isDriverBusy bool
		err = db.QueryRowContext(r.Context(),
			"SELECT EXISTS(SELECT 1 FROM rides WHERE driver_id = $1 AND status IN ('accepted', 'in_progress', 'driver_assigned', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp') AND id != $2)",
			req.DriverID, rideID,
		).Scan(&isDriverBusy)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to verify driver availability")
			return
		}
		if isDriverBusy {
			Error(w, r, http.StatusConflict, "DRIVER_BUSY", "Driver already has an active ride in progress")
			return
		}

		// Women-safety invariant check
		if driver.Gender == "female" {
			var customerGender string
			if ride.CustomerPhone.Valid && ride.CustomerPhone.String != "" {
				_ = db.QueryRowContext(r.Context(),
					"SELECT LOWER(TRIM(COALESCE(gender, ''))) FROM users WHERE phone = $1",
					ride.CustomerPhone.String,
				).Scan(&customerGender)
			}

			if customerGender != "female" {
				custDisplay := customerGender
				if custDisplay == "" {
					custDisplay = "non-female"
				}
				Error(w, r, http.StatusBadRequest, "WOMEN_SAFETY_RESTRICTION",
					fmt.Sprintf("Female driver \"%s\" cannot be assigned to a %s customer. Female drivers are exclusively for female customers.", driver.FullName, custDisplay))
				return
			}
		}

		_, err = db.ExecContext(r.Context(),
			"UPDATE rides SET driver_id = $1, status = 'accepted', updated_at = NOW() WHERE id = $2",
			req.DriverID, rideID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to reassign ride")
			return
		}

		var previousDriverID *int64
		if ride.DriverID.Valid {
			prev := ride.DriverID.Int64
			previousDriverID = &prev
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"rideId":           ride.ID,
			"driverId":         req.DriverID,
			"driverName":       driver.FullName,
			"previousDriverId": previousDriverID,
			"status":           "accepted",
			"previousStatus":   ride.Status,
		}, "Ride reassigned successfully")
	}
}

// StartRideHandler transitions a ride to in_progress.
// Invariants enforced:
// 1. Valid ride ID.
// 2. Ride must exist (404 RIDE_NOT_FOUND).
// 3. Ride must be in an acceptable pre-start status (driver_assigned, driver_arriving, arrived_pickup, waiting_for_otp, accepted).
// 4. Sets status = 'in_progress' and is_picked_up = 1.
func StartRideHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		rideID, err := extractRideID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_RIDE_ID", "Invalid ride ID format")
			return
		}

		var ride struct {
			ID       int
			Status   string
			DriverID sql.NullInt64
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, status, driver_id FROM rides WHERE id = $1",
			rideID,
		).Scan(&ride.ID, &ride.Status, &ride.DriverID)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "RIDE_NOT_FOUND", "Ride not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve ride record")
			return
		}

		switch ride.Status {
		case "driver_assigned", "driver_arriving", "arrived_pickup", "waiting_for_otp", "accepted":
			// Allowed
		default:
			Error(w, r, http.StatusConflict, "INVALID_RIDE_TRANSITION", fmt.Sprintf("Cannot start ride in status: %s", ride.Status))
			return
		}

		_, err = db.ExecContext(r.Context(),
			"UPDATE rides SET status = 'in_progress', is_picked_up = 1, updated_at = NOW() WHERE id = $1",
			rideID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to update ride status to in_progress")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"rideId":         ride.ID,
			"status":         "in_progress",
			"isPickedUp":     1,
			"previousStatus": ride.Status,
		}, "Ride started successfully")
	}
}

// CompleteRideHandler completes an in-progress ride and credits driver earnings atomically.
// Invariants enforced:
// 1. Valid ride ID.
// 2. Ride must exist (404 RIDE_NOT_FOUND).
// 3. Ride must be in_progress (409 INVALID_RIDE_TRANSITION or RIDE_ALREADY_COMPLETED).
// 4. Fare calculation: uses fareFinal if supplied and >= 0, otherwise existing estimated_fare.
// 5. Driver earnings = round(fare * 0.80, 2), platform fee = round(fare * 0.20, 2).
// 6. Atomic transaction: updates rides (status, estimated_fare, driver_earnings, is_dropped=1)
//    and upserts driver_wallets (balance += earnings, total_earnings += earnings, last_settled_at=NOW()).
func CompleteRideHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		rideID, err := extractRideID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_RIDE_ID", "Invalid ride ID format")
			return
		}

		var req CompleteRideRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}

		if req.FareFinal != nil && *req.FareFinal < 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_FARE", "Final fare cannot be negative")
			return
		}

		var ride struct {
			ID            int
			CustomerPhone sql.NullString
			DriverID      sql.NullInt64
			Status        string
			EstimatedFare float64
		}

		err = db.QueryRowContext(r.Context(),
			"SELECT id, customer_phone, driver_id, status, COALESCE(estimated_fare, 0) FROM rides WHERE id = $1",
			rideID,
		).Scan(&ride.ID, &ride.CustomerPhone, &ride.DriverID, &ride.Status, &ride.EstimatedFare)

		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "RIDE_NOT_FOUND", "Ride not found")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to retrieve ride record")
			return
		}

		if ride.Status == "completed" {
			Error(w, r, http.StatusConflict, "RIDE_ALREADY_COMPLETED", "Ride is already completed")
			return
		}

		if ride.Status != "in_progress" {
			Error(w, r, http.StatusConflict, "INVALID_RIDE_TRANSITION", fmt.Sprintf("Ride cannot be completed from status: %s", ride.Status))
			return
		}

		fare := ride.EstimatedFare
		if req.FareFinal != nil {
			fare = *req.FareFinal
		}

		driverEarnings := roundCurrency(fare * 0.80)
		platformFee := roundCurrency(fare * 0.20)

		// Execute atomic transaction: ride status update + wallet credit
		tx, err := db.BeginTx(r.Context(), nil)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to begin completion transaction")
			return
		}
		defer tx.Rollback()

		_, err = tx.ExecContext(r.Context(), `
			UPDATE rides
			SET status = 'completed',
			    estimated_fare = $1,
			    driver_earnings = $2,
			    is_dropped = 1,
			    updated_at = NOW()
			WHERE id = $3`,
			fare, driverEarnings, rideID,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to update ride completion")
			return
		}

		if ride.DriverID.Valid && ride.DriverID.Int64 > 0 {
			_, err = tx.ExecContext(r.Context(), `
				INSERT INTO driver_wallets (driver_id, balance, total_earnings, last_settled_at)
				VALUES ($1, $2, $2, NOW())
				ON CONFLICT (driver_id) DO UPDATE SET
					balance = driver_wallets.balance + EXCLUDED.balance,
					total_earnings = driver_wallets.total_earnings + EXCLUDED.total_earnings,
					last_settled_at = NOW()`,
				ride.DriverID.Int64, driverEarnings,
			)
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to update driver wallet")
				return
			}
		}

		if err := tx.Commit(); err != nil {
			Error(w, r, http.StatusInternalServerError, "INTERNAL_DATABASE_ERROR", "Failed to commit ride completion transaction")
			return
		}

		var driverIDVal *int64
		if ride.DriverID.Valid {
			did := ride.DriverID.Int64
			driverIDVal = &did
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"rideId":         ride.ID,
			"driverId":       driverIDVal,
			"status":         "completed",
			"fareFinal":      fare,
			"driverEarnings": driverEarnings,
			"platformFee":    platformFee,
			"isDropped":      1,
			"previousStatus": ride.Status,
		}, "Ride completed successfully")
	}
}
