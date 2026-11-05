package locationnotify

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const legacyFCMSendURL = "https://fcm.googleapis.com/fcm/send"

type FCMSender struct {
	ServerKey string
	Endpoint  string
	Client    *http.Client
}

func NewFCMSender(serverKey string) *FCMSender {
	return &FCMSender{
		ServerKey: strings.TrimSpace(serverKey),
		Endpoint:  legacyFCMSendURL,
		Client:    &http.Client{Timeout: 12 * time.Second},
	}
}

func (s *FCMSender) Send(ctx context.Context, tokens []string, title, body string, data map[string]string) ([]DeliveryResult, error) {
	if strings.TrimSpace(s.ServerKey) == "" {
		return nil, fmt.Errorf("FCM_SERVER_KEY is not configured")
	}
	if len(tokens) == 0 {
		return []DeliveryResult{}, nil
	}
	payload := map[string]interface{}{
		"registration_ids": tokens,
		"priority":         "high",
		"notification": map[string]interface{}{
			"title": title,
			"body":  body,
		},
		"data": data,
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("encode FCM payload: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.Endpoint, bytes.NewReader(encoded))
	if err != nil {
		return nil, fmt.Errorf("build FCM request: %w", err)
	}
	req.Header.Set("Authorization", "key="+s.ServerKey)
	req.Header.Set("Content-Type", "application/json")
	client := s.Client
	if client == nil {
		client = &http.Client{Timeout: 12 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("send FCM request: %w", err)
	}
	defer resp.Body.Close()
	responseBody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("read FCM response: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("FCM HTTP status %d", resp.StatusCode)
	}
	var result struct {
		Results []struct {
			MessageID string `json:"message_id"`
			Error     string `json:"error"`
		} `json:"results"`
	}
	if err := json.Unmarshal(responseBody, &result); err != nil {
		return nil, fmt.Errorf("decode FCM response: %w", err)
	}
	if len(result.Results) != len(tokens) {
		return nil, fmt.Errorf("FCM result count %d did not match token count %d", len(result.Results), len(tokens))
	}
	deliveries := make([]DeliveryResult, len(result.Results))
	for i, item := range result.Results {
		if item.Error == "" && item.MessageID != "" {
			deliveries[i].Success = true
			continue
		}
		deliveries[i].Error = item.Error
		switch item.Error {
		case "InvalidRegistration", "NotRegistered", "MismatchSenderId":
			deliveries[i].Permanent = true
		}
		if deliveries[i].Error == "" {
			deliveries[i].Error = "FCM response did not include message_id or error"
		}
	}
	return deliveries, nil
}
