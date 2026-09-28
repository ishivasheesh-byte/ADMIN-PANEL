package payment

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"time"
)

type Handler struct {
	db                *sql.DB
	razorpayKeyID     string
	razorpayKeySecret string
}

func NewHandler(
	db *sql.DB,
	razorpayKeyID string,
	razorpayKeySecret string,
) *Handler {
	return &Handler{
		db:                db,
		razorpayKeyID:     razorpayKeyID,
		razorpayKeySecret: razorpayKeySecret,
	}
}

// POST /api/payments/create-order
// Returns order info so Flutter can open Razorpay for a ride payment.
func (h *Handler) CreateOrder(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")

	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req PaymentCreateOrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.RideID == 0 || req.Amount <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid request: ride_id and amount required",
		})
		return
	}

	var rideExists int
	err := h.db.QueryRow(
		"SELECT id FROM rides WHERE id = $1",
		req.RideID,
	).Scan(&rideExists)

	if err != nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Ride not found",
		})
		return
	}

	if h.razorpayKeyID == "" || h.razorpayKeySecret == "" {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Payments are not configured",
		})
		return
	}

	amountPaise := int64(req.Amount * 100)

	orderBody, _ := json.Marshal(map[string]interface{}{
		"amount":   amountPaise,
		"currency": "INR",
		"receipt":  fmt.Sprintf("ride_%d_%d", req.RideID, time.Now().Unix()),
	})

	httpReq, err := http.NewRequest(
		"POST",
		"https://api.razorpay.com/v1/orders",
		bytes.NewReader(orderBody),
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Failed to build order request",
		})
		return
	}

	httpReq.SetBasicAuth(h.razorpayKeyID, h.razorpayKeySecret)
	httpReq.Header.Set("Content-Type", "application/json")

	client := &http.Client{
		Timeout: 10 * time.Second,
	}

	resp, err := client.Do(httpReq)
	if err != nil {
		log.Printf("Razorpay order creation error: %v", err)
		w.WriteHeader(http.StatusBadGateway)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Failed to reach Razorpay",
		})
		return
	}

	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		log.Printf(
			"Razorpay order creation failed (status %d): %s",
			resp.StatusCode,
			string(respBody),
		)

		w.WriteHeader(http.StatusBadGateway)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Razorpay rejected the order request",
		})
		return
	}

	var rzpOrder struct {
		ID       string `json:"id"`
		Amount   int64  `json:"amount"`
		Currency string `json:"currency"`
	}

	if err := json.Unmarshal(respBody, &rzpOrder); err != nil {
		log.Printf(
			"Razorpay order response parse error: %v | body=%s",
			err,
			string(respBody),
		)

		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Invalid response from Razorpay",
		})
		return
	}

	log.Printf(
		"Payment: Created Razorpay order for ride %d",
		req.RideID,
	)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":        "success",
		"order_id":      rzpOrder.ID,
		"amount_paise":  rzpOrder.Amount,
		"amount_rupees": req.Amount,
		"currency":      rzpOrder.Currency,
		"key":           h.razorpayKeyID,
	})
}