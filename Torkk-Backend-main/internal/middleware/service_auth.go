package middleware

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

type contextKey string

const (
	requestIDKey   contextKey = "requestID"
	adminIDKey     contextKey = "adminID"
	adminRoleKey   contextKey = "adminRole"
	adminEmailKey  contextKey = "adminEmail"
	serviceNameKey contextKey = "serviceName"
)

// GetRequestID returns the request ID from the context.
func GetRequestID(ctx context.Context) string {
	if val, ok := ctx.Value(requestIDKey).(string); ok {
		return val
	}
	return ""
}

// GetAdminID returns the authenticated admin ID from the context.
func GetAdminID(ctx context.Context) string {
	if val, ok := ctx.Value(adminIDKey).(string); ok {
		return val
	}
	return ""
}

// GetAdminRole returns the authenticated admin role from the context.
func GetAdminRole(ctx context.Context) string {
	if val, ok := ctx.Value(adminRoleKey).(string); ok {
		return val
	}
	return ""
}

// GetAdminEmail returns the authenticated admin email from the context.
func GetAdminEmail(ctx context.Context) string {
	if val, ok := ctx.Value(adminEmailKey).(string); ok {
		return val
	}
	return ""
}

// GetServiceName returns the verified service name from the context.
func GetServiceName(ctx context.Context) string {
	if val, ok := ctx.Value(serviceNameKey).(string); ok {
		return val
	}
	return ""
}

func generateRequestID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return fmt.Sprintf("torkk-gen-%d-%s", time.Now().UnixMilli(), hex.EncodeToString(b))
}

type authErrorEnvelope struct {
	Success   bool   `json:"success"`
	Code      string `json:"code"`
	Message   string `json:"message"`
	RequestID string `json:"requestId,omitempty"`
}

func sendAuthError(w http.ResponseWriter, status int, code, message, reqID string) {
	w.Header().Set("Content-Type", "application/json")
	if reqID != "" {
		w.Header().Set("X-Request-ID", reqID)
	}
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(authErrorEnvelope{
		Success:   false,
		Code:      code,
		Message:   message,
		RequestID: reqID,
	})
}

// ServiceAuth returns a middleware validating service-to-service communication.
func ServiceAuth(expectedToken string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			// Extract or generate request ID
			reqID := strings.TrimSpace(r.Header.Get("X-Request-ID"))
			if reqID == "" {
				reqID = generateRequestID()
			}
			w.Header().Set("X-Request-ID", reqID)

			// 1. Verify X-Service-Name header
			serviceName := strings.TrimSpace(r.Header.Get("X-Service-Name"))
			if serviceName == "" || serviceName != "admin-backend" {
				sendAuthError(w, http.StatusForbidden, "FORBIDDEN_SERVICE", "Invalid or unauthorized service name", reqID)
				return
			}

			// 2. Verify Authorization Bearer token
			authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
			if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
				sendAuthError(w, http.StatusUnauthorized, "UNAUTHORIZED_SERVICE", "Missing or invalid service authorization token", reqID)
				return
			}

			token := strings.TrimPrefix(authHeader, "Bearer ")
			token = strings.TrimSpace(token)

			if expectedToken == "" || subtle.ConstantTimeCompare([]byte(token), []byte(expectedToken)) != 1 {
				sendAuthError(w, http.StatusUnauthorized, "UNAUTHORIZED_SERVICE", "Missing or invalid service authorization token", reqID)
				return
			}

			// 3. Inject context values
			ctx := context.WithValue(r.Context(), requestIDKey, reqID)
			ctx = context.WithValue(ctx, serviceNameKey, serviceName)

			if adminID := strings.TrimSpace(r.Header.Get("X-Admin-ID")); adminID != "" {
				ctx = context.WithValue(ctx, adminIDKey, adminID)
			}
			if adminRole := strings.TrimSpace(r.Header.Get("X-Admin-Role")); adminRole != "" {
				ctx = context.WithValue(ctx, adminRoleKey, adminRole)
			}
			if adminEmail := strings.TrimSpace(r.Header.Get("X-Admin-Email")); adminEmail != "" {
				ctx = context.WithValue(ctx, adminEmailKey, adminEmail)
			}

			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}
