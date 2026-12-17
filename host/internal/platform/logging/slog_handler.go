package logging

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"runtime"
	"slices"
	"strings"
	"time"
)

// SlogHandler bridges standard library slog calls into Manager and mirrors ConsoleMinLevel+ to stderr.
type SlogHandler struct {
	mgr     *Manager
	console slog.Handler
	attrs   []slog.Attr
	group   string
}

// NewSlogHandler creates a SlogHandler backed by mgr.
func NewSlogHandler(mgr *Manager) *SlogHandler {
	return &SlogHandler{
		mgr:     mgr,
		console: slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelDebug}),
	}
}

func (h *SlogHandler) Enabled(_ context.Context, _ slog.Level) bool {
	return true
}

func (h *SlogHandler) Handle(ctx context.Context, r slog.Record) error {
	cfg := h.mgr.Config()
	lvlStr := mapSlogLevel(r.Level)

	if ParseLevel(lvlStr) >= ParseLevel(cfg.ConsoleMinLevel) {
		_ = h.console.Handle(ctx, r)
	}

	attrs := make(map[string]any, len(h.attrs)+r.NumAttrs())
	category := "app"
	service := "host"
	traceID := ""
	requestID := ""
	tenantID := ""
	userID := ""
	errMsg := ""

	applyAttr := func(a slog.Attr) {
		key := a.Key
		if h.group != "" {
			key = h.group + "." + key
		}
		val := a.Value.Any()
		switch a.Key {
		case "category":
			if s, ok := val.(string); ok && s != "" {
				category = s
			}
		case "module", "service":
			if s, ok := val.(string); ok && s != "" {
				service = s
			}
		case "trace_id", "traceId":
			traceID = fmt.Sprint(val)
		case "request_id", "requestId":
			requestID = fmt.Sprint(val)
		case "tenant_id", "tenantId":
			tenantID = fmt.Sprint(val)
		case "user_id", "userId":
			userID = fmt.Sprint(val)
		case "error", "err":
			errMsg = fmt.Sprint(val)
			attrs[key] = errMsg
		default:
			attrs[key] = val
		}
	}

	for _, a := range h.attrs {
		applyAttr(a)
	}
	r.Attrs(func(a slog.Attr) bool {
		applyAttr(a)
		return true
	})

	caller := ""
	if r.PC != 0 && (cfg.IncludeCaller == "always" || (cfg.IncludeCaller == "errors_only" && r.Level >= slog.LevelError)) {
		fs := runtime.CallersFrames([]uintptr{r.PC})
		if f, _ := fs.Next(); f.File != "" {
			caller = fmt.Sprintf("%s:%d", f.File, f.Line)
		}
	}

	h.mgr.Emit(Record{
		Timestamp:    r.Time.UTC(),
		Level:        lvlStr,
		Category:     category,
		Service:      service,
		Message:      r.Message,
		Caller:       caller,
		TraceID:      traceID,
		RequestID:    requestID,
		TenantID:     tenantID,
		UserID:       userID,
		ErrorMessage: errMsg,
		Attrs:        attrs,
	})
	return nil
}

func (h *SlogHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return &SlogHandler{
		mgr:     h.mgr,
		console: h.console.WithAttrs(attrs),
		attrs:   append(slices.Clone(h.attrs), attrs...),
		group:   h.group,
	}
}

func (h *SlogHandler) WithGroup(name string) slog.Handler {
	g := name
	if h.group != "" {
		g = h.group + "." + name
	}
	return &SlogHandler{
		mgr:     h.mgr,
		console: h.console.WithGroup(name),
		attrs:   slices.Clone(h.attrs),
		group:   g,
	}
}

func mapSlogLevel(l slog.Level) string {
	switch {
	case l <= slog.LevelDebug-4:
		return "TRACE"
	case l <= slog.LevelDebug:
		return "DEBUG"
	case l < slog.LevelWarn:
		return "INFO"
	case l < slog.LevelError:
		return "WARN"
	default:
		return "ERROR"
	}
}

// ParseTimeOrNow parses an RFC3339 timestamp or returns time.Now().UTC().
func ParseTimeOrNow(raw string) time.Time {
	if raw == "" {
		return time.Now().UTC()
	}
	if t, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(raw)); err == nil {
		return t.UTC()
	}
	return time.Now().UTC()
}
