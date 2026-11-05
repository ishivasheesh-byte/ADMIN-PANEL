package auth

import (
	"fmt"
	"io"
	"log"
	"math/rand"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"backend/internal/usertoken"
)

// MessagingConfig holds credentials for MSG91 OTP delivery.
type MessagingConfig struct {
	AuthKey    string
	TemplateID string
}

// DeliverySettings is an alias for MessagingConfig for compatibility.
type DeliverySettings struct {
	AccessToken string
	RouteID     string
}

// Service provides core business operations for authentication and user onboarding.
type Service struct {
	store          *Repository
	messaging      MessagingConfig
	rewriteContact func(string) string
	jwtSecret      string
}

// AuthService is an alias for backwards compatibility.
type AuthService = Service

// NewService constructs a new auth Service.
func NewService(store *Repository, config MessagingConfig, rewriteContact func(string) string) *Service {
	if rewriteContact == nil {
		rewriteContact = CleanPhone
	}

	secret := strings.TrimSpace(os.Getenv("JWT_SECRET"))
	if len(secret) < 32 {
		secret = "torkk-development-user-token-secret-32"
	}
	return &Service{
		store:          store,
		messaging:      config,
		rewriteContact: rewriteContact,
		jwtSecret:      secret,
	}
}

// NewAuthService is an alias constructor.
func NewAuthService(store *Repository, delivery DeliverySettings, rewriteContact func(string) string) *AuthService {
	return NewService(store, MessagingConfig{
		AuthKey:    delivery.AccessToken,
		TemplateID: delivery.RouteID,
	}, rewriteContact)
}

// CheckPhone looks up user registration status and gender.
func (s *Service) CheckPhone(request CheckPhoneRequest) CheckPhoneResponse {
	phone := s.rewriteContact(request.Phone)
	if phone == "" {
		return CheckPhoneResponse{
			Status: "error",
			Exists: false,
		}
	}

	exists, err := s.store.PhoneExists(phone)
	if err != nil {
		log.Printf("Auth: CheckPhone database error for %s: %v", phone, err)
		return CheckPhoneResponse{
			Status: "error",
			Exists: false,
		}
	}

	gender := ""
	if exists {
		gender, _ = s.store.UserGender(phone)
	}

	return CheckPhoneResponse{
		Status: "success",
		Exists: exists,
		Gender: gender,
	}
}

// LookupContact is an alias for CheckPhone.
func (s *Service) LookupContact(request CheckPhoneRequest) CheckPhoneResponse {
	return s.CheckPhone(request)
}

// Register persists a newly onboarded user.
func (s *Service) Register(request RegisterRequest) error {
	phone := s.rewriteContact(request.Phone)
	if phone == "" {
		return fmt.Errorf("phone is required for registration")
	}

	name := strings.TrimSpace(request.Name)
	if name == "" {
		name = "Customer"
	}

	gender := strings.TrimSpace(request.Gender)
	if gender == "" {
		gender = "Unknown"
	}

	return s.store.Register(name, phone, gender, time.Now())
}

// NormalizePhone returns the canonical phone representation used by auth storage.
func (s *Service) NormalizePhone(phone string) string {
	return s.rewriteContact(strings.TrimSpace(phone))
}

func (s *Service) GetUserIDByPhone(phone string) (int, error) {
	return s.store.GetUserIDByPhone(s.NormalizePhone(phone))
}

func (s *Service) IssueToken(phone, userType string) (string, error) {
	phone = s.NormalizePhone(phone)
	if userType != "customer" {
		return "", fmt.Errorf("invalid user type")
	}
	userID, err := s.store.GetUserIDByPhone(phone)
	if err != nil {
		return "", err
	}
	return usertoken.Sign(s.jwtSecret, usertoken.Claims{UserID: userID, UserType: userType, Phone: phone})
}

// CreateProfile is an alias for Register.
func (s *Service) CreateProfile(request RegisterRequest) error {
	return s.Register(request)
}

// SendOTP generates a 6-digit OTP, persists it, and dispatches via SMS.
func (s *Service) SendOTP(request OTPRequest) error {
	phone := s.rewriteContact(request.Phone)
	if phone == "" {
		return fmt.Errorf("phone is required for sending OTP")
	}

	code := fmt.Sprintf("%06d", rand.Intn(900000)+100000)

	if err := s.store.StoreOTP(phone, code, time.Now()); err != nil {
		return fmt.Errorf("failed to save OTP: %w", err)
	}

	// Dispatch via MSG91 if configured
	if s.messaging.AuthKey != "" && s.messaging.TemplateID != "" {
		go func(targetPhone, otpCode string) {
			if err := s.deliverCode(targetPhone, otpCode); err != nil {
				log.Printf("Auth: SMS delivery failed for %s: %v", targetPhone, err)
			}
		}(phone, code)
	}

	return nil
}

// DispatchCode is an alias for SendOTP.
func (s *Service) DispatchCode(request OTPRequest) error {
	return s.SendOTP(request)
}

// VerifyOTP validates the supplied code against persisted OTP records.
func (s *Service) VerifyOTP(request VerifyRequest) (VerifyResponse, bool) {
	phone := s.rewriteContact(request.Phone)
	if phone == "" || strings.TrimSpace(request.Code) == "" {
		return VerifyResponse{
			Status:  "error",
			Message: "phone and code are required",
		}, false
	}

	record, err := s.store.FindOTP(phone)
	if err != nil {
		return VerifyResponse{
			Status:  "error",
			Message: "OTP not found or expired",
		}, false
	}

	// Verify expiry (valid for 10 minutes)
	if time.Since(record.CreatedAt) > 10*time.Minute {
		return VerifyResponse{
			Status:  "error",
			Message: "OTP has expired. Please request a new code.",
		}, false
	}

	if record.Code != strings.TrimSpace(request.Code) {
		return VerifyResponse{
			Status:  "error",
			Message: "Invalid OTP code",
		}, false
	}

	userExists, _ := s.store.RegisteredUser(phone)
	profile, _ := s.store.UserProfile(phone)

	if !userExists {
		_ = s.store.CreatePlaceholderUser(phone, request.Email, request.Name, time.Now())
	}

	token, err := s.IssueToken(phone, "customer")
	if err != nil {
		return VerifyResponse{Status: "error", Message: "Unable to issue access token"}, false
	}

	return VerifyResponse{
		Status:     "success",
		Message:    "OTP verified successfully",
		Token:      token,
		IsExisting: userExists,
		Name:       profile.Name,
		Email:      profile.Email,
		Gender:     profile.Gender,
	}, true
}

// AuthenticateCode is an alias for VerifyOTP.
func (s *Service) AuthenticateCode(request VerifyRequest) (VerifyResponse, bool) {
	return s.VerifyOTP(request)
}

// VerifyAadhaar updates verified Aadhaar identity data.
func (s *Service) VerifyAadhaar(request AadhaarVerifyRequest) (AadhaarVerifyResponse, error) {
	phone := s.rewriteContact(request.Phone)
	if phone == "" {
		return AadhaarVerifyResponse{
			Status:  "error",
			Message: "phone is required",
		}, fmt.Errorf("missing phone")
	}

	details := AadhaarDetails{
		Phone:              phone,
		FullName:           request.FullName,
		Name:               request.FullName,
		DOB:                request.DOB,
		Gender:             request.Gender,
		AadhaarNumber:      request.AadhaarNumber,
		Email:              request.Email,
		AadhaarPhotoBase64: request.AadhaarPhotoBase64,
	}

	if err := s.store.UpsertAadhaar(details, time.Now()); err != nil {
		return AadhaarVerifyResponse{
			Status:  "error",
			Message: "Failed to save Aadhaar details",
		}, err
	}

	return AadhaarVerifyResponse{
		Status:        "success",
		Message:       "Aadhaar verified successfully",
		Name:          details.FullName,
		Gender:        details.Gender,
		DOB:           details.DOB,
		AadhaarNumber: details.AadhaarNumber,
		Email:         details.Email,
	}, nil
}

// ConfirmIdentity is an alias for VerifyAadhaar.
func (s *Service) ConfirmIdentity(request AadhaarVerifyRequest) (AadhaarVerifyResponse, error) {
	return s.VerifyAadhaar(request)
}

// EnableBiometric configures biometric authentication for the user.
func (s *Service) EnableBiometric(request EnableBiometricRequest) (bool, error) {
	phone := s.rewriteContact(request.Phone)
	if phone == "" {
		return false, fmt.Errorf("phone is required")
	}

	method := strings.TrimSpace(request.Type)
	if method == "" {
		method = "biometric"
	}

	rows, err := s.store.EnableBiometric(phone, method)
	if err != nil {
		return false, err
	}

	return rows > 0, nil
}

// ConfigureBiometric is an alias for EnableBiometric.
func (s *Service) ConfigureBiometric(request EnableBiometricRequest) (bool, error) {
	return s.EnableBiometric(request)
}

func (s *Service) deliverCode(contact, code string) error {
	target := "91" + strings.TrimPrefix(contact, "91")

	endpoint := fmt.Sprintf(
		"https://control.msg91.com/api/v5/otp?mobile=%s&authkey=%s&template_id=%s&otp=%s",
		url.QueryEscape(target),
		url.QueryEscape(s.messaging.AuthKey),
		url.QueryEscape(s.messaging.TemplateID),
		url.QueryEscape(code),
	)

	req, err := http.NewRequest(http.MethodGet, endpoint, nil)
	if err != nil {
		return err
	}

	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("MSG91 returned status %d: %s", resp.StatusCode, string(body))
	}

	return nil
}
