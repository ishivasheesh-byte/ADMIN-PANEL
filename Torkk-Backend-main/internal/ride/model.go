package ride

type CreateRideResult struct {
	RideID    int
}

type MatchRideResult struct {
	DriverID int
}

type RideStatusResult struct {
	Status         string
	DriverID       int64
	DriverIDValid  bool

	IsPickedUp bool
	IsDropped  bool

	PickupOTP    string
	PickupOTPValid bool

	PaymentMethod      string
	PaymentMethodValid bool

	TransactionID      string
	TransactionIDValid bool

	UpiID      string
	UpiIDValid bool

	PickupLat      float64
	PickupLatValid bool

	PickupLng      float64
	PickupLngValid bool

	PickupAddress      string
	PickupAddressValid bool

	DropLat      float64
	DropLatValid bool

	DriverPlateNumber string
	DriverPlateValid  bool

	DriverVehicleModel string
	DriverVehicleValid bool

	DriverLat      float64
	DriverLatValid bool

	DriverLng      float64
	DriverLngValid bool
}

type RideCancelInfo struct {
	CustomerPhone string
}
