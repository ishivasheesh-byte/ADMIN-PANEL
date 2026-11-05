package driver

import (
	"fmt"
	"strings"
)

// Service provides driver business logic.
type Service struct {
	repo        *Repository
	dispatchOTP func(string) error
}

// DriverManager is an alias for Service.
type DriverManager = Service

// NewService instantiates a new driver service.
func NewService(repo *Repository, otpSenders ...func(string) error) *Service {
	var sender func(string) error
	if len(otpSenders) > 0 {
		sender = otpSenders[len(otpSenders)-1]
	}
	return &Service{
		repo:        repo,
		dispatchOTP: sender,
	}
}

// NewManager creates a new driver manager (alias for NewService).
func NewManager(repo *Repository, otpSenders ...func(string) error) *DriverManager {
	return NewService(repo, otpSenders...)
}

// RegisterDriver handles driver registration and wallet provisioning.
func (s *Service) RegisterDriver(profile DriverRegistration) (int, error) {
	if err := s.repo.UpsertDriver(profile); err != nil {
		return 0, err
	}

	id, err := s.repo.GetDriverID(profile.Phone)
	if err != nil {
		return 0, err
	}

	_ = s.repo.CreateDriverWallet(id)
	return id, nil
}

// EnrollDriver is an alias for RegisterDriver.
func (s *Service) EnrollDriver(profile DriverRegistration) (int, error) {
	return s.RegisterDriver(profile)
}

// CheckPhone checks if driver exists.
func (s *Service) CheckPhone(phone string) (bool, string, error) {
	return s.repo.CheckPhone(phone)
}

// InspectDriver is an alias for CheckPhone.
func (s *Service) InspectDriver(phone string) (bool, string, error) {
	return s.CheckPhone(phone)
}

// GetActiveRides lists available trips filtered by vehicle match.
func (s *Service) GetActiveRides(
	city string,
	driverPhone string,
	matchVehicle func(string, string) bool,
) ([]map[string]interface{}, error) {
	rides, driverVehicle, err := s.repo.GetActiveRides(city, driverPhone)
	if err != nil {
		return nil, err
	}

	res := make([]map[string]interface{}, 0, len(rides))
	for _, r := range rides {
		if matchVehicle != nil && driverVehicle != "" && r.VehicleType != "" {
			if !matchVehicle(driverVehicle, r.VehicleType) {
				continue
			}
		}

		item := map[string]interface{}{
			"id":             r.ID,
			"customer_name":  r.CustomerName,
			"customer_phone": r.CustomerPhone,
			"pickup_address": r.PickupAddress,
			"drop_address":   r.DropAddress,
			"pickup_lat":     r.PickupLat,
			"pickup_lng":     r.PickupLng,
			"drop_lat":       r.DropLat,
			"drop_lng":       r.DropLng,
			"vehicle_type":   r.VehicleType,
			"distance_km":    r.DistanceKm,
			"estimated_fare": r.EstimatedFare,
			"status":         r.Status,
		}
		if r.DriverID != nil {
			item["driver_id"] = *r.DriverID
		}
		res = append(res, item)
	}

	return res, nil
}

// BrowseAvailableTrips is an alias for GetActiveRides.
func (s *Service) BrowseAvailableTrips(
	city string,
	driverPhone string,
	matchVehicle func(string, string) bool,
) ([]map[string]interface{}, error) {
	return s.GetActiveRides(city, driverPhone, matchVehicle)
}

// GetDriverForAccept returns driver ID and vehicle type.
func (s *Service) GetDriverForAccept(phone string) (int, string, error) {
	return s.repo.GetDriverForRide(phone)
}

// AcceptRide accepts a ride request.
func (s *Service) AcceptRide(
	rideID, driverID int,
	vehicle string,
	compatible func(string, string) bool,
) error {
	return s.repo.AcceptRide(rideID, driverID, vehicle, compatible)
}

// UpdateDriverLocation updates driver coordinates.
func (s *Service) UpdateDriverLocation(phone string, lat, lng float64) (int, error, error) {
	driverID, err := s.repo.GetDriverID(phone)
	if err != nil {
		return 0, err, nil
	}

	locErr := s.repo.UpdateLocation(driverID, lat, lng)
	return driverID, nil, locErr
}

// UpdateFCMToken saves FCM token.
func (s *Service) UpdateFCMToken(phone, token, userType string) error {
	return s.repo.UpdateFCMToken(phone, token, userType)
}

// SetOnlineStatus sets availability.
func (s *Service) SetOnlineStatus(phone string, online bool) error {
	return s.repo.SetOnlineStatus(phone, online)
}

// UpdateVehicleType sets vehicle type.
func (s *Service) UpdateVehicleType(phone, vehicle string) error {
	return s.repo.UpdateVehicleType(phone, vehicle)
}

// UploadProfilePhoto saves photo path.
func (s *Service) UploadProfilePhoto(phone, path string) error {
	return s.repo.UploadProfilePhoto(phone, path)
}

// VerifyOTP verifies driver OTP.
func (s *Service) VerifyOTP(phone, code string) (DriverOTPVerification, error) {
	return s.repo.VerifyOTP(phone, code)
}

func (s *Service) SaveBankAccount(phone, otp string, account BankAccountSubmissionRequest, ciphertext, iv, authTag string) (int, error) {
	return s.repo.SaveBankAccount(phone, otp, account, ciphertext, iv, authTag)
}

func (s *Service) SaveBankAccountForDriver(driverID int, account BankAccountSubmissionRequest, ciphertext, iv, authTag string) error {
	return s.repo.SaveBankAccountForDriver(driverID, account, ciphertext, iv, authTag)
}

// StartRide marks ride in progress.
func (s *Service) StartRide(rideID int, phone string) (bool, error) {
	driverID, err := s.repo.GetDriverID(phone)
	if err != nil {
		return false, fmt.Errorf("driver not found: %w", err)
	}
	return s.repo.StartRide(rideID, driverID)
}

// PickupCustomer verifies pickup OTP.
func (s *Service) PickupCustomer(rideID int, phone, otp string) (bool, error) {
	driverID, err := s.repo.GetDriverID(phone)
	if err != nil {
		return false, fmt.Errorf("driver not found: %w", err)
	}
	return s.repo.PickupCustomer(rideID, driverID, strings.TrimSpace(otp))
}

// CompleteRide completes ride and disburses earnings.
func (s *Service) CompleteRide(rideID int, phone, paymentMethod string) (float64, string, bool, error) {
	driverID, err := s.repo.GetDriverID(phone)
	if err != nil {
		return 0, "", false, fmt.Errorf("driver not found: %w", err)
	}
	return s.repo.CompleteRide(rideID, driverID, paymentMethod)
}

// Reached marks drop location reached.
func (s *Service) Reached(rideID int) error {
	return s.repo.ReachedDestination(rideID)
}

// SetPaymentMethod updates payment method.
func (s *Service) SetPaymentMethod(rideID int, method string) error {
	return s.repo.SetPaymentMethod(rideID, method)
}

// GetTrips retrieves trip history.
func (s *Service) GetTrips(phone string) ([]map[string]interface{}, error) {
	return s.repo.GetTripsHistory(phone)
}

// GetEarnings retrieves earnings summary.
func (s *Service) GetEarnings(phone string) (map[string]interface{}, error) {
	return s.repo.GetEarningsSummary(phone)
}

// GetWallet retrieves wallet details.
func (s *Service) GetWallet(phone string) (float64, float64, error) {
	return s.repo.GetWalletBalance(phone)
}

// GetProfile retrieves driver profile.
func (s *Service) GetProfile(phone string) (DriverProfile, error) {
	return s.repo.GetProfile(phone)
}

// GetRide retrieves specific ride details.
func (s *Service) GetRide(rideID string, phone string) (DriverRideDetail, error) {
	driverID, err := s.repo.GetDriverID(phone)
	if err != nil {
		return DriverRideDetail{}, fmt.Errorf("driver not found: %w", err)
	}
	return s.repo.GetRideDetails(rideID, driverID)
}

// SuspendDriver suspends driver account.
func (s *Service) SuspendDriver(driverID int, reason string) error {
	return s.repo.SuspendDriver(driverID, reason)
}

// ActivateDriver activates driver account.
func (s *Service) ActivateDriver(driverID int) error {
	return s.repo.ActivateDriver(driverID)
}

// ForceOffline puts driver offline.
func (s *Service) ForceOffline(driverID int) error {
	return s.repo.ForceOffline(driverID)
}

// UpdateKYCStatus updates driver KYC review status.
func (s *Service) UpdateKYCStatus(driverID int, status string) error {
	return s.repo.UpdateKYCStatus(driverID, status)
}
