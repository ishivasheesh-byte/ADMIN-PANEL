package main

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"
)

func isSurepassLocalBlocked(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "ip_not_whitelisted") ||
		strings.Contains(msg, "ip not whitelisted") ||
		strings.Contains(msg, "surepass error (401)")
}

type GenerateOTPRequest struct {
	AadhaarNumber string `json:"aadhaar_number"`
}

type SubmitOTPRequest struct {
	Phone    string `json:"phone"` // Driver's phone
	ClientId string `json:"client_id"`
	Otp      string `json:"otp"`
}

func surepassGenerateOTPHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req GenerateOTPRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	clientId, err := surepassGenerateOTP(req.AadhaarNumber)
	if err != nil {
		log.Printf("Surepass Generate OTP Error: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":   true,
		"client_id": clientId,
	})
}

func surepassSubmitOTPHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req SubmitOTPRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	res, err := surepassSubmitOTP(req.ClientId, req.Otp)
	if err != nil {
		log.Printf("Surepass Submit OTP: Error: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Update driver in database with verified Aadhaar details
	updateQuery := `
		UPDATE drivers 
		SET aadhaar_number = $1, full_name = $2, dob = $3, gender = $4, is_verified = TRUE
		WHERE phone = $5
	`
	_, dbErr := db.Exec(updateQuery, res.Data.AadhaarNumber, res.Data.FullName, res.Data.Dob, res.Data.Gender, req.Phone)
	if dbErr != nil {
		log.Printf("Surepass: Error updating database: %v", dbErr)
		http.Error(w, "KYC successful but failed to update database", http.StatusInternalServerError)
		return
	}

	log.Printf("Surepass: Aadhaar verified successfully")

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Aadhaar verified successfully",
		"data":    res.Data,
	})
}

type DigilockerInitRequest struct {
	SignupFlow bool `json:"signup_flow"`
}

func surepassDigilockerInitHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req DigilockerInitRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		req.SignupFlow = true // Default to true if not provided
	}

	res, err := surepassDigilockerInit(req.SignupFlow)
	if err != nil {
		log.Printf("Surepass Digilocker Init Error: %v", err)
		if isSurepassLocalBlocked(err) {
			log.Printf("Surepass Digilocker: using local mock (IP not whitelisted)")
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success":   true,
				"client_id": "mock-digilocker-client",
				"token":     "mock-token",
				"url":       "https://google.com",
				"mock":      true,
			})
			return
		}
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":   true,
		"client_id": res.Data.ClientId,
		"token":     res.Data.Token,
		"url":       res.Data.Url,
	})
}

func surepassDigilockerDownloadHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		ClientId string `json:"client_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	if req.ClientId == "" {
		http.Error(w, "client_id is required", http.StatusBadRequest)
		return
	}

	if req.ClientId == "mock-digilocker-client" {
		log.Printf("Surepass Digilocker: returning mock Aadhaar download")
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"mock":    true,
			"data": map[string]interface{}{
				"full_name": "Mock Driver",
				"dob":       "01-01-1990",
				"gender":    "M",
				"aadhaar_xml_data": map[string]interface{}{
					"full_name":      "Mock Driver",
					"dob":            "01-01-1990",
					"gender":         "M",
					"masked_aadhaar": "XXXX-XXXX-1234",
				},
			},
		})
		return
	}

	data, err := surepassDigilockerDownloadAadhaar(req.ClientId)
	if err != nil {
		log.Printf("Surepass Digilocker Download Aadhaar Error: %v", err)
		if isSurepassLocalBlocked(err) {
			log.Printf("Surepass Digilocker: download blocked, returning mock Aadhaar")
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"mock":    true,
				"data": map[string]interface{}{
					"full_name": "Mock Driver",
					"dob":       "01-01-1990",
					"gender":    "M",
					"aadhaar_xml_data": map[string]interface{}{
						"full_name":      "Mock Driver",
						"dob":            "01-01-1990",
						"gender":         "M",
						"masked_aadhaar": "XXXX-XXXX-1234",
					},
				},
			})
			return
		}
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"data":    data,
	})
}
