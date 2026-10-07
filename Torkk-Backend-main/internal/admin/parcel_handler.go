package admin

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
)

// extractParcelID parses parcel ID from URL path.
func extractParcelID(r *http.Request) (int, error) {
	idStr := r.PathValue("id")
	if idStr == "" {
		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		for i, part := range parts {
			if (part == "parcel" || part == "parcels") && i+1 < len(parts) {
				idStr = parts[i+1]
				break
			}
		}
	}

	id, err := strconv.Atoi(idStr)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid parcel ID format")
	}
	return id, nil
}

// CancelParcelRequest defines payload for cancelling a parcel.
type CancelParcelRequest struct {
	Reason   string `json:"reason"`
	ActorID  string `json:"actorId"`
}

// UpdateParcelCategoryRequest defines fields for updating a parcel category.
type UpdateParcelCategoryRequest struct {
	MaxWeightKg              *float64 `json:"maxWeightKg"`
	AllowedVehicleTypes      *string  `json:"allowedVehicleTypes"`
	RequiresProofOfDelivery *bool    `json:"requiresProofOfDelivery"`
	RequiresPickupOtp        *bool    `json:"requiresPickupOtp"`
	RequiresDeliveryOtp      *bool    `json:"requiresDeliveryOtp"`
	IsActive                 *bool    `json:"isActive"`
}

// UpdateParcelPricingRequest defines fields for updating parcel pricing rules.
type UpdateParcelPricingRequest struct {
	BaseFare            *float64 `json:"baseFare"`
	BaseDistanceKm      *float64 `json:"baseDistanceKm"`
	PerKmRate           *float64 `json:"perKmRate"`
	BaseWeightKg        *float64 `json:"baseWeightKg"`
	PerKgRate           *float64 `json:"perKgRate"`
	PlatformFee         *float64 `json:"platformFee"`
	WaitingChargePerMin *float64 `json:"waitingChargePerMin"`
	PeakMultiplier      *float64 `json:"peakMultiplier"`
	CancellationFee     *float64 `json:"cancellationFee"`
	ReturnFeePercent    *float64 `json:"returnFeePercent"`
	IsActive            *bool    `json:"isActive"`
}

// CancelParcelHandler cancels a parcel shipment and updates audit status history.
func CancelParcelHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		id, err := extractParcelID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_PARCEL_ID", "Invalid parcel ID format")
			return
		}

		var req CancelParcelRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}

		var prevStatus string
		err = db.QueryRowContext(r.Context(), "SELECT status FROM parcels WHERE id = $1", id).Scan(&prevStatus)
		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "PARCEL_NOT_FOUND", "Parcel not found")
			return
		}

		if prevStatus == "DELIVERED" || prevStatus == "COMPLETED" {
			Error(w, r, http.StatusConflict, "PARCEL_ALREADY_DELIVERED", "Cannot cancel an already delivered parcel")
			return
		}

		res, err := db.ExecContext(r.Context(),
			"UPDATE parcels SET status = 'ADMIN_CANCELLED', updated_at = NOW() WHERE id = $1",
			id,
		)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to cancel parcel")
			return
		}
		rows, _ := res.RowsAffected()
		if rows == 0 {
			Error(w, r, http.StatusNotFound, "PARCEL_NOT_FOUND", "Parcel not found")
			return
		}

		// Insert status history
		_, _ = db.ExecContext(r.Context(), `
			INSERT INTO parcel_status_history (parcel_id, from_status, to_status, actor_type, actor_id, remarks, created_at)
			VALUES ($1, $2, 'ADMIN_CANCELLED', 'admin', $3, $4, NOW())
		`, id, prevStatus, req.ActorID, req.Reason)

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id":     id,
			"status": "ADMIN_CANCELLED",
			"reason": req.Reason,
		}, "Parcel cancelled successfully")
	}
}

// UpdateParcelCategoryHandler updates a parcel category's business rules.
func UpdateParcelCategoryHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut && r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		idStr := parts[len(parts)-1]
		id, err := strconv.Atoi(idStr)
		if err != nil || id <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_CATEGORY_ID", "Invalid category ID format")
			return
		}

		var req UpdateParcelCategoryRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		_, err = db.ExecContext(r.Context(), `
			UPDATE parcel_categories
			SET 
				max_weight_kg = COALESCE($1, max_weight_kg),
				allowed_vehicle_types = COALESCE($2, allowed_vehicle_types),
				requires_proof_of_delivery = COALESCE($3, requires_proof_of_delivery),
				requires_pickup_otp = COALESCE($4, requires_pickup_otp),
				requires_delivery_otp = COALESCE($5, requires_delivery_otp),
				is_active = COALESCE($6, is_active),
				updated_at = NOW()
			WHERE id = $7
		`, req.MaxWeightKg, req.AllowedVehicleTypes, req.RequiresProofOfDelivery, req.RequiresPickupOtp, req.RequiresDeliveryOtp, req.IsActive, id)

		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to update parcel category")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id": id,
		}, "Parcel category updated successfully")
	}
}

// UpdateParcelPricingHandler updates a parcel pricing rule slab.
func UpdateParcelPricingHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut && r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		idStr := parts[len(parts)-1]
		id, err := strconv.Atoi(idStr)
		if err != nil || id <= 0 {
			Error(w, r, http.StatusBadRequest, "INVALID_RULE_ID", "Invalid pricing rule ID format")
			return
		}

		var req UpdateParcelPricingRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		_, err = db.ExecContext(r.Context(), `
			UPDATE parcel_pricing_rules
			SET 
				base_fare = COALESCE($1, base_fare),
				base_distance_km = COALESCE($2, base_distance_km),
				per_km_rate = COALESCE($3, per_km_rate),
				base_weight_kg = COALESCE($4, base_weight_kg),
				per_kg_rate = COALESCE($5, per_kg_rate),
				platform_fee = COALESCE($6, platform_fee),
				waiting_charge_per_min = COALESCE($7, waiting_charge_per_min),
				peak_multiplier = COALESCE($8, peak_multiplier),
				cancellation_fee = COALESCE($9, cancellation_fee),
				return_fee_percent = COALESCE($10, return_fee_percent),
				is_active = COALESCE($11, is_active),
				updated_at = NOW()
			WHERE id = $12
		`, req.BaseFare, req.BaseDistanceKm, req.PerKmRate, req.BaseWeightKg, req.PerKgRate,
			req.PlatformFee, req.WaitingChargePerMin, req.PeakMultiplier, req.CancellationFee,
			req.ReturnFeePercent, req.IsActive, id,
		)

		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to update parcel pricing rule")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id": id,
		}, "Parcel pricing rule updated successfully")
	}
}
