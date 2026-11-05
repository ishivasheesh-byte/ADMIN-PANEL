package ride

import (
	"fmt"
	"math"
	"math/rand"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Service coordinates business logic for ride lifecycle, estimations, and settlements.
type Service struct {
	store                    *Repository
	normalize                func(string) string
	dispatch                 func(int, string, string)
	weather                  *WeatherService
	weatherFareMu            sync.RWMutex
	weatherFarePolicy        rainFarePolicy
	weatherFarePolicyExpires time.Time
}

// RideManager is an alias for backwards compatibility.
type RideManager = Service

// NewService constructs a new ride Service.
func NewService(
	store *Repository,
	normalize func(string) string,
	dispatch func(int, string, string),
) *Service {
	if normalize == nil {
		normalize = strings.TrimSpace
	}

	return &Service{
		store:     store,
		normalize: normalize,
		dispatch:  dispatch,
		weather:   NewWeatherServiceFromEnv(),
	}
}

// NewRideManager is an alias constructor for backwards compatibility.
func NewRideManager(
	store *Repository,
	normalize func(string) string,
	dispatch func(int, string, string),
) *RideManager {
	return NewService(store, normalize, dispatch)
}

// Estimate calculates honest route distance in kilometers using the Haversine formula
// and computes vehicle-specific fare without synthetic offsets.
func (s *Service) Estimate(req EstimateRequest) (float64, float64) {
	response := s.EstimateDetailed(req)
	return response.DistanceKm, response.Fare
}

func (s *Service) EstimateDetailed(req EstimateRequest) EstimateResponse {
	const earthRadiusKm = 6371.0

	dLat := (req.DropLat - req.PickupLat) * math.Pi / 180.0
	dLng := (req.DropLng - req.PickupLng) * math.Pi / 180.0
	lat1 := req.PickupLat * math.Pi / 180.0
	lat2 := req.DropLat * math.Pi / 180.0

	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1)*math.Cos(lat2)*math.Sin(dLng/2)*math.Sin(dLng/2)

	if a < 0 {
		a = 0
	} else if a > 1 {
		a = 1
	}

	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
	distanceKm := math.Round(earthRadiusKm*c*100) / 100

	if distanceKm < 0.1 {
		distanceKm = 0.5
	}

	base := 50.0
	rate := 15.0
	minFare := 60.0

	v := strings.ToLower(strings.TrimSpace(req.Vehicle))
	switch {
	case strings.Contains(v, "bike") || strings.Contains(v, "moto"):
		base = 25.0
		rate = 8.0
		minFare = 30.0
	case strings.Contains(v, "auto"):
		base = 35.0
		rate = 12.0
		minFare = 40.0
	case strings.Contains(v, "cab") || strings.Contains(v, "car") || strings.Contains(v, "sedan"):
		base = 50.0
		rate = 15.0
		minFare = 70.0
	default:
		base = 45.0
		rate = 14.0
		minFare = 50.0
	}

	var weather WeatherSnapshot
	var weatherErr error
	if s.weather != nil {
		weather, weatherErr = s.weather.CurrentRain(req.PickupLat, req.PickupLng)
	} else {
		weatherErr = fmt.Errorf("weather service is not configured")
	}
	if weatherErr != nil {
		weather = WeatherSnapshot{Available: false, Condition: "unavailable", RainLevel: "unknown"}
	}
	baseFare := math.Max(minFare, base+distanceKm*rate)
	weatherPolicy := s.getRainFarePolicy()
	selectedMultiplier := fareMultiplier(req.Vehicle, weather, weatherPolicy)
	fare := math.Round(math.Max(minFare, baseFare*selectedMultiplier)*100) / 100
	adjustmentPercent := int(math.Round((selectedMultiplier - 1) * 100))
	adjustmentReason := "Weather adjustment not applied"
	if weather.Available && weather.RainLevel != "none" {
		if isBike(req.Vehicle) {
			adjustmentReason = "Rain bike discount applied where minimum fare allows"
		} else if isCar(req.Vehicle) {
			adjustmentReason = "Rain demand adjustment applied to car fare"
		} else {
			adjustmentReason = "No rain fare adjustment for this vehicle type"
		}
	}

	recommended := "Bike"
	if weather.Available && weather.RainLevel != "none" {
		recommended = "Cab"
	}
	options := make([]VehicleRecommendation, 0, 3)
	for _, vehicle := range []string{"Cab", "Auto", "Bike"} {
		optionMultiplier := fareMultiplier(vehicle, weather, weatherPolicy)
		optionBase, optionRate, optionMin := ratesForVehicle(vehicle)
		optionFare := math.Max(optionMin, optionBase+distanceKm*optionRate)
		optionFare = math.Round(math.Max(optionMin, optionFare*optionMultiplier)*100) / 100
		tag := "Alternative"
		reason := "Balanced option for this route"
		if vehicle == recommended {
			tag = "Recommended"
			if weather.Available && weather.RainLevel != "none" {
				reason = "More weather protection in rainy conditions"
			} else {
				reason = "Lowest estimated fare"
			}
		} else if vehicle == "Bike" {
			tag = "Lowest fare"
			reason = "Lowest-cost option; consider weather before choosing"
		}
		options = append(options, VehicleRecommendation{VehicleType: vehicle, EstimatedFare: optionFare, Tag: tag, Reason: reason})
	}

	return EstimateResponse{
		Status:     "success",
		DistanceKm: distanceKm,
		Fare:       fare,
		Vehicle:    req.Vehicle,
		Weather:    weather,
		FareAdjustment: FareAdjustment{
			Multiplier: selectedMultiplier,
			Percent:    adjustmentPercent,
			Reason:     adjustmentReason,
		},
		RecommendedVehicle:     recommended,
		VehicleRecommendations: options,
	}
}

func ratesForVehicle(vehicle string) (float64, float64, float64) {
	v := strings.ToLower(strings.TrimSpace(vehicle))
	switch {
	case strings.Contains(v, "bike"), strings.Contains(v, "moto"):
		return 25, 8, 30
	case strings.Contains(v, "auto"):
		return 35, 12, 40
	case strings.Contains(v, "cab"), strings.Contains(v, "car"), strings.Contains(v, "sedan"):
		return 50, 15, 70
	default:
		return 45, 14, 50
	}
}

type rainFarePolicy struct {
	BikeDiscount      int
	LightSurcharge    int
	ModerateSurcharge int
	HeavySurcharge    int
}

func (s *Service) getRainFarePolicy() rainFarePolicy {
	now := time.Now()
	s.weatherFareMu.RLock()
	if now.Before(s.weatherFarePolicyExpires) {
		policy := s.weatherFarePolicy
		s.weatherFareMu.RUnlock()
		return policy
	}
	s.weatherFareMu.RUnlock()

	policy := rainFarePolicy{
		BikeDiscount:      configuredPercent("RAIN_BIKE_DISCOUNT_PERCENT", 5),
		LightSurcharge:    configuredPercent("RAIN_CAR_SURCHARGE_LIGHT_PERCENT", 5),
		ModerateSurcharge: configuredPercent("RAIN_CAR_SURCHARGE_MODERATE_PERCENT", 10),
		HeavySurcharge:    configuredPercent("RAIN_CAR_SURCHARGE_HEAVY_PERCENT", 15),
	}
	if s.store != nil && s.store.db != nil {
		rows, err := s.store.db.Query(`SELECT key, value FROM platform_settings WHERE key IN (
			'rain_bike_discount_percent',
			'rain_car_surcharge_light_percent',
			'rain_car_surcharge_moderate_percent',
			'rain_car_surcharge_heavy_percent'
		)`)
		if err == nil {
			for rows.Next() {
				var key, value string
				if rows.Scan(&key, &value) != nil {
					continue
				}
				percent, parseErr := strconv.Atoi(strings.TrimSpace(value))
				if parseErr != nil || percent < 0 || percent > 30 {
					continue
				}
				switch key {
				case "rain_bike_discount_percent":
					policy.BikeDiscount = percent
				case "rain_car_surcharge_light_percent":
					policy.LightSurcharge = percent
				case "rain_car_surcharge_moderate_percent":
					policy.ModerateSurcharge = percent
				case "rain_car_surcharge_heavy_percent":
					policy.HeavySurcharge = percent
				}
			}
			rows.Close()
		}
	}
	s.weatherFareMu.Lock()
	s.weatherFarePolicy = policy
	s.weatherFarePolicyExpires = now.Add(30 * time.Second)
	s.weatherFareMu.Unlock()
	return policy
}

func fareMultiplier(vehicle string, weather WeatherSnapshot, policy rainFarePolicy) float64 {
	if !weather.Available || weather.RainLevel == "none" || weather.RainLevel == "unknown" {
		return 1
	}
	if isBike(vehicle) {
		return 1 - float64(policy.BikeDiscount)/100
	}
	if isCar(vehicle) {
		percent := 5
		switch weather.RainLevel {
		case "moderate":
			percent = policy.ModerateSurcharge
		case "heavy":
			percent = policy.HeavySurcharge
		default:
			percent = policy.LightSurcharge
		}
		return 1 + float64(percent)/100
	}
	return 1
}

func configuredPercent(key string, fallback int) int {
	value, err := strconv.Atoi(strings.TrimSpace(os.Getenv(key)))
	if err != nil || value < 0 || value > 30 {
		return fallback
	}
	return value
}

func isBike(vehicle string) bool {
	v := strings.ToLower(strings.TrimSpace(vehicle))
	return strings.Contains(v, "bike") || strings.Contains(v, "moto")
}

func isCar(vehicle string) bool {
	v := strings.ToLower(strings.TrimSpace(vehicle))
	return strings.Contains(v, "cab") || strings.Contains(v, "car") || strings.Contains(v, "sedan")
}

// PriceRoute is an alias for Estimate.
func (s *Service) PriceRoute(req EstimateRequest) (float64, float64) {
	return s.Estimate(req)
}

// CreateRide registers a new ride request and returns authentic database identifiers.
func (s *Service) CreateRide(req RideRequest) (CreateRideResult, error) {
	phone := s.normalize(req.Phone)
	req.Phone = phone
	estimate := s.EstimateDetailed(EstimateRequest{
		PickupLat: req.PickupLat,
		PickupLng: req.PickupLng,
		DropLat:   req.DropLat,
		DropLng:   req.DropLng,
		Vehicle:   req.Vehicle,
	})
	req.DistanceKm = estimate.DistanceKm
	req.Fare = estimate.Fare

	if err := s.store.EnsureCustomer(phone); err != nil {
		// Log but continue; customer might already exist
	}

	pickupOTP := fmt.Sprintf("%04d", rand.Intn(9000)+1000)

	id, err := s.store.CreateRide(req, pickupOTP)
	if err != nil {
		return CreateRideResult{}, err
	}

	if s.dispatch != nil {
		go s.dispatch(id, req.PickupAddress, req.Vehicle)
	}

	return CreateRideResult{
		RideID:     id,
		PickupOTP:  pickupOTP,
		Fare:       req.Fare,
		DistanceKm: req.DistanceKm,
	}, nil
}

// OpenRide is an alias for CreateRide.
func (s *Service) OpenRide(req RideRequest) (CreateRideResult, error) {
	return s.CreateRide(req)
}

// MatchRide dispatches a driver to the ride request.
func (s *Service) MatchRide(req MatchRequest) (MatchRideResult, error) {
	driverID, err := s.store.MatchRide(req)
	if err != nil {
		return MatchRideResult{}, err
	}

	return MatchRideResult{
		DriverID: driverID,
	}, nil
}

// PairRide is an alias for MatchRide.
func (s *Service) PairRide(req MatchRequest) (MatchRideResult, error) {
	return s.MatchRide(req)
}

// GetRideStatus returns real operational ride state without boolean inversion.
func (s *Service) GetRideStatus(rideID string) (RideStatusResult, error) {
	return s.store.GetRideStatus(rideID)
}

// InspectRide is an alias for GetRideStatus.
func (s *Service) InspectRide(req StatusRequest) (RideStatusResult, error) {
	return s.GetRideStatus(req.RideID)
}

// CancelRide handles customer cancellation.
func (s *Service) CancelRide(req RideCancelRequest) (string, error) {
	info, err := s.store.GetRideForCancellation(req.RideID)
	if err != nil {
		return "", err
	}

	requester := s.normalize(req.Phone)
	owner := s.normalize(info.CustomerPhone)

	if requester != "" && owner != "" && requester != owner {
		return "", fmt.Errorf("unauthorized cancellation attempt")
	}

	rows, err := s.store.CancelRide(req.RideID)
	if err != nil {
		return "", err
	}
	if rows == 0 {
		return "", fmt.Errorf("ride cannot be cancelled (already completed or cancelled)")
	}

	return "cancelled", nil
}

// AbortRide is an alias for CancelRide.
func (s *Service) AbortRide(req RideCancelRequest) (string, error) {
	return s.CancelRide(req)
}

// UpdateRidePayment records payment details for the ride.
func (s *Service) UpdateRidePayment(req RidePaymentRequest) error {
	return s.store.UpdateRidePayment(req)
}
