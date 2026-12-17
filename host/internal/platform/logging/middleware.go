package logging

import (
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5/middleware"
)

// PrincipalExtractor optionally extracts tenantID and userID from the request context.
type PrincipalExtractor func(r *http.Request) (tenantID string, userID string)

// HTTPMiddleware records structured HTTP access logs into mgr.
func HTTPMiddleware(mgr *Manager, extract PrincipalExtractor) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
			next.ServeHTTP(ww, r)

			status := ww.Status()
			if status == 0 {
				status = http.StatusOK
			}
			level := "INFO"
			category := "http"
			if status >= 500 {
				level = "ERROR"
			} else if status >= 400 {
				level = "WARN"
			}
			if strings.HasPrefix(r.URL.Path, "/graphql/") {
				category = "graphql"
			}

			var tenantID, userID string
			if extract != nil {
				tenantID, userID = extract(r)
			}

			ip := r.RemoteAddr
			if host, _, err := net.SplitHostPort(ip); err == nil {
				ip = host
			}
			if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
				ip = strings.TrimSpace(strings.Split(xff, ",")[0])
			}

			mgr.Emit(Record{
				Timestamp:  start.UTC(),
				Level:      level,
				Category:   category,
				Service:    "host",
				Message:    r.Method + " " + r.URL.Path,
				RequestID:  middleware.GetReqID(r.Context()),
				TenantID:   tenantID,
				UserID:     userID,
				ClientIP:   ip,
				HTTPMethod: r.Method,
				HTTPPath:   r.URL.Path,
				HTTPStatus: status,
				LatencyMs:  float64(time.Since(start).Microseconds()) / 1000.0,
				Attrs: map[string]any{
					"bytes":      ww.BytesWritten(),
					"user_agent": r.UserAgent(),
				},
			})
		})
	}
}
