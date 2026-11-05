package coin

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"backend/internal/middleware"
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
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		userType, userID = claims.UserType, claims.UserID
	}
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
	earned := account.LifetimeEarned
	if minimumEarned := account.Balance + account.LifetimeRedeemed; earned < minimumEarned {
		earned = minimumEarned
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":            "success",
		"balance":           account.Balance,
		"lifetime_earned":   earned,
		"lifetime_redeemed": account.LifetimeRedeemed,
		"data": map[string]interface{}{
			"coins":    account.Balance,
			"earned":   earned,
			"redeemed": account.LifetimeRedeemed,
			"tier":     levelName,
		},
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
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		userType, userID = claims.UserType, claims.UserID
	}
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
	if limit > 100 {
		limit = 100
	}
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	if page <= 0 {
		page = 1
	}
	if page > 10000 {
		page = 10000
	}

	transactions, err := h.service.GetHistoryPage(userType, userID, limit, (page-1)*limit)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	data := make([]map[string]interface{}, 0, len(transactions))
	for _, transaction := range transactions {
		isCredit := transaction.TransactionType == "credit"
		kind := "spent"
		if isCredit {
			kind = "received"
		}
		data = append(data, map[string]interface{}{
			"id":        transaction.ID,
			"title":     transaction.Reason,
			"amount":    transaction.Amount,
			"kind":      kind,
			"is_credit": isCredit,
			"at":        transaction.CreatedAt,
		})
	}
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success", "data": data, "transactions": transactions,
		"page": page, "limit": limit,
	})
}

func (h *Handler) resolveScratchUser(userType, phone string, userID int) (string, int, error) {
	userType = strings.ToLower(strings.TrimSpace(userType))
	if userType == "" {
		userType = UserTypeCustomer
	}
	if userType != UserTypeCustomer && userType != UserTypeDriver {
		return "", 0, ErrInvalidUserType
	}
	if userID <= 0 && strings.TrimSpace(phone) != "" {
		var err error
		if userType == UserTypeDriver {
			userID, err = h.service.repository.GetDriverIDByPhone(strings.TrimSpace(phone))
		} else {
			userID, err = h.service.repository.GetCustomerIDByPhone(strings.TrimSpace(phone))
		}
		if err != nil {
			return "", 0, err
		}
	}
	if userID <= 0 {
		return "", 0, ErrInvalidUserID
	}
	return userType, userID, nil
}

// GetAvailableScratchCard returns the next unclaimed campaign card for a customer or driver.
func (h *Handler) GetAvailableScratchCard(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	userType, userID, err := h.resolveScratchUser(r.URL.Query().Get("user_type"), r.URL.Query().Get("phone"), parseInt(r.URL.Query().Get("user_id")))
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		userType, userID, err = claims.UserType, claims.UserID, nil
	}
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": err.Error()})
		return
	}
	card, err := h.service.GetAvailableScratchCard(userType, userID)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Unable to load scratch cards."})
		return
	}
	if card == nil {
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "success", "data": map[string]interface{}{
			"has_card": false, "message": "No scratch card available right now. Complete rides or check back later!",
		}})
		return
	}
	json.NewEncoder(w).Encode(map[string]interface{}{"status": "success", "data": map[string]interface{}{"has_card": true, "card": card}})
}

// ClaimScratchCard atomically marks a card claimed and credits the shared coin ledger.
func (h *Handler) ClaimScratchCard(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		UserType string `json:"user_type"`
		UserID   int    `json:"user_id"`
		Phone    string `json:"phone"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil && !errors.Is(err, io.EOF) {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid input data."})
		return
	}
	userType, userID, err := h.resolveScratchUser(req.UserType, req.Phone, req.UserID)
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		userType, userID, err = claims.UserType, claims.UserID, nil
	}
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": err.Error()})
		return
	}
	result, err := h.service.ClaimScratchCard(userType, userID, r.PathValue("id"))
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, ErrScratchCardNotFound) {
			status = http.StatusNotFound
		} else if errors.Is(err, ErrScratchCardClaimed) {
			status = http.StatusBadRequest
		} else if errors.Is(err, ErrInvalidUserType) || errors.Is(err, ErrInvalidUserID) {
			status = http.StatusBadRequest
		}
		w.WriteHeader(status)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": err.Error()})
		return
	}
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success", "message": "Scratch card reward credited successfully", "data": result,
	})
}

func parseInt(value string) int {
	parsed, _ := strconv.Atoi(value)
	return parsed
}

// Redeem handles POST /api/customer/coins/redeem-reward.
func (h *Handler) Redeem(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		UserType      string          `json:"user_type"`
		UserID        int             `json:"user_id"`
		Phone         string          `json:"phone"`
		Coins         int             `json:"coins"`
		RewardID      string          `json:"reward_id"`
		ReferenceType string          `json:"reference_type"`
		ReferenceID   json.RawMessage `json:"reference_id"`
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
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		userType, userID = claims.UserType, claims.UserID
	}
	if userID <= 0 && strings.TrimSpace(req.Phone) != "" {
		if userType == UserTypeDriver {
			userID, _ = h.service.repository.GetDriverIDByPhone(strings.TrimSpace(req.Phone))
		} else {
			userID, _ = h.service.repository.GetCustomerIDByPhone(strings.TrimSpace(req.Phone))
		}
	}

	if userID <= 0 {
		http.Error(w, "user_id or phone is required", http.StatusBadRequest)
		return
	}

	if strings.TrimSpace(req.RewardID) != "" {
		idempotencyKey := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
		var referenceValue string
		if len(req.ReferenceID) > 0 {
			if json.Unmarshal(req.ReferenceID, &referenceValue) != nil {
				referenceValue = strings.Trim(string(req.ReferenceID), `"`)
			}
		}
		if idempotencyKey == "" {
			idempotencyKey = referenceValue
		}
		result, err := h.service.RedeemReward(userType, userID, req.RewardID, req.Coins, idempotencyKey)
		if err != nil {
			status := http.StatusBadRequest
			if errors.Is(err, ErrRewardNotFound) {
				status = http.StatusNotFound
			}
			if errors.Is(err, ErrInsufficientCoinBalance) || errors.Is(err, ErrRewardUnavailable) || errors.Is(err, ErrInactiveCoinAccount) {
				status = http.StatusConflict
			}
			w.WriteHeader(status)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": err.Error()})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "success", "message": "Coins redeemed successfully", "data": map[string]interface{}{"coins_spent": result.CoinsUsed, "remaining_coins": result.NewBalance, "voucher_code": result.VoucherCode, "transaction_id": result.TransactionID}})
		return
	}
	referenceID := 0
	if len(req.ReferenceID) > 0 {
		_ = json.Unmarshal(req.ReferenceID, &referenceID)
	}
	result, err := h.service.RedeemCoins(userType, userID, req.Coins, req.ReferenceType, referenceID)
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
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		userType = claims.UserType
	}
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
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		userType, userID = claims.UserType, claims.UserID
	}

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
	if claims, ok := middleware.UserClaimsFromContext(r.Context()); ok {
		if claims.UserType != UserTypeDriver {
			w.WriteHeader(http.StatusForbidden)
			json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Driver account required."})
			return
		}
		driverID = claims.UserID
	}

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
