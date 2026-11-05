package main

import (
	"encoding/json"
	"log"
	"net/http"
)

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
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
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
		log.Printf("Surepass Submit OTP Error: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Update driver in database with verified Aadhaar details
	updateQuery := `
		UPDATE drivers 
		SET aadhaar_number = $1, full_name = $2, dob = $3, gender = $4,
			is_verified = ((SELECT COUNT(DISTINCT CASE
				WHEN UPPER(doc_type) IN ('DRIVING_LICENCE', 'DRIVING_LICENSE', 'LICENSE') THEN 'license'
				WHEN UPPER(doc_type) IN ('AADHAAR', 'AADHAR') THEN 'aadhaar'
				WHEN UPPER(doc_type) IN ('RC_BOOK', 'RC') THEN 'rc'
				WHEN UPPER(doc_type) IN ('PAN', 'PAN_CARD') THEN 'pan'
				WHEN UPPER(doc_type) IN ('INSURANCE', 'VEHICLE_INSURANCE', 'INSURANCE_CERTIFICATE') THEN 'insurance'
				WHEN UPPER(doc_type) IN ('VEHICLE_PHOTO', 'VEHICLE_PHOTOS', 'VEHICLE_IMAGE', 'VEHICLE_IMAGES') THEN 'vehicle_photos'
				ELSE NULL
			END) FROM driver_documents WHERE driver_id = drivers.id AND verification_status = 'APPROVED') >= 6),
			kyc_status = CASE WHEN (SELECT COUNT(DISTINCT CASE
				WHEN UPPER(doc_type) IN ('DRIVING_LICENCE', 'DRIVING_LICENSE', 'LICENSE') THEN 'license'
				WHEN UPPER(doc_type) IN ('AADHAAR', 'AADHAR') THEN 'aadhaar'
				WHEN UPPER(doc_type) IN ('RC_BOOK', 'RC') THEN 'rc'
				WHEN UPPER(doc_type) IN ('PAN', 'PAN_CARD') THEN 'pan'
				WHEN UPPER(doc_type) IN ('INSURANCE', 'VEHICLE_INSURANCE', 'INSURANCE_CERTIFICATE') THEN 'insurance'
				WHEN UPPER(doc_type) IN ('VEHICLE_PHOTO', 'VEHICLE_PHOTOS', 'VEHICLE_IMAGE', 'VEHICLE_IMAGES') THEN 'vehicle_photos'
				ELSE NULL
			END) FROM driver_documents WHERE driver_id = drivers.id AND verification_status = 'APPROVED') >= 6
				THEN 'approved' ELSE 'pending' END,
			updated_at = NOW()
		WHERE phone = $5
	`
	_, dbErr := db.Exec(updateQuery, res.Data.AadhaarNumber, res.Data.FullName, res.Data.Dob, res.Data.Gender, req.Phone)
	if dbErr != nil {
		log.Printf("Surepass: Error updating database: %v", dbErr)
		http.Error(w, "KYC successful but failed to update database", http.StatusInternalServerError)
		return
	}

	log.Printf("Surepass: Aadhaar verified successfully for driver %s", req.Phone)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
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
		req.SignupFlow = true
	}

	res, err := surepassDigilockerInit(req.SignupFlow)
	if err != nil {
		log.Printf("Surepass Digilocker Init Error: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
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

	data, err := surepassDigilockerDownloadAadhaar(req.ClientId)
	if err != nil {
		log.Printf("Surepass Digilocker Download Aadhaar Error: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"data":    data,
	})
}
