package ride

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
)

// Handler serves HTTP endpoints for ride operations.
type Handler struct {
	service *Service
}

// RideGateway is an alias for backwards compatibility.
type RideGateway = Handler

// NewHandler creates a new ride HTTP Handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// NewGateway is an alias constructor for backwards compatibility.
func NewGateway(service *Service) *RideGateway {
	return NewHandler(service)
}

// Estimate calculates distance and fare for a ride query.
func (h *Handler) Estimate(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req EstimateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid request body",
		})
		return
	}

	distKm, fare := h.service.Estimate(req)

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":      "success",
		"distance_km": distKm,
		"fare":        fare,
		"vehicle":     req.Vehicle,
	})
}

// RideRequest creates a new ride request.
func (h *Handler) RideRequest(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req RideRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Phone) == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid request: phone required",
		})
		return
	}

	result, err := h.service.CreateRide(req)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":     "success",
		"ride_id":    result.RideID,
		"pickup_otp": result.PickupOTP,
		"message":    "Ride requested successfully",
	})
}

// RideMatch triggers matching for an unassigned ride.
func (h *Handler) RideMatch(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req MatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.RideID <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid request: positive ride_id required",
		})
		return
	}

	result, err := h.service.MatchRide(req)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":    "success",
		"driver_id": result.DriverID,
		"message":   "Driver matched successfully",
	})
}

// RideStatus returns current operational state of a ride.
func (h *Handler) RideStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	rideID := r.URL.Query().Get("ride_id")
	if strings.TrimSpace(rideID) == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "ride_id query parameter required",
		})
		return
	}

	res, err := h.service.GetRideStatus(rideID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			w.WriteHeader(http.StatusNotFound)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"status":  "error",
				"message": "Ride not found",
			})
			return
		}
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Failed to fetch ride status",
		})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success",
		"ride":   res,
	})
}

// CancelRide processes customer cancellation.
func (h *Handler) CancelRide(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req RideCancelRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.RideID <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid request: ride_id required",
		})
		return
	}

	status, err := h.service.CancelRide(req)
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "Ride " + status,
	})
}

// RidePayment updates the payment status and transaction details of a ride.
func (h *Handler) RidePayment(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req RidePaymentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.RideID <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid request: ride_id required",
		})
		return
	}

	if err := h.service.UpdateRidePayment(req); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Failed to update ride payment",
		})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "Payment updated successfully",
	})
}
