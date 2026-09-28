package parcel

import (
	"errors"
	"fmt"
	"math"
	"strings"
)

var (
	ErrInvalidParcelRequest = errors.New("invalid parcel request")
	ErrParcelNotFound       = errors.New("parcel not found")
	ErrUnauthorizedParcel   = errors.New("unauthorized parcel access")
)

type Service struct {
	repository     *Repository
	normalizePhone func(string) string
}

func NewService(
	repository *Repository,
	normalizePhone func(string) string,
) *Service {
	return &Service{
		repository:     repository,
		normalizePhone: normalizePhone,
	}
}

// GetCustomerIDByPhone resolves the existing Torkk customer identity.
func (s *Service) GetCustomerIDByPhone(phone string) (int, error) {
	if s.normalizePhone != nil {
		phone = s.normalizePhone(phone)
	}

	phone = strings.TrimSpace(phone)

	if phone == "" {
		return 0, fmt.Errorf(
			"%w: phone is required",
			ErrInvalidParcelRequest,
		)
	}

	customerID, err := s.repository.GetCustomerIDByPhone(phone)
	if err != nil {
		return 0, ErrUnauthorizedParcel
	}

	return customerID, nil
}

// CreateParcel creates a parcel using a backend-calculated fare.
//
// The fare must be calculated by the backend pricing engine.
// Client-provided fare values must never be trusted.
func (s *Service) CreateParcel(
	req CreateParcelRequest,
	customerID int,
	fare FareBreakdown,
) (*Parcel, error) {

	if err := validateCreateParcelRequest(req, customerID); err != nil {
		return nil, err
	}

	if err := validateFareBreakdown(fare); err != nil {
		return nil, err
	}

	parcel := &Parcel{
		CustomerID: &customerID,

		PickupAddress: req.PickupAddress,
		PickupLat:     req.PickupLat,
		PickupLng:     req.PickupLng,

		PickupContactName:  req.PickupContactName,
		PickupContactPhone: req.PickupContactPhone,
		PickupInstructions: req.PickupInstructions,

		DropAddress: req.DropAddress,
		DropLat:     req.DropLat,
		DropLng:     req.DropLng,

		ReceiverName:         req.ReceiverName,
		ReceiverPhone:        req.ReceiverPhone,
		DeliveryInstructions: req.DeliveryInstructions,

		CategoryID: req.CategoryID,

		Weight:       req.Weight,
		Length:       req.Length,
		Width:        req.Width,
		Height:       req.Height,
		PackageCount: req.PackageCount,

		Description:         req.Description,
		SpecialInstructions: req.SpecialInstructions,

		DistanceKM: fare.DistanceKM,

		BaseFare:       fare.BaseFare,
		DistanceCharge: fare.DistanceCharge,
		WeightCharge:   fare.WeightCharge,
		SizeCharge:     fare.SizeCharge,
		AdditionalFees: fare.AdditionalFees,
		Discount:       fare.Discount,
		CoinsUsed:      fare.CoinsUsed,
		Fare:           fare.FinalFare,

		PaymentStatus: PaymentStatusPending,
		ParcelStatus:  ParcelStatusBooked,
	}

	parcelID, err := s.repository.CreateParcel(parcel)
	if err != nil {
		return nil, fmt.Errorf("create parcel: %w", err)
	}

	parcel.ID = parcelID

	// Record the initial audit event.
	if err := s.repository.CreateParcelEvent(
		parcelID,
		"CUSTOMER",
		&customerID,
		"PARCEL_CREATED",
		"",
		nil,
		nil,
		nil,
	); err != nil {
		// The parcel already exists. Do not hide the successful
		// creation behind an event logging failure.
		return parcel, fmt.Errorf("parcel created but failed to record event: %w", err)
	}

	return parcel, nil
}

// GetParcel returns a parcel only when the requesting customer owns it.
func (s *Service) GetParcel(
	parcelID int,
	customerID int,
) (*Parcel, error) {

	if parcelID <= 0 {
		return nil, ErrParcelNotFound
	}

	if customerID <= 0 {
		return nil, ErrUnauthorizedParcel
	}

	parcel, err := s.repository.GetParcelByID(parcelID)
	if err != nil {
		return nil, err
	}

	if parcel == nil || parcel.CustomerID == nil {
		return nil, ErrParcelNotFound
	}

	if *parcel.CustomerID != customerID {
		return nil, ErrUnauthorizedParcel
	}

	return parcel, nil
}

// GetCustomerParcels returns only parcels belonging to the customer.
func (s *Service) GetCustomerParcels(customerID int) ([]Parcel, error) {
	if customerID <= 0 {
		return nil, ErrUnauthorizedParcel
	}

	return s.repository.GetCustomerParcels(customerID)
}

// CancelParcel cancels a parcel owned by the customer.
//
// Detailed cancellation policy, fees and refunds will be added
// in the cancellation/payment phase.
func (s *Service) CancelParcel(
	parcelID int,
	customerID int,
	reason string,
) error {

	parcel, err := s.GetParcel(parcelID, customerID)
	if err != nil {
		return err
	}

	reason = strings.TrimSpace(reason)

	if reason == "" {
		return fmt.Errorf("%w: cancellation reason is required", ErrInvalidParcelRequest)
	}

	if parcel.ParcelStatus == ParcelStatusCompleted ||
		parcel.ParcelStatus == ParcelStatusDelivered ||
		parcel.ParcelStatus == ParcelStatusCancelled ||
		parcel.ParcelStatus == ParcelStatusReturned ||
		parcel.ParcelStatus == ParcelStatusDisputed {
		return fmt.Errorf(
			"%w: parcel cannot be cancelled from status %s",
			ErrInvalidParcelRequest,
			parcel.ParcelStatus,
		)
	}

	// Validate the state transition before touching the database.
	if err := ValidateTransition(
		parcel.ParcelStatus,
		ParcelStatusCancelled,
	); err != nil {
		return err
	}

	if err := s.repository.CancelParcel(parcelID, reason); err != nil {
		return fmt.Errorf("cancel parcel: %w", err)
	}

	if err := s.repository.CreateParcelEvent(
		parcelID,
		"CUSTOMER",
		&customerID,
		"PARCEL_CANCELLED",
		reason,
		nil,
		nil,
		nil,
	); err != nil {
		return fmt.Errorf("parcel cancelled but failed to record event: %w", err)
	}

	return nil
}

func (s *Service) SaveRazorpayOrderID(
	parcelID int,
	orderID string,
) error {
	if parcelID <= 0 {
		return ErrParcelNotFound
	}

	if strings.TrimSpace(orderID) == "" {
		return fmt.Errorf(
			"%w: Razorpay order ID is required",
			ErrInvalidParcelRequest,
		)
	}

	return s.repository.SaveRazorpayOrderID(
		parcelID,
		orderID,
	)
}

func validateCreateParcelRequest(
	req CreateParcelRequest,
	customerID int,
) error {

	if customerID <= 0 {
		return ErrUnauthorizedParcel
	}

	if strings.TrimSpace(req.PickupAddress) == "" {
		return fmt.Errorf("%w: pickup address is required", ErrInvalidParcelRequest)
	}

	if strings.TrimSpace(req.DropAddress) == "" {
		return fmt.Errorf("%w: drop address is required", ErrInvalidParcelRequest)
	}

	if strings.TrimSpace(req.ReceiverName) == "" {
		return fmt.Errorf("%w: receiver name is required", ErrInvalidParcelRequest)
	}

	if strings.TrimSpace(req.ReceiverPhone) == "" {
		return fmt.Errorf("%w: receiver phone is required", ErrInvalidParcelRequest)
	}

	if !validLatitude(req.PickupLat) ||
		!validLongitude(req.PickupLng) {
		return fmt.Errorf(
			"%w: invalid pickup coordinates",
			ErrInvalidParcelRequest,
		)
	}

	if !validLatitude(req.DropLat) ||
		!validLongitude(req.DropLng) {
		return fmt.Errorf(
			"%w: invalid destination coordinates",
			ErrInvalidParcelRequest,
		)
	}

	if req.Weight <= 0 {
		return fmt.Errorf(
			"%w: weight must be greater than zero",
			ErrInvalidParcelRequest,
		)
	}

	if req.Weight > 1000 {
		return fmt.Errorf(
			"%w: weight exceeds supported limit",
			ErrInvalidParcelRequest,
		)
	}

	if req.PackageCount <= 0 {
		return fmt.Errorf(
			"%w: package count must be greater than zero",
			ErrInvalidParcelRequest,
		)
	}

	if req.PackageCount > 100 {
		return fmt.Errorf(
			"%w: package count exceeds supported limit",
			ErrInvalidParcelRequest,
		)
	}

	if req.Length < 0 ||
		req.Width < 0 ||
		req.Height < 0 {
		return fmt.Errorf(
			"%w: dimensions cannot be negative",
			ErrInvalidParcelRequest,
		)
	}

	if req.Length > 500 ||
		req.Width > 500 ||
		req.Height > 500 {
		return fmt.Errorf(
			"%w: parcel dimensions exceed supported limit",
			ErrInvalidParcelRequest,
		)
	}

	if req.CoinsToUse < 0 {
		return fmt.Errorf(
			"%w: coins cannot be negative",
			ErrInvalidParcelRequest,
		)
	}

	return nil
}

func validateFareBreakdown(fare FareBreakdown) error {
	values := []float64{
		fare.DistanceKM,
		fare.BaseFare,
		fare.DistanceCharge,
		fare.WeightCharge,
		fare.SizeCharge,
		fare.AdditionalFees,
		fare.Discount,
		fare.CoinsUsed,
		fare.FinalFare,
	}

	for _, value := range values {
		if math.IsNaN(value) || math.IsInf(value, 0) {
			return fmt.Errorf(
				"%w: invalid fare value",
				ErrInvalidParcelRequest,
			)
		}
	}

	if fare.DistanceKM < 0 {
		return fmt.Errorf(
			"%w: distance cannot be negative",
			ErrInvalidParcelRequest,
		)
	}

	if fare.BaseFare < 0 ||
		fare.DistanceCharge < 0 ||
		fare.WeightCharge < 0 ||
		fare.SizeCharge < 0 ||
		fare.AdditionalFees < 0 ||
		fare.Discount < 0 ||
		fare.CoinsUsed < 0 ||
		fare.FinalFare < 0 {
		return fmt.Errorf(
			"%w: fare components cannot be negative",
			ErrInvalidParcelRequest,
		)
	}

	return nil
}

func validLatitude(value float64) bool {
	return !math.IsNaN(value) &&
		!math.IsInf(value, 0) &&
		value >= -90 &&
		value <= 90
}

func validLongitude(value float64) bool {
	return !math.IsNaN(value) &&
		!math.IsInf(value, 0) &&
		value >= -180 &&
		value <= 180
}
