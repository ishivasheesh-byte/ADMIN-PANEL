package customer

import (
	"strings"
	"time"
)

// Service provides customer business operations.
type Service struct {
	repo           *Repository
	normalizePhone func(string) string
}

// CustomerService alias for Service.
type CustomerService = Service

// NewService constructs a customer service.
func NewService(repo *Repository, normalizePhone func(string) string) *Service {
	return &Service{
		repo:           repo,
		normalizePhone: normalizePhone,
	}
}

// NewCustomerService alias for NewService.
func NewCustomerService(repo *Repository, normalizePhone func(string) string) *CustomerService {
	return NewService(repo, normalizePhone)
}

func (s *Service) cleanPhone(phone string) string {
	if s.normalizePhone != nil {
		return s.normalizePhone(phone)
	}
	return strings.TrimSpace(phone)
}

// LogSOS records an SOS alert.
func (s *Service) LogSOS(req SOSRequest) error {
	req.Phone = s.cleanPhone(req.Phone)
	return s.repo.CreateSOSEvent(req)
}

// GetEmergencyContacts loads contacts for phone.
func (s *Service) GetEmergencyContacts(phone string) ([]Contact, error) {
	phone = s.cleanPhone(phone)
	return s.repo.GetEmergencyContacts(phone)
}

// SaveEmergencyContacts persists contacts for phone.
func (s *Service) SaveEmergencyContacts(phone string, contacts []Contact) error {
	phone = s.cleanPhone(phone)
	return s.repo.SaveEmergencyContacts(phone, contacts)
}

// GetRideHistory returns past rides for phone.
func (s *Service) GetRideHistory(phone string) ([]RideHistoryItem, error) {
	phone = s.cleanPhone(phone)
	return s.repo.GetRideHistory(phone)
}

// UpdateLocation stores new location ping for customer.
func (s *Service) UpdateLocation(req UpdateLocationRequest) error {
	phone := s.cleanPhone(req.Phone)
	return s.repo.UpdateLocation(req, phone, time.Now())
}
