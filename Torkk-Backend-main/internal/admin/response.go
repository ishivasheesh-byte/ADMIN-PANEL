package admin

import (
	"encoding/json"
	"net/http"

	"backend/internal/middleware"
)

// SuccessResponse defines the standard JSON envelope for successful admin operations.
type SuccessResponse struct {
	Success   bool        `json:"success"`
	Data      interface{} `json:"data,omitempty"`
	Message   string      `json:"message,omitempty"`
	RequestID string      `json:"requestId,omitempty"`
}

// ErrorResponse defines the standard JSON envelope for admin operation errors.
type ErrorResponse struct {
	Success   bool   `json:"success"`
	Code      string `json:"code"`
	Message   string `json:"message"`
	RequestID string `json:"requestId,omitempty"`
}

// JSON sends a JSON success response with the standard envelope.
func JSON(w http.ResponseWriter, r *http.Request, status int, data interface{}, message string) {
	reqID := middleware.GetRequestID(r.Context())
	if reqID == "" {
		reqID = r.Header.Get("X-Request-ID")
	}

	w.Header().Set("Content-Type", "application/json")
	if reqID != "" {
		w.Header().Set("X-Request-ID", reqID)
	}
	w.WriteHeader(status)

	_ = json.NewEncoder(w).Encode(SuccessResponse{
		Success:   true,
		Data:      data,
		Message:   message,
		RequestID: reqID,
	})
}

// Error sends a JSON error response with the standard envelope.
func Error(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	reqID := middleware.GetRequestID(r.Context())
	if reqID == "" {
		reqID = r.Header.Get("X-Request-ID")
	}

	w.Header().Set("Content-Type", "application/json")
	if reqID != "" {
		w.Header().Set("X-Request-ID", reqID)
	}
	w.WriteHeader(status)

	_ = json.NewEncoder(w).Encode(ErrorResponse{
		Success:   false,
		Code:      code,
		Message:   message,
		RequestID: reqID,
	})
}
