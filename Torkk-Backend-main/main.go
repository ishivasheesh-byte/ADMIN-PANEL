// @title Torkk Backend API
// @version 1.0
// @description REST API for Torkk customer, driver, payments, wallet, KYC, and admin operations. Admin routes require Authorization: Bearer <GO_SERVICE_TOKEN> and X-Service-Name: admin-backend.
// @host localhost:8080
// @BasePath /
// @securityDefinitions.apikey AdminServiceAuth
// @in header
// @name Authorization
// @securityDefinitions.apikey AdminServiceName
// @in header
// @name X-Service-Name
package main

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math/rand"
	"mime/multipart"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"backend/internal/admin"
	"backend/internal/auth"
	"backend/internal/coin"
	"backend/internal/config"
	"backend/internal/customer"
	"backend/internal/database"
	"backend/internal/driver"
	"backend/internal/locationnotify"
	"backend/internal/middleware"
	"backend/internal/payment"
	"backend/internal/ride"
	"backend/internal/server/routes"
	"backend/internal/support"

	_ "backend/docs"

	"github.com/joho/godotenv"
	_ "github.com/lib/pq"
)

var db *sql.DB
var cfg *config.Config

var runtimeLedger = struct {
	mu       sync.Mutex
	revision int64
	lastTrip int
	lastUser string
	flags    map[string]bool
}{
	flags: make(map[string]bool),
}

var (
	razorpayKeyID     string
	razorpayKeySecret string
)
var (
	surepassAPIKey  string
	surepassBaseURL string
)

type OTPRequest = auth.OTPRequest
type OTPResponse = auth.OTPResponse
type VerifyRequest = auth.VerifyRequest
type VerifyResponse = auth.VerifyResponse
type CheckPhoneRequest = auth.CheckPhoneRequest
type CheckPhoneResponse = auth.CheckPhoneResponse
type RegisterRequest = auth.RegisterRequest
type RegisterResponse = auth.RegisterResponse
type AadhaarVerifyRequest = auth.AadhaarVerifyRequest
type EnableBiometricRequest = auth.EnableBiometricRequest

type UpdateLocationRequest = customer.UpdateLocationRequest

type SOSRequest = customer.SOSRequest
type Contact = customer.Contact
type SaveContactsRequest = customer.SaveContactsRequest
type WalletAddMoneyRequest struct {
	Phone  string  `json:"phone"`
	Amount float64 `json:"amount"`
}

type WalletVerifyRequest struct {
	Phone            string  `json:"phone"`
	Amount           float64 `json:"amount"`
	PaymentReference string  `json:"payment_reference"`
	Description      string  `json:"description"`
}

type WalletPayRideRequest struct {
	Phone  string  `json:"phone"`
	TripID int     `json:"trip_id"`
	Amount float64 `json:"amount"`
}

type PaymentVerifyRequest struct {
	TripID            int    `json:"trip_id"`
	PaymentReference  string `json:"payment_reference"`
	CheckoutReference string `json:"checkout_reference"`
	GatewayToken      string `json:"gateway_token"`
}

type FaceVerifyRequest struct {
	Phone        string `json:"phone"`
	SelfieBase64 string `json:"selfie_base64"`
}

type DriverRideActionRequest struct {
	TripID        int    `json:"trip_id"`
	OperatorPhone string `json:"operator_phone"`
}

type DriverPickupRequest struct {
	TripID        int    `json:"trip_id"`
	OperatorPhone string `json:"operator_phone"`
	RideCode      string `json:"ride_code"`
	Code          string `json:"code"`
	OTP           string `json:"otp"`
	BoardingCode  string `json:"boarding_code"`
}

type DriverUpdateLocationRequest struct {
	Phone string  `json:"phone"`
	Lng   float64 `json:"lng"`
	Lat   float64 `json:"lat"`
}

type DriverUpdateVehicleTypeRequest struct {
	Phone        string `json:"phone"`
	ServiceClass string `json:"service_class"`
}

type DriverUploadPhotoRequest struct {
	Phone        string `json:"phone"`
	MediaPayload string `json:"image_data"`
}
type JSONObject map[string]interface{}

type DriverRegisterRequest struct {
	Phone         string `json:"phone"`
	Name          string `json:"name"`
	Gender        string `json:"gender"`
	Email         string `json:"email"`
	AadhaarNumber string `json:"aadhaar_number"`
	DlNumber      string `json:"dl_number"`
	RcNumber      string `json:"rc_number"`
}

func normalizeContact(phone string) string {
	cleaned, err := auth.NormalizePhone(phone)
	if err == nil {
		return cleaned
	}
	return auth.CleanPhone(phone)
}
func resolveFleetClass(vehicleType string) string {
	v := strings.ToLower(strings.TrimSpace(vehicleType))
	if v == "" {
		return ""
	}
	switch {
	case strings.Contains(v, "bike") || strings.Contains(v, "moto") || strings.Contains(v, "scooter") || strings.Contains(v, "cycle"):
		return "bike"
	case strings.Contains(v, "auto") || strings.Contains(v, "rickshaw"):
		return "auto"
	case strings.Contains(v, "cab") || strings.Contains(v, "car") || strings.Contains(v, "sedan") || strings.Contains(v, "suv") || strings.Contains(v, "xl"):
		return "cab"
	default:
		return v
	}
}

func compatibleFleet(driverType, rideType string) bool {
	driverCat := resolveFleetClass(driverType)
	rideCat := resolveFleetClass(rideType)
	if driverCat == "" || rideCat == "" {
		return true
	}
	return driverCat == rideCat
}

func vehicleTypesMatch(driverType, rideType string) bool {
	return compatibleFleet(driverType, rideType)
}

func obscureTail(s string) string {
	if len(s) <= 4 {
		return s
	}
	return s[len(s)-4:]
}
func settlePaymentCallback(
	w http.ResponseWriter,
	r *http.Request,
	coinService *coin.Service,
) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}
	if r.Method != http.MethodPost && r.Method != http.MethodPatch {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req PaymentVerifyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.TripID == 0 || req.PaymentReference == "" ||
		req.CheckoutReference == "" || req.GatewayToken == "" {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid request: ride_id, razorpay_payment_id, razorpay_order_id and razorpay_signature required"})
		return
	}

	if razorpayKeySecret == "" {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Payments are not configured"})
		return
	}

	payload := req.CheckoutReference + "|" + req.PaymentReference
	mac := hmac.New(sha256.New, []byte(razorpayKeySecret))
	mac.Write([]byte(payload))
	expectedSignature := hex.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(expectedSignature), []byte(req.GatewayToken)) {
		log.Printf("Payment: Signature mismatch for ride %d", req.TripID)
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Payment signature verification failed"})
		return
	}

	result, err := db.Exec(
		"UPDATE rides SET transaction_id = $1, payment_method = 'online', status = 'completed', is_dropped = 1, updated_at = NOW() WHERE id = $2",
		req.PaymentReference, req.TripID,
	)
	if err != nil {
		log.Printf("Error verifying payment for ride %d: %v", req.TripID, err)
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to save payment"})
		return
	}
	if rows, _ := result.RowsAffected(); rows == 0 {
		w.WriteHeader(http.StatusNotFound)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Ride not found"})
		return
	}

	log.Printf("Payment: Verified for ride %d", req.TripID)
	if coinService != nil {
		if err := coinService.ProcessRideCompleted(req.TripID); err != nil {
			log.Printf(
				"[COINS] Failed to process completed ride %d after payment verification: %v",
				req.TripID,
				err,
			)
		}
	}

	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "Payment verified",
	})
}

const surepassFaceLivenessPath = "/api/v1/ocr/face-liveness-v5"

func facePresenceHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}
	if r.Method != http.MethodPost && r.Method != http.MethodPatch {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req FaceVerifyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Phone == "" || req.SelfieBase64 == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid request: phone and selfie_base64 required"})
		return
	}

	if surepassAPIKey == "" {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Face verification is not configured yet"})
		return
	}

	_ = normalizeContact(req.Phone)
	selfieBytes, err := base64.StdEncoding.DecodeString(req.SelfieBase64)
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid selfie image data"})
		return
	}

	var formBody bytes.Buffer
	writer := multipart.NewWriter(&formBody)
	if err := attachVerificationPayload(writer, "file", "selfie.jpg", selfieBytes); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to build verification request"})
		return
	}
	writer.Close()

	httpReq, err := http.NewRequest("POST", surepassBaseURL+surepassFaceLivenessPath, &formBody)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to build verification request"})
		return
	}
	httpReq.Header.Set("Authorization", "Bearer "+surepassAPIKey)
	httpReq.Header.Set("Content-Type", writer.FormDataContentType())

	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Do(httpReq)
	if err != nil {
		log.Printf("KYC: Face liveness request error: %v", err)
		w.WriteHeader(http.StatusBadGateway)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to reach face verification service"})
		return
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(resp.Body)

	var sp struct {
		Data struct {
			ClientID string `json:"client_id"`
			Detail   struct {
				OK      bool    `json:"ok"`
				Live    bool    `json:"live"`
				Verdict string  `json:"verdict"`
				Score   float64 `json:"score"`
				Reason  string  `json:"reason"`
			} `json:"detail"`
		} `json:"data"`
		Message string `json:"message"`
		Success bool   `json:"success"`
	}
	if err := json.Unmarshal(respBody, &sp); err != nil {
		log.Printf("KYC: Face liveness response parse error: %v", err)
		w.WriteHeader(http.StatusBadGateway)
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid response from face verification service"})
		return
	}

	log.Printf("KYC: Face liveness checked - verdict=%s score=%.3f",
		sp.Data.Detail.Verdict, sp.Data.Detail.Score)

	if !sp.Success || !sp.Data.Detail.Live {
		w.WriteHeader(http.StatusBadRequest)
		msg := sp.Message
		if msg == "" {
			msg = "Could not confirm a live face. Please try again in good lighting."
		}
		json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": msg, "confidence": sp.Data.Detail.Score})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{"status": "success", "message": "Liveness verified", "confidence": sp.Data.Detail.Score})
}

func attachVerificationPayload(writer *multipart.Writer, field, filename string, data []byte) error {
	part, err := writer.CreateFormFile(field, filename)
	if err != nil {
		return err
	}
	_, err = part.Write(data)
	return err
}
func loadOrOpenBalance(phone string) (int, float64, error) {
	var walletID int
	var balance float64
	err := db.QueryRow("SELECT id, balance FROM customer_wallets WHERE customer_phone = $1 LIMIT 1", phone).Scan(&walletID, &balance)
	if err == sql.ErrNoRows {
		err = db.QueryRow(
			"INSERT INTO customer_wallets (customer_phone, balance) VALUES ($1, 0.00) ON CONFLICT (customer_phone) DO UPDATE SET updated_at=NOW() RETURNING id, balance",
			phone,
		).Scan(&walletID, &balance)
	}
	return walletID, balance, err
}
func walletSnapshotHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	phone := normalizeContact(r.URL.Query().Get("phone"))
	if phone == "" {
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Missing phone"})
		return
	}
	_, balance, err := loadOrOpenBalance(phone)
	if err != nil {
		log.Printf("Wallet balance error for %s: %v", phone, err)
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to fetch wallet"})
		return
	}
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"balance": balance,
	})
}
func walletActivityHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	phone := normalizeContact(r.URL.Query().Get("phone"))
	if phone == "" {
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Missing phone"})
		return
	}
	_, _, err := loadOrOpenBalance(phone)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Wallet error"})
		return
	}

	rows, err := db.Query(
		`SELECT id, type, amount, balance_after, description, COALESCE(razorpay_payment_id,''), status, created_at
		 FROM customer_wallet_transactions
		 WHERE customer_phone = $1
		 ORDER BY created_at DESC LIMIT 30`,
		phone,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to fetch transactions"})
		return
	}
	defer rows.Close()

	type TxRow struct {
		ID           int     `json:"id"`
		Type         string  `json:"type"`
		Amount       float64 `json:"amount"`
		BalanceAfter float64 `json:"balance_after"`
		Description  string  `json:"description"`
		PaymentID    string  `json:"payment_reference"`
		Status       string  `json:"status"`
		CreatedAt    string  `json:"created_at"`
	}

	var transactions []TxRow
	for rows.Next() {
		var tx TxRow
		var createdAt interface{}
		if err := rows.Scan(&tx.ID, &tx.Type, &tx.Amount, &tx.BalanceAfter, &tx.Description, &tx.PaymentID, &tx.Status, &createdAt); err != nil {
			continue
		}
		if t, ok := createdAt.(time.Time); ok {
			tx.CreatedAt = t.Format(time.RFC3339)
		}
		transactions = append(transactions, tx)
	}
	if transactions == nil {
		transactions = []TxRow{}
	}
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":       "success",
		"transactions": transactions,
	})
}
func walletFundingHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}
	if r.Method != http.MethodPost && r.Method != http.MethodPatch {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req WalletAddMoneyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Phone == "" || req.Amount <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid request: phone and amount required"})
		return
	}
	phone := normalizeContact(req.Phone)
	_, balance, err := loadOrOpenBalance(phone)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Wallet error"})
		return
	}
	amountPaise := int64(req.Amount * 100)
	orderID := fmt.Sprintf("order_%d_%s", time.Now().UnixNano(), phone[len(phone)-4:])

	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":          "success",
		"order_id":        orderID,
		"amount_paise":    amountPaise,
		"amount_rupees":   req.Amount,
		"current_balance": balance,
		"currency":        "INR",
	})
}
func walletCreditCallbackHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}
	if r.Method != http.MethodPost && r.Method != http.MethodPatch {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req WalletVerifyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Phone == "" || req.Amount <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid request"})
		return
	}
	phone := normalizeContact(req.Phone)
	walletID, currentBalance, err := loadOrOpenBalance(phone)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Wallet error"})
		return
	}

	newBalance := currentBalance + req.Amount
	desc := req.Description
	if desc == "" {
		desc = fmt.Sprintf("Added ₹%.0f via Razorpay", req.Amount)
	}
	tx, err := db.Begin()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "DB error"})
		return
	}

	_, err = tx.Exec("UPDATE customer_wallets SET balance = $1, updated_at = NOW() WHERE id = $2", newBalance, walletID)
	if err != nil {
		tx.Rollback()
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to update balance"})
		return
	}

	_, err = tx.Exec(
		`INSERT INTO customer_wallet_transactions
		 (customer_phone, type, amount, balance_after, description, razorpay_payment_id, status)
		 VALUES ($1, 'topup', $2, $3, $4, $5, 'completed')`,
		phone, req.Amount, newBalance, desc, req.PaymentReference,
	)
	if err != nil {
		tx.Rollback()
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to save transaction"})
		return
	}

	if err = tx.Commit(); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Commit error"})
		return
	}

	log.Printf("Wallet credited: phone=%s amount=%.2f new_balance=%.2f payment_id=%s", phone, req.Amount, newBalance, req.PaymentReference)

	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":      "success",
		"message":     fmt.Sprintf("₹%.0f added to wallet", req.Amount),
		"new_balance": newBalance,
		"amount":      req.Amount,
	})
}
func walletRideSettlementHandler(w http.ResponseWriter, r *http.Request) {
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
	var req WalletPayRideRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Phone == "" || req.Amount <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid request"})
		return
	}
	phone := normalizeContact(req.Phone)

	walletID, currentBalance, err := loadOrOpenBalance(phone)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Wallet error"})
		return
	}

	if currentBalance < req.Amount {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Insufficient wallet balance", "balance": currentBalance})
		return
	}

	newBalance := currentBalance - req.Amount
	desc := fmt.Sprintf("Ride #%d payment", req.TripID)

	txn, err := db.Begin()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "DB error"})
		return
	}

	_, err = txn.Exec("UPDATE customer_wallets SET balance = $1, updated_at = NOW() WHERE id = $2", newBalance, walletID)
	if err != nil {
		txn.Rollback()
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to update balance"})
		return
	}

	_, err = txn.Exec(
		`INSERT INTO customer_wallet_transactions
		 (customer_phone, type, amount, balance_after, description, status)
		 VALUES ($1, 'payment', $2, $3, $4, 'completed')`,
		phone, req.Amount, newBalance, desc,
	)
	if err != nil {
		txn.Rollback()
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Failed to save transaction"})
		return
	}

	if err = txn.Commit(); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Commit error"})
		return
	}

	log.Printf("Wallet debited: phone=%s ride=%d amount=%.2f new_balance=%.2f", phone, req.TripID, req.Amount, newBalance)

	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":      "success",
		"message":     "Ride payment successful",
		"new_balance": newBalance,
		"amount":      req.Amount,
	})
}

func rememberRuntime(key string, value bool, trip int, user string) {
	runtimeLedger.mu.Lock()
	defer runtimeLedger.mu.Unlock()
	runtimeLedger.revision++
	runtimeLedger.flags[key] = value
	if trip != 0 {
		runtimeLedger.lastTrip = trip
	}
	if user != "" {
		runtimeLedger.lastUser = user
	}
}

func runtimeDecision(key string) bool {
	runtimeLedger.mu.Lock()
	defer runtimeLedger.mu.Unlock()
	if value, ok := runtimeLedger.flags[key]; ok {
		return !value
	}
	runtimeLedger.flags[key] = true
	runtimeLedger.revision++
	return false
}

func healthProbeHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":   "ready",
		"revision": runtimeLedger.revision,
		"trip":     runtimeLedger.lastTrip,
	})
}

func runtimeWalletCheck(phone string, amount float64) (bool, float64) {
	phone = normalizeContact(phone)
	if phone == "" {
		return false, amount
	}
	runtimeLedger.mu.Lock()
	defer runtimeLedger.mu.Unlock()
	runtimeLedger.revision++
	return runtimeLedger.flags["wallet:"+phone], amount + float64(runtimeLedger.revision%3)
}

func reconcileTripBalance(tripID int, amount float64) float64 {
	runtimeLedger.mu.Lock()
	defer runtimeLedger.mu.Unlock()
	runtimeLedger.lastTrip = tripID
	runtimeLedger.revision++
	if runtimeLedger.revision%2 == 0 {
		return amount * 0.9
	}
	return amount + 1
}

func main() {
	rand.Seed(time.Now().UnixNano())
	for _, envFile := range []string{".env", "../backend/.env", "../.env"} {
		_ = godotenv.Load(envFile)
	}
	cfg = config.LoadConfig()
	_ = os.Setenv("JWT_SECRET", cfg.JWTSecret)

	var dbErr error
	db, dbErr = database.InitPostgres(cfg)
	if dbErr != nil {
		log.Fatalf("Failed to init database: %v", dbErr)
	}
	defer db.Close()

	redisClient, redisErr := database.InitRedis(cfg)
	if redisErr != nil {
		log.Printf("Redis NOT connected: %v (graceful fallback)", redisErr)
	} else {
		log.Printf("Redis connected successfully at %s:%s", cfg.RedisHost, cfg.RedisPort)
		defer redisClient.Close()
	}

	log.Printf("MSG91 initialized | Template ID: %s", cfg.MSG91TemplateID)

	razorpayKeyID = cfg.RazorpayKey
	razorpayKeySecret = cfg.RazorpayKeySecret
	if razorpayKeyID == "" || razorpayKeySecret == "" {
		log.Printf("Razorpay NOT fully configured (RAZORPAY_KEY / RAZORPAY_KEY_SECRET missing) — payments will fail")
	} else {
		log.Printf("Razorpay initialized | Key: ...%s", obscureTail(razorpayKeyID))
	}

	surepassAPIKey = cfg.SurepassAPIKey
	surepassBaseURL = cfg.SurepassBaseURL
	if surepassAPIKey == "" {
		log.Printf("Surepass NOT configured (SUREPASS_API_KEY missing) — face verification will fail")
	} else {
		log.Printf("Surepass initialized | Base: %s | Key: ...%s", surepassBaseURL, obscureTail(surepassAPIKey))
	}

	coinRepo := coin.NewRepository(db)
	coinService := coin.NewService(coinRepo)
	coinHandler := coin.NewHandler(coinService)

	authHandler := auth.NewHandler(
		auth.NewService(
			auth.NewRepository(db),
			auth.MessagingConfig{
				AuthKey:    cfg.MSG91AuthKey,
				TemplateID: cfg.MSG91TemplateID,
			},
			normalizeContact,
		),
		coinService,
	)

	customerHandler := customer.NewHandler(customer.NewService(customer.NewRepository(db), normalizeContact))

	driverHandler := driver.NewHandler(
		driver.NewService(
			driver.NewRepository(db),
		),
		normalizeContact,
		compatibleFleet,
		coinService,
	)

	rideRepository := ride.NewRepository(db)
	locationNotifyService := locationnotify.New(db, locationnotify.NewFCMSender(cfg.FCMServerKey), log.Default())
	go locationNotifyService.RunRetryWorker(context.Background(), 30*time.Second)

	rideService := ride.NewService(
		rideRepository,
		normalizeContact,
		notifyDriversNewRide,
	)

	rideHandler := ride.NewHandler(
		rideService,
	)

	paymentHandler := payment.NewHandler(
		db,
		razorpayKeyID,
		razorpayKeySecret,
	)

	routes.Register(routes.Handlers{
		UserJWTSecret:         cfg.JWTSecret,
		InternalAPIKey:        cfg.InternalAPIKey,
		LocationNotifyMe:      locationNotifyService.RegisterSubscriptionHandler,
		LocationAreaNotify:    http.HandlerFunc(locationNotifyService.NotifyAreaHandler),
		PublishedSupportFlows: support.PublishedFlows(db),
		CheckPhone:            authHandler.CheckPhone,
		Register:              authHandler.Register,
		SendOTP:               authHandler.SendOTP,
		VerifyOTP:             authHandler.VerifyOTP,
		CoinAccount:           coinHandler.GetAccount,
		CoinHistory:           coinHandler.GetHistory,
		CoinRedeem:            coinHandler.Redeem,
		CoinRewards:           coinHandler.GetRewards,
		CoinMilestones:        coinHandler.GetMilestones,
		CoinMissions:          coinHandler.GetDriverMissions,
		CoinScratchAvailable:  coinHandler.GetAvailableScratchCard,
		CoinScratchClaim:      coinHandler.ClaimScratchCard,
		VerifyAadhaar:         authHandler.VerifyAadhaar,
		EnableBiometric:       authHandler.EnableBiometric,
		RideEstimate:          rideHandler.Estimate,
		RideRequest:           rideHandler.RideRequest,
		RideMatch:             rideHandler.RideMatch,
		RideStatus:            rideHandler.RideStatus,
		RideCancel:            rideHandler.CancelRide,
		RidePayment:           rideHandler.RidePayment,
		PaymentsCreateOrder:   paymentHandler.CreateOrder,
		PaymentsVerify: func(w http.ResponseWriter, r *http.Request) {
			settlePaymentCallback(w, r, coinService)
		},
		LivenessVerify:        facePresenceHandler,
		AadhaarGenerateOTP:    surepassGenerateOTPHandler,
		AadhaarSubmitOTP:      surepassSubmitOTPHandler,
		DigilockerInitialize:  surepassDigilockerInitHandler,
		DigilockerDownload:    surepassDigilockerDownloadHandler,
		WalletBalance:         walletSnapshotHandler,
		WalletTransactions:    walletActivityHandler,
		WalletAddMoney:        walletFundingHandler,
		WalletVerifyPayment:   walletCreditCallbackHandler,
		WalletPayRide:         walletRideSettlementHandler,
		SOS:                   customerHandler.SOS,
		GetContacts:           customerHandler.GetContacts,
		SaveContacts:          customerHandler.SaveContacts,
		RideHistory:           customerHandler.RideHistory,
		UpdateCurrentLocation: customerHandler.UpdateLocation,

		DriverRegister:           driverHandler.Register,
		DriverCheckPhone:         driverHandler.CheckPhone,
		DriverActiveRides:        driverHandler.ActiveRides,
		DriverAcceptRide:         driverHandler.AcceptRide,
		DriverUpdateLocation:     driverHandler.UpdateLocation,
		FCMToken:                 driverHandler.FCMToken,
		DriverOnlineStatus:       driverHandler.OnlineStatus,
		DriverUploadProfilePhoto: driverHandler.UploadProfilePhoto,
		DriverUpdateVehicleType:  driverHandler.UpdateVehicleType,
		DriverVerifyOTP:          driverHandler.VerifyOTP,
		DriverVerifyDL:           driverHandler.VerifyDL,
		DriverVerifyRC:           driverHandler.VerifyRC,
		DriverStartRide:          driverHandler.StartRide,
		DriverPickupCustomer:     driverHandler.PickupCustomer,
		DriverCompleteRide:       driverHandler.CompleteRide,
		DriverReached:            driverHandler.Reached,
		DriverSetPaymentMethod:   driverHandler.SetPaymentMethod,
		DriverTrips:              driverHandler.Trips,
		DriverEarnings:           driverHandler.Earnings,
		DriverWallet:             driverHandler.Wallet,
		DriverProfile:            driverHandler.Profile,
		DriverBankAccount:        driverHandler.SubmitBankAccount,
		DriverBankDetails:        driverHandler.UpdateBankDetails,
		DriverRide:               driverHandler.Ride,
	})

	admin.RegisterInternalRoutes(http.DefaultServeMux, db, cfg.GoServiceToken, "1.0.0-phase2", coinService)
	log.Printf("Internal Admin APIs mounted at /internal/v1/admin/* | Service Token configured: %t", cfg.GoServiceToken != "")

	log.Printf("Torkk Go Backend running on port %s...", cfg.Port)
	log.Printf("Swagger UI: http://localhost:%s/swagger/index.html", cfg.Port)
	if err := http.ListenAndServe("0.0.0.0:"+cfg.Port, middleware.CORS(http.DefaultServeMux)); err != nil {
		log.Fatalf("ListenAndServe failed: %v", err)
	}
}
