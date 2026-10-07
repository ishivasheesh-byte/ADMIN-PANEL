package admin

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

// AssignSubscriptionRequest defines the input payload for assigning a subscription plan to a driver.
type AssignSubscriptionRequest struct {
	DriverID      int     `json:"driverId"`
	VehicleType   string  `json:"vehicleType"`
	PlanType      string  `json:"planType"` // "daily", "weekly", "monthly"
	Price         float64 `json:"price"`
	PaymentMethod string  `json:"paymentMethod"`
}

// CancelSubscriptionRequest defines the payload for cancelling a driver's subscription.
type CancelSubscriptionRequest struct {
	SubscriptionID string `json:"subscriptionId"`
	DriverID       int    `json:"driverId"`
	Reason         string `json:"reason"`
}

// AssignSubscriptionHandler assigns and activates a subscription for a driver.
func AssignSubscriptionHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req AssignSubscriptionRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.DriverID <= 0 || req.PlanType == "" {
			Error(w, r, http.StatusBadRequest, "INVALID_INPUT", "Driver ID and plan type are required")
			return
		}

		startDate := time.Now().UTC()
		var expiryDate time.Time
		switch req.PlanType {
		case "daily":
			expiryDate = startDate.AddDate(0, 0, 1)
		case "weekly":
			expiryDate = startDate.AddDate(0, 0, 7)
		case "monthly":
			expiryDate = startDate.AddDate(0, 1, 0)
		default:
			expiryDate = startDate.AddDate(0, 0, 1)
		}

		// Cancel any existing active subscriptions for this driver
		_, _ = db.ExecContext(r.Context(),
			"UPDATE driver_subscriptions SET status = 'cancelled', updated_at = NOW() WHERE driver_id = $1 AND status = 'active'",
			fmt.Sprintf("%d", req.DriverID),
		)

		var subID string
		err := db.QueryRowContext(r.Context(), `
			INSERT INTO driver_subscriptions (
				id, driver_id, vehicle_type, plan_type, price, start_date, expiry_date, status, payment_method, created_at, updated_at
			) VALUES (
				gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, 'active', $7, NOW(), NOW()
			) RETURNING id
		`, fmt.Sprintf("%d", req.DriverID), req.VehicleType, req.PlanType, req.Price, startDate, expiryDate, req.PaymentMethod).Scan(&subID)

		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_INSERT_FAILED", fmt.Sprintf("Failed to assign subscription: %v", err))
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id":          subID,
			"driverId":    req.DriverID,
			"vehicleType": req.VehicleType,
			"planType":    req.PlanType,
			"price":       req.Price,
			"startDate":   startDate.Format(time.RFC3339),
			"expiryDate":  expiryDate.Format(time.RFC3339),
			"status":      "active",
		}, "Subscription assigned successfully")
	}
}

// CancelSubscriptionHandler cancels an active subscription for a driver.
func CancelSubscriptionHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req CancelSubscriptionRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		if req.DriverID <= 0 && req.SubscriptionID == "" {
			Error(w, r, http.StatusBadRequest, "INVALID_INPUT", "Driver ID or Subscription ID is required")
			return
		}

		var (
			res sql.Result
			err error
		)
		if req.SubscriptionID != "" {
			res, err = db.ExecContext(r.Context(), `
				UPDATE driver_subscriptions 
				SET status = 'cancelled', updated_at = NOW() 
				WHERE id = $1
			`, req.SubscriptionID)
		} else {
			res, err = db.ExecContext(r.Context(), `
				UPDATE driver_subscriptions 
				SET status = 'cancelled', updated_at = NOW() 
				WHERE driver_id = $1 AND status = 'active'
			`, fmt.Sprintf("%d", req.DriverID))
		}

		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to cancel subscription")
			return
		}
		rows, _ := res.RowsAffected()

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"subscriptionId": req.SubscriptionID,
			"driverId":       req.DriverID,
			"subscriptions":  rows,
			"status":         "cancelled",
		}, "Subscription cancelled successfully")
	}
}
