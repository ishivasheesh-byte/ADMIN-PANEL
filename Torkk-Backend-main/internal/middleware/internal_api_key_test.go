package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestInternalAPIKey(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	wrapped := InternalAPIKey("shared-test-key", next)

	for _, test := range []struct {
		name   string
		key    string
		status int
	}{
		{name: "missing", status: http.StatusUnauthorized},
		{name: "wrong", key: "wrong", status: http.StatusUnauthorized},
		{name: "valid", key: "shared-test-key", status: http.StatusNoContent},
	} {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/internal/v1/location/areas/5/notify", nil)
			if test.key != "" {
				req.Header.Set("X-Internal-API-Key", test.key)
			}
			rec := httptest.NewRecorder()
			wrapped.ServeHTTP(rec, req)
			if rec.Code != test.status {
				t.Fatalf("expected %d, got %d", test.status, rec.Code)
			}
		})
	}

	misconfigured := InternalAPIKey("", next)
	rec := httptest.NewRecorder()
	misconfigured.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/internal", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected fail-closed 503, got %d", rec.Code)
	}
}
