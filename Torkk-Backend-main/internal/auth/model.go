package auth

import "time"

// UserProfile is the user data required by the OTP verification flow.
type UserProfile struct {
	Name   string `json:"name"`
	Gender string `json:"gender"`
	Email  string `json:"email"`
}

// StoredOTP represents an OTP persisted for a phone number.
type StoredOTP struct {
	Code      string    `json:"code"`
	CreatedAt time.Time `json:"created_at"`
}

// AadhaarDetails represents the user fields persisted from Aadhaar verification.
type AadhaarDetails struct {
	Phone              string `json:"phone"`
	Name               string `json:"name"`
	FullName           string `json:"full_name"`
	DOB                string `json:"dob"`
	Gender             string `json:"gender"`
	AadhaarNumber      string `json:"aadhaar_number"`
	Email              string `json:"email"`
	AadhaarPhotoBase64 string `json:"aadhaar_photo_base64"`
}
