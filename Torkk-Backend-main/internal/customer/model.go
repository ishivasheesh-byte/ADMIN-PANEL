package customer

import "time"

type RideHistoryItem struct {
	ID            int     `json:"id"`
	DropAddress   string  `json:"drop_address"`
	Fare          float64 `json:"fare"`
	Status        string  `json:"status"`
	Date          string  `json:"date"`
}

type rideHistoryRow struct {
	ID            int
	PickupAddress string
	Fare          float64
	Status        string
	CreatedAt     time.Time
}

type Location struct {
	Latitude  int
	Longitude int
}
