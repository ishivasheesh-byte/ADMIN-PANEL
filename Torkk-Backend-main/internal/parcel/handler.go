package parcel

import (
	"backend/internal/payment"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
)

// RazorpayOrderCreator creates Razorpay payment orders.
type RazorpayOrderCreator interface {
	CreateRazorpayOrder(
		amount float64,
		receipt string,
	) (*payment.RazorpayOrder, error)
}

// Handler handles parcel HTTP APIs.
type Handler struct {
	service       *Service
	pricingEngine *PricingEngine
	payment       RazorpayOrderCreator
}

// NewHandler constructs a new parcel Handler with proper dependency injection.
func NewHandler(
	service *Service,
	pricingEngine *PricingEngine,
	paymentHandler RazorpayOrderCreator,
) *Handler {
	return &Handler{
		service:       service,
		pricingEngine: pricingEngine,
		payment:       paymentHandler,
	}
}

func parcelIDFromPath(path string) (int, error) {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	for i, part := range parts {
		if part == "parcels" && i+1 < len(parts) {
			return strconv.Atoi(parts[i+1])
		}
	}
	return 0, fmt.Errorf("parcel id not found in path")
}

// EstimateParcel handles POST /api/parcels/estimate
func (h *Handler) EstimateParcel(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	var req EstimateParcelRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid input data")
		return
	}

	fare, err := h.pricingEngine.CalculateFare(req, "", 0, req.CoinsToUse)
	if err != nil {
		if errors.Is(err, ErrInvalidParcelRequest) {
			writeJSONError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeJSONError(w, http.StatusInternalServerError, "failed to calculate parcel fare")
		return
	}

	writeJSON(w, http.StatusOK, FareEstimateResponse{
		Success: true,
		Message: "parcel fare estimated",
		Fare:    fare,
	})
}

// CreateParcel handles POST /api/parcels
func (h *Handler) CreateParcel(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	var req CreateParcelRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid input data")
		return
	}

	phone := strings.TrimSpace(req.Phone)
	if phone == "" {
		phone = strings.TrimSpace(req.PickupContactPhone)
	}
	if phone == "" {
		writeJSONError(w, http.StatusBadRequest, "customer phone is required")
		return
	}

	customerID, err := h.service.GetCustomerIDByPhone(phone)
	if err != nil {
		writeJSONError(w, http.StatusUnauthorized, "customer not registered")
		return
	}

	estimateReq := EstimateParcelRequest{
		PickupLat:    req.PickupLat,
		PickupLng:    req.PickupLng,
		DropLat:      req.DropLat,
		DropLng:      req.DropLng,
		CategoryID:   req.CategoryID,
		Weight:       req.Weight,
		Length:       req.Length,
		Width:        req.Width,
		Height:       req.Height,
		PackageCount: req.PackageCount,
		CoinsToUse:   req.CoinsToUse,
	}

	fare, err := h.pricingEngine.CalculateFare(estimateReq, "", 0, req.CoinsToUse)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, fmt.Sprintf("pricing error: %v", err))
		return
	}

	parcel, err := h.service.CreateParcel(req, customerID, fare)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, fmt.Sprintf("failed to create parcel: %v", err))
		return
	}

	writeJSON(w, http.StatusCreated, ParcelTrackingResponse{
		Success: true,
		Message: "parcel created successfully",
		Parcel:  parcel,
	})
}

// GetParcel handles GET /api/parcels/{id}
func (h *Handler) GetParcel(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	parcelID, err := parcelIDFromPath(r.URL.Path)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid parcel id")
		return
	}

	phone := strings.TrimSpace(r.URL.Query().Get("phone"))
	if phone == "" {
		writeJSONError(w, http.StatusBadRequest, "phone is required")
		return
	}

	customerID, err := h.service.GetCustomerIDByPhone(phone)
	if err != nil {
		writeJSONError(w, http.StatusUnauthorized, "customer not found")
		return
	}

	parcel, err := h.service.GetParcel(parcelID, customerID)
	if err != nil {
		if errors.Is(err, ErrParcelNotFound) {
			writeJSONError(w, http.StatusNotFound, "parcel not found")
			return
		}
		if errors.Is(err, ErrUnauthorizedParcel) {
			writeJSONError(w, http.StatusForbidden, "unauthorized parcel access")
			return
		}
		writeJSONError(w, http.StatusInternalServerError, "failed to fetch parcel")
		return
	}

	writeJSON(w, http.StatusOK, ParcelTrackingResponse{
		Success: true,
		Parcel:  parcel,
	})
}

// GetCustomerParcels handles GET /api/customer/parcels
func (h *Handler) GetCustomerParcels(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	phone := strings.TrimSpace(r.URL.Query().Get("phone"))
	if phone == "" {
		writeJSONError(w, http.StatusBadRequest, "phone is required")
		return
	}

	customerID, err := h.service.GetCustomerIDByPhone(phone)
	if err != nil {
		writeJSONError(w, http.StatusUnauthorized, "customer not found")
		return
	}

	parcels, err := h.service.GetCustomerParcels(customerID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to fetch parcels")
		return
	}

	writeJSON(w, http.StatusOK, ParcelHistoryResponse{
		Success: true,
		Parcels: parcels,
	})
}

// CancelParcel handles POST /api/parcels/{id}/cancel
func (h *Handler) CancelParcel(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	parcelID, err := parcelIDFromPath(r.URL.Path)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid parcel id")
		return
	}

	phone := strings.TrimSpace(r.URL.Query().Get("phone"))
	var req ParcelModifyRequest
	_ = json.NewDecoder(r.Body).Decode(&req)

	if phone == "" {
		writeJSONError(w, http.StatusBadRequest, "phone is required")
		return
	}

	customerID, err := h.service.GetCustomerIDByPhone(phone)
	if err != nil {
		writeJSONError(w, http.StatusUnauthorized, "customer not found")
		return
	}

	if err := h.service.CancelParcel(parcelID, customerID, req.Reason); err != nil {
		writeJSONError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, ParcelOperationResponse{
		Success: true,
		Message: "parcel cancelled successfully",
	})
}

// CreatePaymentOrder handles POST /api/parcels/{id}/payment/create-order
func (h *Handler) CreatePaymentOrder(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	parcelID, err := parcelIDFromPath(r.URL.Path)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid parcel id")
		return
	}

	phone := strings.TrimSpace(r.URL.Query().Get("phone"))
	customerID, err := h.service.GetCustomerIDByPhone(phone)
	if err != nil {
		writeJSONError(w, http.StatusUnauthorized, "customer not found")
		return
	}

	parcel, err := h.service.GetParcel(parcelID, customerID)
	if err != nil {
		writeJSONError(w, http.StatusNotFound, "parcel not found")
		return
	}

	if h.payment == nil {
		writeJSONError(w, http.StatusInternalServerError, "payment system not configured")
		return
	}

	receipt := fmt.Sprintf("parcel_%d", parcel.ID)
	order, err := h.payment.CreateRazorpayOrder(parcel.Fare, receipt)
	if err != nil {
		writeJSONError(w, http.StatusBadGateway, fmt.Sprintf("razorpay error: %v", err))
		return
	}

	_ = h.service.SaveRazorpayOrderID(parcel.ID, order.ID)

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"success":  true,
		"order_id": order.ID,
		"amount":   order.Amount,
		"currency": order.Currency,
	})
}

// VerifyPayment handles POST /api/parcels/{id}/payment/verify
func (h *Handler) VerifyPayment(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	parcelID, err := parcelIDFromPath(r.URL.Path)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid parcel id")
		return
	}

	var req struct {
		RazorpayOrderID   string `json:"razorpay_order_id"`
		RazorpayPaymentID string `json:"razorpay_payment_id"`
		RazorpaySignature string `json:"razorpay_signature"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid payload")
		return
	}

	if err := h.service.repository.VerifyRazorpayPayment(parcelID, req.RazorpayOrderID, req.RazorpayPaymentID); err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to record payment")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"success":        true,
		"message":        "parcel payment verified successfully",
		"parcel_id":      parcelID,
		"payment_status": PaymentStatusPaid,
	})
}

func writeJSON(w http.ResponseWriter, status int, value interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeJSONError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]interface{}{
		"success": false,
		"message": message,
	})
}
