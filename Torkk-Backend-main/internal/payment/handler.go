package payment

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"
)

// Handler handles payment order creation and verification.
type Handler struct {
	db                *sql.DB
	razorpayKeyID     string
	razorpayKeySecret string
	httpClient        *http.Client
}

// NewHandler constructs a new payment handler.
func NewHandler(
	db *sql.DB,
	razorpayKeyID string,
	razorpayKeySecret string,
) *Handler {
	return &Handler{
		db:                db,
		razorpayKeyID:     razorpayKeyID,
		razorpayKeySecret: razorpayKeySecret,
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
	}
}

// CreateOrder handles POST /api/payments/create-order for rides.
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
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.RideID <= 0 || req.Amount <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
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
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Ride not found",
		})
		return
	}

	if h.razorpayKeyID == "" || h.razorpayKeySecret == "" {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Payments are not configured",
		})
		return
	}

	receipt := fmt.Sprintf("ride_%d_%d", req.RideID, time.Now().Unix())
	rzpOrder, err := h.CreateRazorpayOrder(req.Amount, receipt)
	if err != nil {
		log.Printf("Razorpay order creation error: %v", err)
		w.WriteHeader(http.StatusBadGateway)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "error",
			"message": "Failed to create order with Razorpay",
		})
		return
	}

	log.Printf("Payment: Created Razorpay order %s for ride %d", rzpOrder.ID, req.RideID)

	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":        "success",
		"order_id":      rzpOrder.ID,
		"amount_paise":  rzpOrder.Amount,
		"amount_rupees": req.Amount,
		"currency":      rzpOrder.Currency,
		"key":           h.razorpayKeyID,
	})
}

// CreateRazorpayOrder calls Razorpay API directly to create an order.
func (h *Handler) CreateRazorpayOrder(amount float64, receipt string) (*RazorpayOrder, error) {
	if h.razorpayKeyID == "" || h.razorpayKeySecret == "" {
		return nil, fmt.Errorf("payments are not configured")
	}

	amountPaise := int64(amount * 100)
	orderBody, _ := json.Marshal(map[string]interface{}{
		"amount":   amountPaise,
		"currency": "INR",
		"receipt":  receipt,
	})

	httpReq, err := http.NewRequest(
		http.MethodPost,
		"https://api.razorpay.com/v1/orders",
		bytes.NewReader(orderBody),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to build order request: %w", err)
	}

	httpReq.SetBasicAuth(h.razorpayKeyID, h.razorpayKeySecret)
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := h.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("failed to reach Razorpay: %w", err)
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		return nil, fmt.Errorf("razorpay error (%d): %s", resp.StatusCode, string(respBody))
	}

	var rzpOrder RazorpayOrder
	if err := json.Unmarshal(respBody, &rzpOrder); err != nil {
		return nil, fmt.Errorf("failed to parse razorpay order response: %w", err)
	}

	return &rzpOrder, nil
}

// VerifyPaymentSignature verifies HMAC SHA256 signature from Razorpay.
func (h *Handler) VerifyPaymentSignature(orderID, paymentID, signature string) bool {
	if h.razorpayKeySecret == "" {
		return false
	}

	message := orderID + "|" + paymentID
	mac := hmac.New(sha256.New, []byte(h.razorpayKeySecret))
	mac.Write([]byte(message))
	expectedMAC := mac.Sum(nil)
	expectedSignature := hex.EncodeToString(expectedMAC)

	return hmac.Equal([]byte(strings.ToLower(signature)), []byte(strings.ToLower(expectedSignature)))
}

// CreateRefund initiates a refund with Razorpay.
func (h *Handler) CreateRefund(paymentID string, amount float64, reason string) error {
	if h.razorpayKeyID == "" || h.razorpayKeySecret == "" {
		return fmt.Errorf("payments are not configured")
	}

	amountPaise := int64(amount * 100)
	body, _ := json.Marshal(map[string]interface{}{
		"amount": amountPaise,
		"notes": map[string]string{
			"reason": reason,
		},
	})

	url := fmt.Sprintf("https://api.razorpay.com/v1/payments/%s/refund", paymentID)
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return err
	}

	req.SetBasicAuth(h.razorpayKeyID, h.razorpayKeySecret)
	req.Header.Set("Content-Type", "application/json")

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		respBody, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("refund rejected (%d): %s", resp.StatusCode, string(respBody))
	}

	return nil
}