package admin

import (
	"encoding/json"
	"net/http"
	"strings"

	"backend/internal/coin"
)

func CreditCoinsHandler(service *coin.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}
		if service == nil {
			Error(w, r, http.StatusServiceUnavailable, "COINS_UNAVAILABLE", "Coin service is unavailable")
			return
		}
		var request struct {
			Phone       string `json:"phone"`
			UserType    string `json:"user_type"`
			Coins       int    `json:"coins"`
			Type        string `json:"type"`
			Reason      string `json:"reason"`
			AdminNote   string `json:"adminNote"`
			ReferenceID string `json:"reference_id"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_REQUEST", "Invalid JSON body")
			return
		}
		request.Phone = strings.TrimSpace(request.Phone)
		request.UserType = strings.ToLower(strings.TrimSpace(request.UserType))
		request.Reason = strings.TrimSpace(request.Reason)
		request.Type = strings.ToUpper(strings.TrimSpace(request.Type))
		if request.Type == "" {
			request.Type = "CREDIT"
		}
		if request.Type != "CREDIT" && request.Type != "DEBIT" {
			Error(w, r, http.StatusBadRequest, "INVALID_REQUEST", "type must be CREDIT or DEBIT")
			return
		}
		if strings.TrimSpace(request.AdminNote) != "" {
			request.Reason += " | Admin note: " + strings.TrimSpace(request.AdminNote)
		}
		if request.Phone == "" || request.Coins <= 0 || request.Reason == "" {
			Error(w, r, http.StatusBadRequest, "INVALID_REQUEST", "phone, positive coins, and reason are required")
			return
		}
		if len(request.ReferenceID) > 120 {
			Error(w, r, http.StatusBadRequest, "INVALID_REQUEST", "reference_id must be at most 120 characters")
			return
		}
		result, err := service.AdjustByPhone(
			request.UserType,
			request.Phone,
			request.Coins,
			request.Type,
			request.Reason,
			request.ReferenceID,
			r.Header.Get("X-Admin-ID"),
		)
		if err != nil {
			status := http.StatusInternalServerError
			code := "COIN_ADJUSTMENT_FAILED"
			if err == coin.ErrUserNotFound {
				status, code = http.StatusNotFound, "USER_NOT_FOUND"
			} else if err == coin.ErrAmbiguousUser {
				status, code = http.StatusBadRequest, "USER_TYPE_REQUIRED"
			} else if err == coin.ErrInvalidUserType || err == coin.ErrInvalidCoinsAmount {
				status, code = http.StatusBadRequest, "INVALID_REQUEST"
			} else if err == coin.ErrInsufficientCoinBalance {
				status, code = http.StatusConflict, "INSUFFICIENT_COIN_BALANCE"
			} else if err == coin.ErrInactiveCoinAccount {
				status, code = http.StatusConflict, "COIN_ACCOUNT_INACTIVE"
			}
			Error(w, r, status, code, err.Error())
			return
		}
		JSON(w, r, http.StatusCreated, result, "Coins adjusted successfully")
	}
}
