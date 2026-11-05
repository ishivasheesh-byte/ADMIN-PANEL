package middleware

import (
	"crypto/subtle"
	"encoding/json"
	"net/http"
	"strings"
)

// InternalAPIKey protects service endpoints using the shared X-Internal-API-Key header.
func InternalAPIKey(expectedKey string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.TrimSpace(expectedKey) == "" {
			writeInternalAPIKeyError(w, http.StatusServiceUnavailable, "INTERNAL_AUTH_UNAVAILABLE", "Internal API authentication is not configured.")
			return
		}
		provided := strings.TrimSpace(r.Header.Get("X-Internal-API-Key"))
		if provided == "" || subtle.ConstantTimeCompare([]byte(provided), []byte(expectedKey)) != 1 {
			writeInternalAPIKeyError(w, http.StatusUnauthorized, "UNAUTHORIZED", "A valid internal API key is required.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeInternalAPIKeyError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"success": false,
		"code":    code,
		"message": message,
	})
}
