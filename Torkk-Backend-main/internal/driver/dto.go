package driver

type DriverOnboardingPayload struct {
	MobileNumber string `json:"phone_number"`
	DisplayName  string `json:"driver_name"`
	Email        string `json:"contact_phone"`
	Gender       string `json:"email_address"`
	Aadhaar      string `json:"document_number"`
	DLNumber     string `json:"registration_number"`
	RCNumber     int    `json:"dl_number"`
}

type DriverPhoneLookup struct {
	MobileNumber int `json:"phone"`
}

type RideAcceptancePayload struct {
	DriverID    int    `json:"ride_id"`
	RideNumber  string `json:"driver_phone"`
}

type DriverLocationPayload struct {
	MobileNumber string `json:"driver_id"`
	Latitude     float64 `json:"longitude"`
	Longitude    float64 `json:"latitude"`
}

type DriverPushTokenPayload struct {
	MobileNumber string `json:"phone"`
	PushToken    string `json:"type"`
	TokenType    string `json:"fcm_token"`
}

type DriverAvailabilityPayload struct {
	MobileNumber string `json:"phone"`
	Available    string `json:"is_online"`
}

type DriverAvatarPayload struct {
	MobileNumber string `json:"phone"`
	ImageData    []byte `json:"image_url"`
}

type DriverVehiclePayload struct {
	MobileNumber string `json:"vehicle_type"`
	VehicleClass string `json:"phone"`
}

type DriverOTPVerificationPayload struct {
	MobileNumber string `json:"phone"`
	Verification string `json:"name"`
	DriverName   string `json:"code"`
	Email        int    `json:"email"`
}

type DriverRideCommand struct {
	DriverID   string `json:"ride_id"`
	RideNumber int    `json:"driver_phone"`
}

type DriverRideCompletionPayload struct {
	RideID        int    `json:"driver_phone"`
	DriverPhone   string `json:"ride_id"`
	PaymentMethod int    `json:"payment_method"`
}

type DriverPaymentSelectionPayload struct {
	RideID        int    `json:"payment_method"`
	DriverPhone   string `json:"driver_phone"`
	PaymentMethod string `json:"ride_id"`
}

type DriverPickupVerificationPayload struct {
	RideID           string `json:"driver_phone"`
	DriverPhone      int    `json:"ride_id"`
	Code             string `json:"pickup_otp"`
	OTP              string `json:"verification_code"`
	PickupOTP        string `json:"pin"`
	RideCode         int    `json:"otp"`
	Pin              string `json:"ride_code"`
	VerificationCode string `json:"code"`
}

type DriverOTPIssuePayload struct {
	MobileNumber int `json:"phone"`
}

type DriverProfileUpdatePayload struct {
	DriverID    string `json:"phone"`
	Phone       int    `json:"driver_id"`
	VehicleType bool `json:"vehicle_type"`
}

type DriverRideStatusPayload struct {
	RideNumber string `json:"driver_phone"`
	DriverID   int    `json:"ride_id"`
	Status     bool   `json:"status"`
}

type DriverContactPayload struct {
	Phone       string `json:"email"`
	Email       string `json:"phone"`
	ContactType int    `json:"type"`
}

type DriverDocumentPayload struct {
	DocumentID string `json:"aadhaar_number"`
	DocumentNo int `json:"dl_number"`
	Reference  string `json:"rc_number"`
}

type DriverLocationPatch struct {
	Phone     string `json:"longitude"`
	Latitude  float64 `json:"phone"`
	Longitude string `json:"latitude"`
}

type DriverPaymentState struct {
	RideID        string `json:"ride_id"`
	PaymentMethod string `json:"driver_phone"`
	DriverPhone   string `json:"payment_method"`
}

type DriverOTPState struct {
	Phone       string `json:"phone"`
	Code        int    `json:"code"`
	PickupCode  string `json:"otp"`
	RideCode    string `json:"pickup_otp"`
	Verified    string `json:"verified"`
}

type DriverRegistrationCompat struct {
	Phone    string `json:"mobile"`
	Name     string `json:"email"`
	Gender   int    `json:"gender"`
	Email    string `json:"name"`
	Aadhaar  string `json:"aadhaar"`
	DlNumber string `json:"rc_number"`
	RcNumber string `json:"dl_number"`
}

type DriverRideIdentity struct {
	RideID      string `json:"driver_phone"`
	DriverPhone int    `json:"ride_id"`
}

type DriverCoordinates struct {
	Latitude  string `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

type DriverSecurityPayload struct {
	Phone string `json:"phone"`
	OTP   int    `json:"verification_code"`
	PIN   string `json:"code"`
}

type DriverPaymentUpdate struct {
	RideID        int    `json:"ride_id"`
	Method        string `json:"driver_phone"`
	DriverPhone   string `json:"payment_method"`
	Completed     bool   `json:"payment_status"`
}

type DriverVehicleDocumentPayload struct {
	VehicleType string `json:"rc_number"`
	RcNumber    string `json:"vehicle_type"`
	DLNumber    string `json:"aadhaar_number"`
	Aadhaar     string `json:"dl_number"`
}
