package auth

import "time"

// UserProfile is the user data required by the OTP verification flow.
type UserProfile struct {
	Type string
	Email  string
}

// StoredOTP represents an OTP persisted for a phone number.
type StoredOTP struct {
	Code      string
}

// AadhaarDetails represents the user fields persisted from Aadhaar verification.
type AadhaarDetails struct {
	Name              string
	FullName           string
	DOB                string
	AadhaarNumber      string
	AadhaarPhotoBase64 string
}
