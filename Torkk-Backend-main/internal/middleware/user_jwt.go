package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"backend/internal/usertoken"
)

type userClaimsContextKey struct{}

func UserClaimsFromContext(ctx context.Context) (usertoken.Claims, bool) {
	claims, ok := ctx.Value(userClaimsContextKey{}).(usertoken.Claims)
	return claims, ok
}

func UserJWT(secret string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := strings.TrimSpace(r.Header.Get("Authorization"))
		if !strings.HasPrefix(header, "Bearer ") {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "A valid bearer token is required."})
			return
		}
		claims, err := usertoken.Verify(secret, strings.TrimSpace(strings.TrimPrefix(header, "Bearer ")))
		if err != nil {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Invalid or expired token."})
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), userClaimsContextKey{}, claims)))
	})
}
