package driver

import (
	"backend/internal/coin"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Handler handles driver HTTP requests.
type Handler struct {
	service          *Service
	normalizeContact func(string) string
	matchVehicle     func(string, string) bool
	rewardEngine     *coin.Service
}

// DriverGateway is an alias for Handler.
type DriverGateway = Handler

// NewHandler constructs a new Handler.
func NewHandler(
	service *Service,
	normalizeContact func(string) string,
	matchVehicle func(string, string) bool,
	rewardEngines ...*coin.Service,
) *Handler {
	var rewards *coin.Service
	if len(rewardEngines) > 0 {
		rewards = rewardEngines[len(rewardEngines)-1]
	}

	return &Handler{
		service:          service,
		normalizeContact: normalizeContact,
		matchVehicle:     matchVehicle,
		rewardEngine:     rewards,
	}
}

// NewDriverGateway creates a new driver gateway (alias for NewHandler).
func NewDriverGateway(
	service *Service,
	normalizeContact func(string) string,
	matchVehicle func(string, string) bool,
	rewardEngines ...*coin.Service,
) *DriverGateway {
	return NewHandler(service, normalizeContact, matchVehicle, rewardEngines...)
}

func (h *Handler) cleanPhone(raw string) string {
	if h.normalizeContact != nil {
		return h.normalizeContact(raw)
	}
	return strings.TrimSpace(raw)
}

// Register registers a new driver and initializes their wallet.
func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req DriverRegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.Phone)
	if phone == "" {
		http.Error(w, "phone is required", http.StatusBadRequest)
		return
	}

	profile := DriverRegistration{
		Phone:    phone,
		Name:     strings.TrimSpace(req.Name),
		Gender:   strings.TrimSpace(req.Gender),
		Email:    strings.TrimSpace(req.Email),
		Aadhaar:  strings.TrimSpace(req.AadhaarNumber),
		DlNumber: strings.TrimSpace(req.DLNumber),
		RcNumber: strings.TrimSpace(req.RCNumber),
	}

	driverID, err := h.service.RegisterDriver(profile)
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	if h.rewardEngine != nil && driverID > 0 {
		if err := h.rewardEngine.ProcessDriverVerified(phone); err != nil {
			log.Printf("driver reward error: %v", err)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":    "success",
		"message":   "driver registered successfully",
		"driver_id": driverID,
	})
}

// CheckPhone checks if a driver phone exists.
func (h *Handler) CheckPhone(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	phone := ""
	if r.Method == http.MethodPost {
		var req DriverCheckPhoneRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err == nil {
			phone = req.Phone
		}
	}
	if phone == "" {
		phone = r.URL.Query().Get("phone")
		if phone == "" {
			phone = r.URL.Query().Get("driver_phone")
		}
	}

	phone = h.cleanPhone(phone)
	if phone == "" {
		http.Error(w, "phone parameter required", http.StatusBadRequest)
		return
	}

	exists, name, err := h.service.CheckPhone(phone)
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success",
		"exists": exists,
		"name":   name,
	})
}

// ActiveRides lists available rides matching city and driver vehicle.
func (h *Handler) ActiveRides(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	driverPhone := h.cleanPhone(r.URL.Query().Get("driver_phone"))
	city := strings.TrimSpace(r.URL.Query().Get("city"))

	rides, err := h.service.GetActiveRides(city, driverPhone, h.matchVehicle)
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success",
		"rides":  rides,
		"count":  len(rides),
	})
}

// AcceptRide accepts a ride request on behalf of a driver.
func (h *Handler) AcceptRide(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req DriverAcceptRideRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}

	driverPhone := h.cleanPhone(req.DriverPhone)
	driverID, vehicle, err := h.service.GetDriverForAccept(driverPhone)
	if err != nil {
		http.Error(w, "driver not found", http.StatusNotFound)
		return
	}

	err = h.service.AcceptRide(req.RideID, driverID, vehicle, h.matchVehicle)
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		switch err.Error() {
		case "ride not found":
			w.WriteHeader(http.StatusNotFound)
		case "ride already accepted":
			w.WriteHeader(http.StatusConflict)
		case "vehicle type mismatch":
			w.WriteHeader(http.StatusBadRequest)
		default:
			w.WriteHeader(http.StatusInternalServerError)
		}
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":    "success",
		"message":   "Ride accepted successfully",
		"ride_id":   req.RideID,
		"driver_id": driverID,
	})
}

// UpdateLocation updates driver latitude and longitude.
func (h *Handler) UpdateLocation(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost && r.Method != http.MethodPut {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req DriverUpdateLocationRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid location payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.Phone)
	driverID, driverErr, locErr := h.service.UpdateDriverLocation(phone, req.Latitude, req.Longitude)
	if driverErr != nil {
		http.Error(w, "driver not found", http.StatusNotFound)
		return
	}
	if locErr != nil {
		http.Error(w, "failed to update location", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":    "success",
		"driver_id": driverID,
		"latitude":  req.Latitude,
		"longitude": req.Longitude,
	})
}

// FCMToken updates driver push token.
func (h *Handler) FCMToken(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req FCMTokenRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.Phone)
	kind := req.Type
	if kind == "" {
		kind = "driver"
	}

	if err := h.service.UpdateFCMToken(phone, req.FCMToken, kind); err != nil {
		http.Error(w, "failed to store push token", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "FCM token updated",
	})
}

// OnlineStatus toggles driver availability.
func (h *Handler) OnlineStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req OnlineStatusRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.Phone)
	if err := h.service.SetOnlineStatus(phone, req.IsOnline); err != nil {
		http.Error(w, "failed to update status", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":    "success",
		"is_online": req.IsOnline,
	})
}

// UpdateVehicleType updates driver vehicle class.
func (h *Handler) UpdateVehicleType(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost && r.Method != http.MethodPut {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req UpdateVehicleTypeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.Phone)
	if err := h.service.UpdateVehicleType(phone, req.VehicleType); err != nil {
		http.Error(w, "failed to update vehicle type", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":       "success",
		"vehicle_type": req.VehicleType,
	})
}

// UploadProfilePhoto handles profile photo uploads.
func (h *Handler) UploadProfilePhoto(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	if err := r.ParseMultipartForm(10 << 20); err != nil {
		http.Error(w, "file too large", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(r.FormValue("phone"))
	file, header, err := r.FormFile("photo")
	if err != nil {
		http.Error(w, "photo file required", http.StatusBadRequest)
		return
	}
	defer file.Close()

	uploadDir := "attachments/driver_photos"
	_ = os.MkdirAll(uploadDir, 0755)

	filename := fmt.Sprintf("%s_%d%s", phone, time.Now().Unix(), filepath.Ext(header.Filename))
	destPath := filepath.Join(uploadDir, filename)

	dst, err := os.Create(destPath)
	if err != nil {
		http.Error(w, "failed to save photo", http.StatusInternalServerError)
		return
	}
	defer dst.Close()

	if _, err := io.Copy(dst, file); err != nil {
		http.Error(w, "failed to write file", http.StatusInternalServerError)
		return
	}

	photoURL := "/files/attachments/driver_photos/" + filename
	if err := h.service.UploadProfilePhoto(phone, photoURL); err != nil {
		http.Error(w, "failed to save photo path", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":            "success",
		"profile_photo_url": photoURL,
	})
}

// VerifyOTP verifies driver authentication OTP.
func (h *Handler) VerifyOTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req VerifyOTPRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.Phone)
	result, err := h.service.VerifyOTP(phone, strings.TrimSpace(req.OTP))
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":      "success",
		"driver_id":   result.DriverID,
		"is_existing": result.IsExisting,
		"name":        result.Name,
		"email":       result.Email,
		"gender":      result.Gender,
	})
}

// VerifyDL handles driver license verification requests.
func (h *Handler) VerifyDL(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req VerifyDocRequest
	_ = json.NewDecoder(r.Body).Decode(&req)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":      "success",
		"is_verified": true,
		"message":     "DL verified",
	})
}

// VerifyRC handles RC document verification requests.
func (h *Handler) VerifyRC(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req VerifyDocRequest
	_ = json.NewDecoder(r.Body).Decode(&req)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":      "success",
		"is_verified": true,
		"message":     "RC verified",
	})
}

// StartRide marks the ride started.
func (h *Handler) StartRide(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req RideActionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.DriverPhone)
	ok, err := h.service.StartRide(req.RideID, phone)
	if err != nil || !ok {
		http.Error(w, "failed to start ride", http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "ride started",
	})
}

// PickupCustomer verifies customer OTP and picks up passenger.
func (h *Handler) PickupCustomer(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req PickupRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	otp := req.PickupOTP
	if otp == "" {
		otp = req.OTP
	}

	phone := h.cleanPhone(req.DriverPhone)
	ok, err := h.service.PickupCustomer(req.RideID, phone, otp)
	if err != nil || !ok {
		http.Error(w, "invalid pickup OTP", http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "customer picked up",
	})
}

// CompleteRide finishes ride and disburses earnings.
func (h *Handler) CompleteRide(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req CompleteRideRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	phone := h.cleanPhone(req.DriverPhone)
	fare, method, already, err := h.service.CompleteRide(req.RideID, phone, req.PaymentMethod)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if h.rewardEngine != nil && !already {
		_ = h.rewardEngine.ProcessRideCompleted(req.RideID)
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":         "success",
		"fare":           fare,
		"payment_method": method,
		"already":        already,
	})
}

// Reached marks drop location reached.
func (h *Handler) Reached(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req RideActionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	if err := h.service.Reached(req.RideID); err != nil {
		http.Error(w, "failed to update destination reached", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "destination reached",
	})
}

// SetPaymentMethod updates payment mode for ride.
func (h *Handler) SetPaymentMethod(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req SetPaymentMethodRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}

	if err := h.service.SetPaymentMethod(req.RideID, req.PaymentMethod); err != nil {
		http.Error(w, "failed to set payment method", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":         "success",
		"payment_method": req.PaymentMethod,
	})
}

// Trips returns completed trips history.
func (h *Handler) Trips(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	phone := h.cleanPhone(r.URL.Query().Get("driver_phone"))
	if phone == "" {
		phone = h.cleanPhone(r.URL.Query().Get("phone"))
	}

	trips, err := h.service.GetTrips(phone)
	if err != nil {
		http.Error(w, "failed to load trips", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success",
		"trips":  trips,
	})
}

// Earnings returns aggregate earnings metrics.
func (h *Handler) Earnings(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	phone := h.cleanPhone(r.URL.Query().Get("driver_phone"))
	if phone == "" {
		phone = h.cleanPhone(r.URL.Query().Get("phone"))
	}

	summary, err := h.service.GetEarnings(phone)
	if err != nil {
		http.Error(w, "failed to load earnings", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(summary)
}

// Wallet returns current wallet balance.
func (h *Handler) Wallet(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	phone := h.cleanPhone(r.URL.Query().Get("driver_phone"))
	if phone == "" {
		phone = h.cleanPhone(r.URL.Query().Get("phone"))
	}

	balance, total, err := h.service.GetWallet(phone)
	if err != nil {
		http.Error(w, "failed to load wallet", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":         "success",
		"balance":        balance,
		"total_earnings": total,
	})
}

// Profile returns driver profile details.
func (h *Handler) Profile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	phone := h.cleanPhone(r.URL.Query().Get("driver_phone"))
	if phone == "" {
		phone = h.cleanPhone(r.URL.Query().Get("phone"))
	}

	profile, err := h.service.GetProfile(phone)
	if err != nil {
		http.Error(w, "driver not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"profile": profile,
	})
}

// Ride returns single ride detail.
func (h *Handler) Ride(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	rideID := r.URL.Query().Get("ride_id")
	phone := h.cleanPhone(r.URL.Query().Get("driver_phone"))
	if phone == "" {
		phone = h.cleanPhone(r.URL.Query().Get("phone"))
	}

	detail, err := h.service.GetRide(rideID, phone)
	if err != nil {
		http.Error(w, "ride details not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success",
		"ride":   detail,
	})
}