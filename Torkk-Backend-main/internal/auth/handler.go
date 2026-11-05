package auth

import (
	"encoding/json"
	"net/http"
	"strings"

	"backend/internal/coin"
)

// AuthHandler serves HTTP endpoints for user authentication and onboarding.
type AuthHandler struct {
	processor   *Service
	coinService *coin.Service
}

// Handler is an alias for AuthHandler for backwards compatibility.
type Handler = AuthHandler

// NewAuthHandler constructs a new AuthHandler.
func NewAuthHandler(processor *Service, coinServices ...*coin.Service) *AuthHandler {
	var coins *coin.Service
	if len(coinServices) > 0 {
		coins = coinServices[0]
	}

	return &AuthHandler{
		processor:   processor,
		coinService: coins,
	}
}

// NewHandler is an alias constructor for backwards compatibility.
func NewHandler(processor *Service, coinServices ...*coin.Service) *Handler {
	return NewAuthHandler(processor, coinServices...)
}

// CheckPhone handles POST /api/auth/check-phone.
func (h *AuthHandler) CheckPhone(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req CheckPhoneRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid input data",
		})
		return
	}

	req.Phone = strings.TrimSpace(req.Phone)
	if req.Phone == "" {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid input data: phone is required",
		})
		return
	}

	result := h.processor.CheckPhone(req)

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "ok",
		"exists":  result.Exists,
		"gender":  result.Gender,
		"message": "Phone check completed",
	})
}

// CheckContact is an alias for CheckPhone.
func (h *AuthHandler) CheckContact(w http.ResponseWriter, r *http.Request) {
	h.CheckPhone(w, r)
}

// Register handles POST /api/auth/register.
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid input data",
		})
		return
	}

	req.Phone = strings.TrimSpace(req.Phone)
	if req.Phone == "" {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid input data: phone is required",
		})
		return
	}

	if err := h.processor.Register(req); err != nil {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	coins := 0
	userID := 0
	phone := h.processor.NormalizePhone(req.Phone)
	if h.coinService != nil {
		if err := h.coinService.ProcessProfileCompleted(phone); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"status": "error", "message": "Registration saved, but welcome coins could not be credited. Please retry.",
			})
			return
		}
		account, _, err := h.coinService.GetAccountByPhone(coin.UserTypeCustomer, phone)
		if err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Registration saved, but the coin balance could not be loaded. Please retry."})
			return
		}
		coins = account.Balance
		userID = account.UserID
	}
	token, err := h.processor.IssueToken(phone, coin.UserTypeCustomer)
	if err != nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Registration completed, but access token could not be issued."})
		return
	}
	if userID == 0 {
		userID, err = h.processor.GetUserIDByPhone(phone)
		if err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Registration completed, but user details could not be loaded."})
			return
		}
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "Registration completed",
		"coins":   coins,
		"token":   token,
		"user":    map[string]interface{}{"id": userID, "phone": phone, "coins": coins},
	})
}

// CreateAccount is an alias for Register.
func (h *AuthHandler) CreateAccount(w http.ResponseWriter, r *http.Request) {
	h.Register(w, r)
}

// SendOTP handles POST /api/auth/send-otp and /api/auth/request-otp.
func (h *AuthHandler) SendOTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req OTPRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid input data",
		})
		return
	}

	req.Phone = strings.TrimSpace(req.Phone)
	if req.Phone == "" {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid input data: phone is required",
		})
		return
	}

	if err := h.processor.SendOTP(req); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "ok",
		"message": "OTP sent successfully",
	})
}

// RequestCode is an alias for SendOTP.
func (h *AuthHandler) RequestCode(w http.ResponseWriter, r *http.Request) {
	h.SendOTP(w, r)
}

// VerifyOTP handles POST /api/auth/verify-otp and /api/auth/confirm-otp.
func (h *AuthHandler) VerifyOTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req VerifyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid input data",
		})
		return
	}

	req.Phone = strings.TrimSpace(req.Phone)
	req.Code = strings.TrimSpace(req.Code)
	if req.Phone == "" || req.Code == "" {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "OTP validation failed: phone and code are required",
		})
		return
	}

	resp, valid := h.processor.VerifyOTP(req)
	if !valid {
		w.WriteHeader(http.StatusUnprocessableEntity)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "OTP validation failed: " + resp.Message,
		})
		return
	}
	coins := 0
	userID := 0
	phone := h.processor.NormalizePhone(req.Phone)
	if h.coinService != nil {
		if !resp.IsExisting {
			if err := h.coinService.ProcessProfileCompleted(phone); err != nil {
				w.WriteHeader(http.StatusServiceUnavailable)
				json.NewEncoder(w).Encode(map[string]interface{}{
					"status": "error", "message": "OTP verified, but welcome coins could not be credited. Please retry.",
				})
				return
			}
		}
		account, _, err := h.coinService.GetAccountByPhone(coin.UserTypeCustomer, phone)
		if err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "OTP verified, but the coin balance could not be loaded. Please retry."})
			return
		}
		coins = account.Balance
		userID = account.UserID
	}
	if userID == 0 {
		var err error
		userID, err = h.processor.GetUserIDByPhone(phone)
		if err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "OTP verified, but user details could not be loaded."})
			return
		}
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":           "success",
		"message":          "OTP verified successfully",
		"token":            resp.Token,
		"is_existing_user": resp.IsExisting,
		"name":             resp.Name,
		"email":            resp.Email,
		"gender":           resp.Gender,
		"coins":            coins,
		"user":             map[string]interface{}{"id": userID, "phone": phone, "coins": coins},
	})
}

// ConfirmCode is an alias for VerifyOTP.
func (h *AuthHandler) ConfirmCode(w http.ResponseWriter, r *http.Request) {
	h.VerifyOTP(w, r)
}

// VerifyAadhaar handles POST /api/kyc/aadhaar/verify.
func (h *AuthHandler) VerifyAadhaar(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AadhaarVerifyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid input data", http.StatusBadRequest)
		return
	}

	resp, err := h.processor.VerifyAadhaar(req)
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(resp)
}

// ReconcileIdentity is an alias for VerifyAadhaar.
func (h *AuthHandler) ReconcileIdentity(w http.ResponseWriter, r *http.Request) {
	h.VerifyAadhaar(w, r)
}

// EnableBiometric handles POST /api/auth/biometric/enable.
func (h *AuthHandler) EnableBiometric(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req EnableBiometricRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid input data", http.StatusBadRequest)
		return
	}

	success, err := h.processor.EnableBiometric(req)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": err.Error(),
		})
		return
	}

	if !success {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "User not found",
		})
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "ok",
		"message": "Biometric authentication enabled",
	})
}

// ConfigureBiometric is an alias for EnableBiometric.
func (h *AuthHandler) ConfigureBiometric(w http.ResponseWriter, r *http.Request) {
	h.EnableBiometric(w, r)
}
