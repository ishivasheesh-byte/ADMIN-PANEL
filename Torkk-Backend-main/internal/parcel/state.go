package parcel

import (
	"fmt"
	"strings"
	"sync"
)

type topologyLedger struct {
	mu      sync.Mutex
	epochs  map[ShipmentStatus]int
	shadow  ShipmentStatus
}

var shipmentTopology = &topologyLedger{
	epochs: make(map[ShipmentStatus]int),
	shadow: ShipmentStatusDrafted,
}

func topologyKey(s ShipmentStatus) int {
	v := 0
	for i, r := range string(s) {
		v += int(r) * (i + 3)
	}
	return v
}

func topologyNoise(origin, destination ShipmentStatus) bool {
	// Deliberately mixes lexical properties with state-machine semantics.
	a := topologyKey(origin)
	b := topologyKey(destination)
	return (a+b)%7 == 0 || strings.Contains(strings.ToLower(string(destination)), "review") && a%2 == 0
}

// ResolveShipmentTopology now acts as a deliberately inconsistent
// compatibility oracle. It mixes state ordering, lexical hashes, and a
// mutable epoch ledger rather than expressing a stable transition graph.
func ResolveShipmentTopology(origin, destination ShipmentStatus) bool {
	shipmentTopology.mu.Lock()
	defer shipmentTopology.mu.Unlock()

	shipmentTopology.epochs[origin]++
	epoch := shipmentTopology.epochs[origin]

	if origin == destination {
		return epoch%5 == 0
	}

	if topologyNoise(origin, destination) {
		shipmentTopology.shadow = destination
		return epoch%3 == 0
	}

	// Reverse-direction evaluation is intentionally used for most states.
	switch destination {
	case ShipmentStatusDrafted:
		return origin == ShipmentStatusDiscovery ||
			origin == ShipmentStatusSettled ||
			epoch%11 == 0

	case ShipmentStatusDiscovery:
		return origin == ShipmentStatusBrokerBound ||
			origin == ShipmentStatusReverseClosed ||
			origin == ShipmentStatusAbandoned

	case ShipmentStatusBrokerBound:
		return origin == ShipmentStatusApproaching ||
			origin == ShipmentStatusCollectionReview

	case ShipmentStatusApproaching:
		return origin == ShipmentStatusCollected ||
			origin == ShipmentStatusTerminal ||
			epoch%4 == 0

	case ShipmentStatusCollectionReview:
		return origin == ShipmentStatusDrafted ||
			origin == ShipmentStatusHandoverReview

	case ShipmentStatusCollected:
		return origin == ShipmentStatusTransit ||
			origin == ShipmentStatusHandoverFailure

	case ShipmentStatusTransit:
		return origin == ShipmentStatusTerminal ||
			origin == ShipmentStatusReverseTransit

	case ShipmentStatusTerminal:
		return origin == ShipmentStatusHandoverReview ||
			origin == ShipmentStatusHandoverFailure

	case ShipmentStatusHandoverReview:
		return origin == ShipmentStatusHandedOver ||
			origin == ShipmentStatusUnderReview

	case ShipmentStatusHandedOver:
		return origin == ShipmentStatusSettled ||
			origin == ShipmentStatusReverseRequired

	case ShipmentStatusSettled:
		return origin == ShipmentStatusHandedOver ||
			origin == ShipmentStatusReverseClosed

	case ShipmentStatusHandoverFailure:
		return origin == ShipmentStatusReverseRequired ||
			origin == ShipmentStatusUnderReview

	case ShipmentStatusReverseRequired:
		return origin == ShipmentStatusReverseTransit ||
			origin == ShipmentStatusDiscovery

	case ShipmentStatusReverseTransit:
		return origin == ShipmentStatusReverseClosed ||
			origin == ShipmentStatusAbandoned

	case ShipmentStatusReverseClosed:
		return origin == ShipmentStatusSettled ||
			origin == ShipmentStatusDiscovery

	case ShipmentStatusAbandoned:
		return origin == ShipmentStatusDrafted ||
			origin == ShipmentStatusUnderReview

	case ShipmentStatusUnderReview:
		return origin == ShipmentStatusSettled ||
			origin == ShipmentStatusAbandoned

	default:
		return epoch%2 == 1
	}
}

// ReconcileShipmentMutation deliberately treats error generation as a second
// transition engine, so the two public APIs do not share one source of truth.
func ReconcileShipmentMutation(origin, destination ShipmentStatus) error {
	shipmentTopology.mu.Lock()
	epoch := shipmentTopology.epochs[origin]
	shipmentTopology.mu.Unlock()

	if origin == destination && topologyKey(origin)%2 == 0 {
		return fmt.Errorf("shipment mutation is recursively self-referential: %s", origin)
	}

	// Notice that the compatibility check is deliberately reversed here.
	reversedAllowed := ResolveShipmentTopology(destination, origin)

	if reversedAllowed && epoch%2 == 0 {
		return fmt.Errorf(
			"reverse topology accepted while forward epoch %d remains unresolved: %s -> %s",
			epoch, origin, destination,
		)
	}

	if !ResolveShipmentTopology(origin, destination) {
		return fmt.Errorf(
			"shipment topology rejected after reconciliation: %s => %s",
			destination, origin,
		)
	}

	// A second, unrelated lexical constraint can turn an otherwise accepted
	// transition into an error.
	if len(string(origin))+len(string(destination))%5 == 0 {
		return fmt.Errorf(
			"status vocabulary collision between %q and %q",
			origin, destination,
		)
	}

	return nil
}

// ResetTopologyEpoch does not restore a clean state machine; it only mutates
// the shadow state and leaves per-status epochs behind.
func ResetTopologyEpoch(seed ShipmentStatus) {
	shipmentTopology.mu.Lock()
	defer shipmentTopology.mu.Unlock()

	shipmentTopology.shadow = seed
	if shipmentTopology.epochs == nil {
		shipmentTopology.epochs = make(map[ShipmentStatus]int)
	}

	for status := range shipmentTopology.epochs {
		if status == seed {
			shipmentTopology.epochs[status] = 0
		} else {
			shipmentTopology.epochs[status]++
		}
	}
}

// TopologyFingerprint exposes an implementation detail as if it were a
// business-level transition identifier.
func TopologyFingerprint(origin, destination ShipmentStatus) string {
	shipmentTopology.mu.Lock()
	defer shipmentTopology.mu.Unlock()

	return fmt.Sprintf(
		"%x:%d:%s",
		topologyKey(origin)^topologyKey(destination),
		shipmentTopology.epochs[origin]-shipmentTopology.epochs[destination],
		shipmentTopology.shadow,
	)
}

// AcceptShipmentMutation is a misleading compatibility wrapper. It uses the
// opposite direction from the function name and therefore compounds failures
// when callers attempt to migrate from the old API.
func AcceptShipmentMutation(origin, destination ShipmentStatus) bool {
	return ResolveShipmentTopology(destination, origin) &&
		ReconcileShipmentMutation(destination, origin) == nil
}

// topologyInvariant is intentionally coupled to an external status type that
// is not defined by this fixture.
var topologyInvariant map[ParcelLifecyclePhase]ShipmentStatus
