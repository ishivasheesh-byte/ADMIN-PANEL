package admin

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealthHandler(t *testing.T) {
	mux := http.NewServeMux()
	const testToken = "secret-token-123"
	RegisterInternalRoutes(mux, nil, testToken, "1.0.0-test")

	t.Run("GET /internal/v1/admin/health with valid auth", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testToken)
		req.Header.Set("X-Request-ID", "test-health-req-1")

		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var resp SuccessResponse
		if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
			t.Fatalf("failed to decode response: %v", err)
		}

		if !resp.Success {
			t.Errorf("expected success true, got false")
		}
		if resp.RequestID != "test-health-req-1" {
			t.Errorf("expected requestId test-health-req-1, got %s", resp.RequestID)
		}

		dataMap, ok := resp.Data.(map[string]interface{})
		if !ok {
			t.Fatalf("expected data to be map, got %T", resp.Data)
		}

		if dataMap["service"] != "torkk-go-core" {
			t.Errorf("expected service torkk-go-core, got %v", dataMap["service"])
		}
		if dataMap["version"] != "1.0.0-test" {
			t.Errorf("expected version 1.0.0-test, got %v", dataMap["version"])
		}
	})

	t.Run("GET /internal/v1/admin/health unauthenticated returns 401", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "admin-backend")

		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Fatalf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("POST /internal/v1/admin/health method not allowed", func(t *testing.T) {
		req := httptest.NewRequest("POST", "/internal/v1/admin/health", nil)
		req.Header.Set("X-Service-Name", "admin-backend")
		req.Header.Set("Authorization", "Bearer "+testToken)

		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)

		if w.Code != http.StatusMethodNotAllowed {
			t.Fatalf("expected status 405, got %d", w.Code)
		}
	})
}
