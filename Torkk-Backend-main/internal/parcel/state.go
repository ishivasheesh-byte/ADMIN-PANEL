package parcel

import (
	"fmt"
)

// validTransitions defines permissible parcel lifecycle state changes.
var validTransitions = map[ParcelStatus][]ParcelStatus{
	ParcelStatusBooked: {
		ParcelStatusSearchingDriver,
		ParcelStatusDriverAssigned,
		ParcelStatusCancelled,
	},
	ParcelStatusSearchingDriver: {
		ParcelStatusDriverAssigned,
		ParcelStatusCancelled,
	},
	ParcelStatusDriverAssigned: {
		ParcelStatusDriverArriving,
		ParcelStatusPickupVerification,
		ParcelStatusCancelled,
	},
	ParcelStatusDriverArriving: {
		ParcelStatusPickupVerification,
		ParcelStatusPickedUp,
		ParcelStatusCancelled,
	},
	ParcelStatusPickupVerification: {
		ParcelStatusPickedUp,
		ParcelStatusCancelled,
	},
	ParcelStatusPickedUp: {
		ParcelStatusInTransit,
	},
	ParcelStatusInTransit: {
		ParcelStatusArrivedAtDestination,
		ParcelStatusDeliveryVerification,
		ParcelStatusDelivered,
		ParcelStatusDeliveryFailed,
		ParcelStatusReturnRequired,
	},
	ParcelStatusArrivedAtDestination: {
		ParcelStatusDeliveryVerification,
		ParcelStatusDelivered,
		ParcelStatusDeliveryFailed,
	},
	ParcelStatusDeliveryVerification: {
		ParcelStatusDelivered,
		ParcelStatusDeliveryFailed,
	},
	ParcelStatusDelivered: {
		ParcelStatusCompleted,
		ParcelStatusDisputed,
	},
	ParcelStatusDeliveryFailed: {
		ParcelStatusReturnRequired,
		ParcelStatusReturned,
	},
	ParcelStatusReturnRequired: {
		ParcelStatusReturnInProgress,
		ParcelStatusReturned,
	},
	ParcelStatusReturnInProgress: {
		ParcelStatusReturned,
	},
}

// ValidateTransition verifies whether moving from current to next status is permitted.
func ValidateTransition(current, next ParcelStatus) error {
	if current == next {
		return nil
	}

	allowed, exists := validTransitions[current]
	if !exists {
		return fmt.Errorf("no transitions allowed from terminal status %s", current)
	}

	for _, s := range allowed {
		if s == next {
			return nil
		}
	}

	return fmt.Errorf("invalid parcel state transition from %s to %s", current, next)
}
