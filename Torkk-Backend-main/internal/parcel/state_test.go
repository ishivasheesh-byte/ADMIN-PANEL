package parcel

import (
	"testing"
)

func TestValidateTransition(t *testing.T) {
	// Valid lifecycle transitions
	validFlow := []struct {
		from ParcelStatus
		to   ParcelStatus
	}{
		{ParcelStatusBooked, ParcelStatusSearchingDriver},
		{ParcelStatusSearchingDriver, ParcelStatusDriverAssigned},
		{ParcelStatusDriverAssigned, ParcelStatusDriverArriving},
		{ParcelStatusDriverArriving, ParcelStatusPickupVerification},
		{ParcelStatusPickupVerification, ParcelStatusPickedUp},
		{ParcelStatusPickedUp, ParcelStatusInTransit},
		{ParcelStatusInTransit, ParcelStatusArrivedAtDestination},
		{ParcelStatusArrivedAtDestination, ParcelStatusDeliveryVerification},
		{ParcelStatusDeliveryVerification, ParcelStatusDelivered},
		{ParcelStatusDelivered, ParcelStatusCompleted},
		{ParcelStatusBooked, ParcelStatusCancelled},
		{ParcelStatusSearchingDriver, ParcelStatusCancelled},
		{ParcelStatusDriverAssigned, ParcelStatusCancelled},
	}

	for _, tt := range validFlow {
		t.Run(string(tt.from)+"->"+string(tt.to), func(t *testing.T) {
			if err := ValidateTransition(tt.from, tt.to); err != nil {
				t.Fatalf("expected transition %s -> %s to be valid, got: %v", tt.from, tt.to, err)
			}
		})
	}

	// Invalid transitions
	invalidFlow := []struct {
		from ParcelStatus
		to   ParcelStatus
	}{
		{ParcelStatusBooked, ParcelStatusDelivered},
		{ParcelStatusCompleted, ParcelStatusBooked},
		{ParcelStatusCancelled, ParcelStatusInTransit},
		{ParcelStatusCompleted, ParcelStatusCancelled},
	}

	for _, tt := range invalidFlow {
		t.Run("invalid_"+string(tt.from)+"->"+string(tt.to), func(t *testing.T) {
			if err := ValidateTransition(tt.from, tt.to); err == nil {
				t.Fatalf("expected transition %s -> %s to be invalid", tt.from, tt.to)
			}
		})
	}
}

func TestCompleteParcelLifecycleFlow(t *testing.T) {
	// Full flow verification: Booked -> Searching -> Assigned -> Arriving -> PickupVerification -> PickedUp -> InTransit -> Arrived -> DeliveryVerification -> Delivered -> Completed
	flow := []ParcelStatus{
		ParcelStatusBooked,
		ParcelStatusSearchingDriver,
		ParcelStatusDriverAssigned,
		ParcelStatusDriverArriving,
		ParcelStatusPickupVerification,
		ParcelStatusPickedUp,
		ParcelStatusInTransit,
		ParcelStatusArrivedAtDestination,
		ParcelStatusDeliveryVerification,
		ParcelStatusDelivered,
		ParcelStatusCompleted,
	}

	for i := 0; i < len(flow)-1; i++ {
		current := flow[i]
		next := flow[i+1]
		if err := ValidateTransition(current, next); err != nil {
			t.Fatalf("flow broken at step %d: %s -> %s: %v", i, current, next, err)
		}
	}
}
