package observability

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestMetricsMiddlewareAndPrometheusOutput(t *testing.T) {
	m := NewMetrics(nil, nil)
	h := m.Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusCreated)
	}))

	req := httptest.NewRequest(http.MethodPost, "/api/test", nil)
	req.Header.Set(TraceIDHeader, "trace-abc-123")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if got := rec.Header().Get(TraceIDHeader); got != "trace-abc-123" {
		t.Fatalf("expected X-Trace-ID trace-abc-123, got %q", got)
	}

	mReq := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	mRec := httptest.NewRecorder()
	m.PrometheusHandler(mRec, mReq)
	body := mRec.Body.String()
	if !strings.Contains(body, "baseplate_http_requests_total 1") ||
		!strings.Contains(body, `baseplate_http_requests_by_class_total{method="POST",class="2xx"} 1`) {
		t.Fatalf("unexpected prometheus output:\n%s", body)
	}
}
