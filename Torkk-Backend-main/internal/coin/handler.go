package coin

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
)

// Handler serves HTTP endpoints for the Coin and Loyalty system.
type Handler struct {
	service *Service
}

// NewHandler constructs a new Coin Handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// GetAccount handles GET /api/coins/account.
func (h *Handler) GetAccount(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userType := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("user_type")))
	if userType == "" {
		userType = UserTypeCustomer
	}

	userIDStr := r.URL.Query().Get("user_id")
	userID, _ := strconv.Atoi(userIDStr)
	if userID <= 0 {
		// Try resolving by phone if phone is provided
		phone := strings.TrimSpace(r.URL.Query().Get("phone"))
		if phone != "" {
			if userType == UserTypeCustomer {
				userID, _ = h.service.repository.GetCustomerIDByPhone(phone)
			} else {
				userID, _ = h.service.repository.GetDriverIDByPhone(phone)
			}
		}
	}

	if userID <= 0 {
		http.Error(w, "user_id or valid phone is required", http.StatusBadRequest)
		return
	}

	account, level, err := h.service.GetAccount(userType, userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	levelName := "Starter"
	if level != nil {
		levelName = level.Name
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":          "success",
		"balance":         account.Balance,
		"lifetime_earned": account.LifetimeEarned,
		"level": map[string]interface{}{
			"name": levelName,
		},
	})
}

// GetHistory handles GET /api/coins/ledger.
func (h *Handler) GetHistory(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userType := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("user_type")))
	if userType == "" {
		userType = UserTypeCustomer
	}

	userIDStr := r.URL.Query().Get("user_id")
	userID, _ := strconv.Atoi(userIDStr)
	if userID <= 0 {
		phone := strings.TrimSpace(r.URL.Query().Get("phone"))
		if phone != "" {
			if userType == UserTypeCustomer {
				userID, _ = h.service.repository.GetCustomerIDByPhone(phone)
			} else {
				userID, _ = h.service.repository.GetDriverIDByPhone(phone)
			}
		}
	}

	if userID <= 0 {
		http.Error(w, "user_id or valid phone is required", http.StatusBadRequest)
		return
	}

	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 {
		limit = 20
	}

	transactions, err := h.service.GetHistory(userType, userID, limit)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":       "success",
		"transactions": transactions,
	})
}

// Redeem handles POST /api/customer/coins/redeem-reward.
func (h *Handler) Redeem(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		UserType      string `json:"user_type"`
		UserID        int    `json:"user_id"`
		Phone         string `json:"phone"`
		Coins         int    `json:"coins"`
		ReferenceType string `json:"reference_type"`
		ReferenceID   int    `json:"reference_id"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid input data", http.StatusBadRequest)
		return
	}

	userType := strings.ToLower(strings.TrimSpace(req.UserType))
	if userType == "" {
		userType = UserTypeCustomer
	}

	userID := req.UserID
	if userID <= 0 && strings.TrimSpace(req.Phone) != "" {
		userID, _ = h.service.repository.GetCustomerIDByPhone(strings.TrimSpace(req.Phone))
	}

	if userID <= 0 {
		http.Error(w, "user_id or phone is required", http.StatusBadRequest)
		return
	}

	result, err := h.service.RedeemCoins(userType, userID, req.Coins, req.ReferenceType, req.ReferenceID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "Coins redeemed successfully",
		"data":    result,
	})
}

// GetRewards handles GET /api/coins/reward-catalog.
func (h *Handler) GetRewards(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	userType := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("user_type")))
	if userType == "" {
		userType = UserTypeCustomer
	}

	rewards, err := h.service.GetRewards(userType)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"rewards": rewards,
	})
}

// GetMilestones handles GET /api/customer/coins/milestone-progress.
func (h *Handler) GetMilestones(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	userType := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("user_type")))
	if userType == "" {
		userType = UserTypeCustomer
	}

	userID, _ := strconv.Atoi(r.URL.Query().Get("user_id"))

	milestones, err := h.service.GetMilestones(userType, userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":     "success",
		"milestones": milestones,
	})
}

// GetDriverMissions handles GET /api/driver/coins/daily-missions.
func (h *Handler) GetDriverMissions(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	driverID, _ := strconv.Atoi(r.URL.Query().Get("driver_id"))

	missions, err := h.service.GetDriverMissions(driverID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":   "success",
		"missions": missions,
	})
}
