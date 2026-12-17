package observability

import (
	"fmt"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/supervisor"
)

// TraceIDHeader is propagated across HTTP responses and structured logs.
const TraceIDHeader = "X-Trace-ID"

// Metrics tracks lightweight Prometheus-compatible HTTP, module, and DB pool counters.
type Metrics struct {
	mu            sync.RWMutex
	requests      map[string]uint64
	durationNanos uint64
	totalReqs     uint64
	inFlight      atomic.Int64
	pool          *pgxpool.Pool
	sup           *supervisor.Supervisor
}

func NewMetrics(pool *pgxpool.Pool, sup *supervisor.Supervisor) *Metrics {
	return &Metrics{
		requests: make(map[string]uint64),
		pool:     pool,
		sup:      sup,
	}
}

// Middleware attaches X-Trace-ID and records request latency and status metrics.
func (m *Metrics) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		traceID := r.Header.Get(TraceIDHeader)
		if traceID == "" {
			traceID = middleware.GetReqID(r.Context())
		}
		if traceID != "" {
			w.Header().Set(TraceIDHeader, traceID)
		}

		m.inFlight.Add(1)
		defer m.inFlight.Add(-1)

		ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
		start := time.Now()
		next.ServeHTTP(ww, r)
		dur := uint64(time.Since(start).Nanoseconds())

		status := ww.Status()
		if status == 0 {
			status = http.StatusOK
		}
		key := fmt.Sprintf("%s|%dxx", r.Method, status/100)
		m.mu.Lock()
		m.requests[key]++
		m.totalReqs++
		m.durationNanos += dur
		m.mu.Unlock()
	})
}

// PrometheusHandler renders metrics in OpenMetrics/Prometheus text exposition format.
func (m *Metrics) PrometheusHandler(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")

	var b strings.Builder
	m.mu.RLock()
	total := m.totalReqs
	durSec := float64(m.durationNanos) / 1e9
	counts := make(map[string]uint64, len(m.requests))
	for k, v := range m.requests {
		counts[k] = v
	}
	m.mu.RUnlock()

	b.WriteString("# TYPE baseplate_http_requests_in_flight gauge\n")
	fmt.Fprintf(&b, "baseplate_http_requests_in_flight %d\n", m.inFlight.Load())
	b.WriteString("# TYPE baseplate_http_requests_total counter\n")
	fmt.Fprintf(&b, "baseplate_http_requests_total %d\n", total)
	b.WriteString("# TYPE baseplate_http_request_duration_seconds_sum counter\n")
	fmt.Fprintf(&b, "baseplate_http_request_duration_seconds_sum %.6f\n", durSec)

	for k, v := range counts {
		parts := strings.SplitN(k, "|", 2)
		if len(parts) == 2 {
			fmt.Fprintf(&b, "baseplate_http_requests_by_class_total{method=%q,class=%q} %d\n", parts[0], parts[1], v)
		}
	}

	if m.pool != nil {
		st := m.pool.Stat()
		b.WriteString("# TYPE baseplate_db_pool_total_conns gauge\n")
		fmt.Fprintf(&b, "baseplate_db_pool_total_conns %d\n", st.TotalConns())
		fmt.Fprintf(&b, "baseplate_db_pool_acquired_conns %d\n", st.AcquiredConns())
		fmt.Fprintf(&b, "baseplate_db_pool_idle_conns %d\n", st.IdleConns())
	}

	if m.sup != nil {
		statuses := m.sup.Statuses()
		b.WriteString("# TYPE baseplate_module_ready gauge\n")
		for _, ms := range statuses {
			ready := 0
			if ms.State == supervisor.StateReady {
				ready = 1
			}
			fmt.Fprintf(&b, "baseplate_module_ready{module=%q} %d\n", ms.ID, ready)
		}
	}

	_, _ = w.Write([]byte(b.String()))
}
