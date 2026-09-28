package parcel

import (
	"fmt"
	"math"
)

// PricingEngine handles authoritative backend parcel fare calculation.
type PricingEngine struct {
	repository *Repository
}

func NewPricingEngine(repository *Repository) *PricingEngine {
	return &PricingEngine{
		repository: repository,
	}
}

// CalculateFare calculates the authoritative parcel fare.
//
// Formula:
//
// Base Fare
// + Distance Charge
// + Weight Charge
// + Size Charge
// + Additional Fees
// - Discount
// - Coins
// = Final Fare
func (p *PricingEngine) CalculateFare(
	req EstimateParcelRequest,
	vehicleType string,
	discount float64,
	coinsToUse float64,
) (FareBreakdown, error) {

	if err := validatePricingRequest(req); err != nil {
		return FareBreakdown{}, err
	}

	rule, err := p.repository.GetPricingRule(vehicleType)
	if err != nil {
		return FareBreakdown{}, fmt.Errorf("get parcel pricing rule: %w", err)
	}

	distanceKM := calculateDistanceKM(
		req.PickupLat,
		req.PickupLng,
		req.DropLat,
		req.DropLng,
	)

	baseFare := getFloat(rule, "base_fare")
	perKMCharge := getFloat(rule, "per_km_charge")
	perKGCharge := getFloat(rule, "per_kg_charge")
	sizeCharge := getFloat(rule, "size_charge")
	additionalFee := getFloat(rule, "additional_fee")
	minimumFare := getFloat(rule, "minimum_fare")

	distanceCharge := distanceKM * perKMCharge
	weightCharge := req.Weight * perKGCharge

	// Current pricing rule defines size_charge as a configurable
	// parcel-level size fee when dimensions are supplied.
	calculatedSizeCharge := 0.0

	if req.Length > 0 || req.Width > 0 || req.Height > 0 {
		calculatedSizeCharge = sizeCharge
	}

	grossFare :=
		baseFare +
			distanceCharge +
			weightCharge +
			calculatedSizeCharge +
			additionalFee

	if grossFare < minimumFare {
		grossFare = minimumFare
	}

	if discount < 0 {
		discount = 0
	}

	if coinsToUse < 0 {
		coinsToUse = 0
	}

	if discount > grossFare {
		discount = grossFare
	}

	amountAfterDiscount := grossFare - discount

	if coinsToUse > amountAfterDiscount {
		coinsToUse = amountAfterDiscount
	}

	finalFare := amountAfterDiscount - coinsToUse

	return FareBreakdown{
		DistanceKM:     roundMoney(distanceKM),
		BaseFare:       roundMoney(baseFare),
		DistanceCharge: roundMoney(distanceCharge),
		WeightCharge:   roundMoney(weightCharge),
		SizeCharge:     roundMoney(calculatedSizeCharge),
		AdditionalFees: roundMoney(additionalFee),
		Discount:       roundMoney(discount),
		CoinsUsed:      roundMoney(coinsToUse),
		FinalFare:      roundMoney(finalFare),
	}, nil
}

func validatePricingRequest(req EstimateParcelRequest) error {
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

	if req.PackageCount <= 0 {
		return fmt.Errorf(
			"%w: package count must be greater than zero",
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

	if req.CoinsToUse < 0 {
		return fmt.Errorf(
			"%w: coins cannot be negative",
			ErrInvalidParcelRequest,
		)
	}

	return nil
}

// calculateDistanceKM calculates the straight-line distance between
// pickup and destination using the Haversine formula.
func calculateDistanceKM(
	lat1 float64,
	lon1 float64,
	lat2 float64,
	lon2 float64,
) float64 {

	const earthRadiusKM = 6371.0

	lat1Rad := lat1 * math.Pi / 180
	lat2Rad := lat2 * math.Pi / 180

	dLat := (lat2 - lat1) * math.Pi / 180
	dLon := (lon2 - lon1) * math.Pi / 180

	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1Rad)*
			math.Cos(lat2Rad)*
			math.Sin(dLon/2)*
			math.Sin(dLon/2)

	c := 2 * math.Atan2(
		math.Sqrt(a),
		math.Sqrt(1-a),
	)

	return earthRadiusKM * c
}

func getFloat(values map[string]interface{}, key string) float64 {
	value, ok := values[key]
	if !ok || value == nil {
		return 0
	}

	switch v := value.(type) {
	case float64:
		return v
	case float32:
		return float64(v)
	case int:
		return float64(v)
	case int64:
		return float64(v)
	default:
		return 0
	}
}

func roundMoney(value float64) float64 {
	return math.Round(value*100) / 100
}
