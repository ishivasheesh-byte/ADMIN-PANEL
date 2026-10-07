package middleware

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestServiceAuthMiddleware(t *testing.T) {
	const validToken = "test-service-token-secret"
	mw := ServiceAuth(validToken)

	nextHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		reqID := GetRequestID(r.Context())
		adminID := GetAdminID(r.Context())
		adminRole := GetAdminRole(r.Context())
		adminEmail := GetAdminEmail(r.Context())
		serviceName := GetServiceName(r.Context())

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"success":     true,
			"requestId":   reqID,
			"adminId":     adminID,
			"adminRole":   adminRole,
			"adminEmail":  adminEmail,
			"serviceName": serviceName,
		})
	})

	wrapped := mw(nextHandler)

	t.Run("Valid token and service name", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+validToken)
		req.Header.Set("X-Request-ID", "custom-req-12345")
		req.Header.Set("X-Admin-ID", "adm_99")
		req.Header.Set("X-Admin-Role", "super_admin")
		req.Header.Set("X-Admin-Email", "admin@torkk.in")

		w := httptest.NewRecorder()
		wrapped.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
		if w.Header().Get("X-Request-ID") != "custom-req-12345" {
			t.Fatalf("expected X-Request-ID header custom-req-12345, got %s", w.Header().Get("X-Request-ID"))
		}

		var resp map[string]interface{}
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if resp["requestId"] != "custom-req-12345" {
			t.Errorf("expected requestId custom-req-12345, got %v", resp["requestId"])
		}
		if resp["adminId"] != "adm_99" {
			t.Errorf("expected adminId adm_99, got %v", resp["adminId"])
		}
		if resp["adminRole"] != "super_admin" {
			t.Errorf("expected adminRole super_admin, got %v", resp["adminRole"])
		}
	})

	t.Run("Missing X-Service-Name returns 403", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("Authorization", "Bearer "+validToken)

		w := httptest.NewRecorder()
		wrapped.ServeHTTP(w, req)

		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
		var resp map[string]interface{}
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if resp["code"] != "FORBIDDEN_SERVICE" {
			t.Errorf("expected code FORBIDDEN_SERVICE, got %v", resp["code"])
		}
	})

	t.Run("Invalid X-Service-Name returns 403", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "unauthorized-service")
		req.Header.Set("Authorization", "Bearer "+validToken)

		w := httptest.NewRecorder()
		wrapped.ServeHTTP(w, req)

		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
		var resp map[string]interface{}
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if resp["code"] != "FORBIDDEN_SERVICE" {
			t.Errorf("expected code FORBIDDEN_SERVICE, got %v", resp["code"])
		}
	})

	t.Run("Missing Authorization header returns 401", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "admin-backend")

		w := httptest.NewRecorder()
		wrapped.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401, got %d", w.Code)
		}
		var resp map[string]interface{}
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if resp["code"] != "UNAUTHORIZED_SERVICE" {
			t.Errorf("expected code UNAUTHORIZED_SERVICE, got %v", resp["code"])
		}
	})

	t.Run("Invalid bearer token returns 401", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer wrong-token")

		w := httptest.NewRecorder()
		wrapped.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401, got %d", w.Code)
		}
		var resp map[string]interface{}
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if resp["code"] != "UNAUTHORIZED_SERVICE" {
			t.Errorf("expected code UNAUTHORIZED_SERVICE, got %v", resp["code"])
		}
	})

	t.Run("Missing X-Request-ID generates fallback", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+validToken)

		w := httptest.NewRecorder()
		wrapped.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		genID := w.Header().Get("X-Request-ID")
		if genID == "" {
			t.Fatalf("expected non-empty generated X-Request-ID header")
		}
	})
}
