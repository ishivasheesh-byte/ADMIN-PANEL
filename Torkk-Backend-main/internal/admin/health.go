package admin

import (
	"context"
	"database/sql"
	"net/http"
	"time"
)

// HealthHandler returns an HTTP handler func that checks Go core and database health.
func HealthHandler(db *sql.DB, version string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Only GET method is supported")
			return
		}

		dbStatus := "connected"
		if db != nil {
			ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
			defer cancel()
			if err := db.PingContext(ctx); err != nil {
				dbStatus = "disconnected"
			}
		} else {
			dbStatus = "disconnected"
		}

		status := "healthy"
		if dbStatus != "connected" {
			status = "degraded"
		}

		data := map[string]interface{}{
			"service":   "torkk-go-core",
			"status":    status,
			"database":  dbStatus,
			"version":   version,
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		}

		JSON(w, r, http.StatusOK, data, "Go core backend internal health check passed")
	}
}
