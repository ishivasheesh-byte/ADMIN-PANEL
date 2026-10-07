package admin

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

// VehicleFareItem defines a vehicle fare pricing slab.
type VehicleFareItem struct {
	ID                 string   `json:"id,omitempty"`
	Region             string   `json:"region"`
	VehicleType        string   `json:"vehicleType"`
	BaseFare           float64  `json:"baseFare"`
	PerKm              float64  `json:"perKm"`
	SpecialRuleEnabled bool     `json:"specialRuleEnabled"`
	SpecialDistance    *float64 `json:"specialDistance,omitempty"`
	SpecialBaseFare    *float64 `json:"specialBaseFare,omitempty"`
	SpecialPerKm       *float64 `json:"specialPerKm,omitempty"`
	IsActive           bool     `json:"isActive"`
}

// RegionFareSettingsItem defines regional charges (waiting, night, toll).
type RegionFareSettingsItem struct {
	Region             string  `json:"region"`
	WaitingCharge      float64 `json:"waitingCharge"`
	FreeWaitingMinutes int     `json:"freeWaitingMinutes"`
	NightChargeEnabled bool    `json:"nightChargeEnabled"`
	NightPercentage    float64 `json:"nightPercentage"`
	NightStartTime     string  `json:"nightStartTime"`
	NightEndTime       string  `json:"nightEndTime"`
	PlatformFeeMin     float64 `json:"platformFeeMin"`
	PlatformFeeMax     float64 `json:"platformFeeMax"`
	TollMode           string  `json:"tollMode"`
	FixedTollAmount    float64 `json:"fixedTollAmount"`
	IsActive           bool    `json:"isActive"`
}

// UpdatePricingRequest contains fare slabs and regional settings.
type UpdatePricingRequest struct {
	RegionSettings *RegionFareSettingsItem `json:"regionSettings,omitempty"`
	VehicleFares   []VehicleFareItem       `json:"vehicleFares,omitempty"`
}

// GetPricingHandler fetches active fare rates and rules.
func GetPricingHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		region := r.URL.Query().Get("region")
		if region == "" {
			region = "Delhi NCR"
		}

		// Query vehicle fares
		rows, err := db.QueryContext(r.Context(), `
			SELECT id, region, vehicle_type, base_fare, per_km, 
			       COALESCE(special_rule_enabled, false), special_distance, special_base_fare, special_per_km, is_active
			FROM vehicle_fares
			WHERE region = $1 AND is_active = true
			ORDER BY created_at ASC
		`, region)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_ERROR", fmt.Sprintf("Failed to query vehicle fares: %v", err))
			return
		}
		defer rows.Close()

		fares := []VehicleFareItem{}
		for rows.Next() {
			var vf VehicleFareItem
			var sDist, sBase, sPerKm sql.NullFloat64
			err := rows.Scan(
				&vf.ID, &vf.Region, &vf.VehicleType, &vf.BaseFare, &vf.PerKm,
				&vf.SpecialRuleEnabled, &sDist, &sBase, &sPerKm, &vf.IsActive,
			)
			if err == nil {
				if sDist.Valid {
					vf.SpecialDistance = &sDist.Float64
				}
				if sBase.Valid {
					vf.SpecialBaseFare = &sBase.Float64
				}
				if sPerKm.Valid {
					vf.SpecialPerKm = &sPerKm.Float64
				}
				fares = append(fares, vf)
			}
		}

		// Query region settings
		var rs RegionFareSettingsItem
		rs.Region = region
		err = db.QueryRowContext(r.Context(), `
			SELECT waiting_charge, free_waiting_minutes, night_charge_enabled, night_percentage,
			       night_start_time, night_end_time, platform_fee_min, platform_fee_max, toll_mode, fixed_toll_amount, is_active
			FROM region_fare_settings
			WHERE region = $1
		`, region).Scan(
			&rs.WaitingCharge, &rs.FreeWaitingMinutes, &rs.NightChargeEnabled, &rs.NightPercentage,
			&rs.NightStartTime, &rs.NightEndTime, &rs.PlatformFeeMin, &rs.PlatformFeeMax, &rs.TollMode, &rs.FixedTollAmount, &rs.IsActive,
		)
		if err == sql.ErrNoRows {
			rs.IsActive = true
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"region":         region,
			"vehicleFares":   fares,
			"regionSettings": rs,
		}, "Pricing retrieved successfully")
	}
}

// UpdatePricingHandler updates fare slabs and regional fare parameters authoritatively.
func UpdatePricingHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut && r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		var req UpdatePricingRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		// Upsert vehicle fares
		for _, vf := range req.VehicleFares {
			if vf.VehicleType == "" || vf.BaseFare < 0 || vf.PerKm <= 0 {
				continue
			}
			reg := vf.Region
			if reg == "" {
				reg = "Delhi NCR"
			}
			_, _ = db.ExecContext(r.Context(), `
				INSERT INTO vehicle_fares (id, region, vehicle_type, base_fare, per_km, is_active, created_at, updated_at)
				VALUES (gen_random_uuid()::text, $1, $2, $3, $4, true, NOW(), NOW())
				ON CONFLICT (region, vehicle_type) DO UPDATE SET
					base_fare = EXCLUDED.base_fare,
					per_km = EXCLUDED.per_km,
					updated_at = NOW()
			`, reg, vf.VehicleType, vf.BaseFare, vf.PerKm)
		}

		// Upsert region fare settings
		if req.RegionSettings != nil {
			rs := req.RegionSettings
			reg := rs.Region
			if reg == "" {
				reg = "Delhi NCR"
			}
			_, _ = db.ExecContext(r.Context(), `
				INSERT INTO region_fare_settings (id, region, waiting_charge, free_waiting_minutes, night_charge_enabled, night_percentage, is_active, created_at, updated_at)
				VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, true, NOW(), NOW())
				ON CONFLICT (region) DO UPDATE SET
					waiting_charge = EXCLUDED.waiting_charge,
					free_waiting_minutes = EXCLUDED.free_waiting_minutes,
					night_charge_enabled = EXCLUDED.night_charge_enabled,
					night_percentage = EXCLUDED.night_percentage,
					updated_at = NOW()
			`, reg, rs.WaitingCharge, rs.FreeWaitingMinutes, rs.NightChargeEnabled, rs.NightPercentage)
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"updatedAt": time.Now().UTC().Format(time.RFC3339),
		}, "Pricing updated successfully")
	}
}
