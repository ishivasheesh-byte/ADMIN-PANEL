package main

import (
	"bytes"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
)

func notifyDriversNewRide(rideID int, pickupAddress, vehicleType string) {
	rows, err := db.Query(`
		SELECT fcm_token, COALESCE(vehicle_type, '')
		FROM drivers
		WHERE COALESCE(is_active, TRUE) = TRUE
		  AND COALESCE(is_online, FALSE) = TRUE
		  AND fcm_token IS NOT NULL
		  AND fcm_token <> ''
	`)
	if err != nil {
		log.Printf("FCM notify: query failed: %v", err)
		return
	}
	defer rows.Close()

	var tokens []string
	for rows.Next() {
		var token, driverVehicleType string
		if err := rows.Scan(&token, &driverVehicleType); err != nil {
			continue
		}
		if token == "" || !vehicleTypesMatch(driverVehicleType, vehicleType) {
			continue
		}
		tokens = append(tokens, token)
	}
	if len(tokens) == 0 {
		log.Printf("FCM notify: no online driver tokens for ride %d", rideID)
		return
	}

	title := "New ride request"
	body := "Open TORKK Driver to accept the ride"
	if strings.TrimSpace(pickupAddress) != "" {
		body = "Pickup: " + pickupAddress
	}
	if strings.TrimSpace(vehicleType) != "" {
		body = body + " · " + vehicleType
	}

	sendFCMToTokens(tokens, title, body, map[string]string{
		"type":    "new_ride",
		"ride_id": strconv.Itoa(rideID),
		"title":   title,
		"body":    body,
	})
}

func sendFCMToTokens(tokens []string, title, body string, data map[string]string) {
	serverKey := strings.TrimSpace(cfg.FCMServerKey)
	if serverKey == "" {
		log.Printf("FCM_SERVER_KEY not set — skip push to %d tokens (driver background service still alerts)", len(tokens))
		return
	}

	// Legacy FCM HTTP API (chunk in batches of 500).
	const batchSize = 500
	for i := 0; i < len(tokens); i += batchSize {
		end := i + batchSize
		if end > len(tokens) {
			end = len(tokens)
		}
		batch := tokens[i:end]
		payload := map[string]interface{}{
			"registration_ids":  batch,
			"priority":          "high",
			"content_available": true,
			"notification": map[string]interface{}{
				"title":              title,
				"body":               body,
				"sound":              "ride_alert",
				"android_channel_id": "ride_requests",
				"click_action":       "FLUTTER_NOTIFICATION_CLICK",
			},
			"data": data,
		}
		bodyBytes, err := json.Marshal(payload)
		if err != nil {
			log.Printf("FCM encode error: %v", err)
			continue
		}
		req, err := http.NewRequest(http.MethodPost, "https://fcm.googleapis.com/fcm/send", bytes.NewReader(bodyBytes))
		if err != nil {
			log.Printf("FCM request build error: %v", err)
			continue
		}
		req.Header.Set("Authorization", "key="+serverKey)
		req.Header.Set("Content-Type", "application/json")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			log.Printf("FCM send error: %v", err)
			continue
		}
		respBody, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		log.Printf("FCM send status=%d body=%s", resp.StatusCode, string(respBody))
	}
}
