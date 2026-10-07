package auth

// CheckPhoneRequest represents input for checking user existence.
type CheckPhoneRequest struct {
	Phone string `json:"phone"`
}

// CheckPhoneResponse represents output for phone lookup.
type CheckPhoneResponse struct {
	Status  string `json:"status"`
	Exists  bool   `json:"exists"`
	Gender  string `json:"gender"`
	Message string `json:"message,omitempty"`
}

// RegisterRequest represents customer profile registration payload.
type RegisterRequest struct {
	Phone  string `json:"phone"`
	Name   string `json:"name"`
	Gender string `json:"gender"`
	Email  string `json:"email,omitempty"`
}

// RegisterResponse represents registration output.
type RegisterResponse struct {
	Status  string `json:"status"`
	Message string `json:"message"`
	Token   string `json:"token,omitempty"`
}

// OTPRequest represents payload to request an SMS OTP.
type OTPRequest struct {
	Phone string `json:"phone"`
}

// OTPResponse represents output for OTP dispatch.
type OTPResponse struct {
	Status  string `json:"status"`
	Message string `json:"message"`
}

// VerifyRequest represents OTP verification payload.
type VerifyRequest struct {
	Phone string `json:"phone"`
	Code  string `json:"code"`
	Name  string `json:"name,omitempty"`
	Email string `json:"email,omitempty"`
}

// VerifyResponse represents output from OTP verification.
type VerifyResponse struct {
	Status     string `json:"status"`
	Message    string `json:"message"`
	Token      string `json:"token"`
	IsExisting bool   `json:"is_existing_user"`
	Name       string `json:"name,omitempty"`
	Email      string `json:"email,omitempty"`
	Gender     string `json:"gender,omitempty"`
}

// AadhaarVerifyRequest represents manual Aadhaar input verification.
type AadhaarVerifyRequest struct {
	Phone              string `json:"phone"`
	FullName           string `json:"full_name"`
	Email              string `json:"email,omitempty"`
	AadhaarNumber      string `json:"aadhaar_number"`
	DOB                string `json:"dob"`
	Gender             string `json:"gender"`
	AadhaarPhotoBase64 string `json:"aadhaar_photo_base64,omitempty"`
}

// AadhaarVerifyResponse represents result from manual Aadhaar submission.
type AadhaarVerifyResponse struct {
	Status        string `json:"status"`
	Message       string `json:"message"`
	Name          string `json:"name,omitempty"`
	Gender        string `json:"gender,omitempty"`
	DOB           string `json:"dob,omitempty"`
	AadhaarNumber string `json:"aadhaar_number,omitempty"`
	Email         string `json:"email,omitempty"`
}

// EnableBiometricRequest represents biometric configuration request.
type EnableBiometricRequest struct {
	Phone string `json:"phone"`
	Type  string `json:"type"`
}

// EnableBiometricResponse represents result of enabling biometric login.
type EnableBiometricResponse struct {
	Status  string `json:"status"`
	Message string `json:"message"`
}
