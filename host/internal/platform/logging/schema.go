package logging

import (
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Level represents normalized severity order.
type Level int

const (
	LevelTrace Level = -8
	LevelDebug Level = -4
	LevelInfo  Level = 0
	LevelWarn  Level = 4
	LevelError Level = 8
	LevelFatal Level = 12
)

// ParseLevel converts a string level to Level.
func ParseLevel(s string) Level {
	switch strings.ToUpper(strings.TrimSpace(s)) {
	case "TRACE":
		return LevelTrace
	case "DEBUG":
		return LevelDebug
	case "WARN", "WARNING":
		return LevelWarn
	case "ERROR", "ERR":
		return LevelError
	case "FATAL", "CRIT":
		return LevelFatal
	default:
		return LevelInfo
	}
}

// Record is the canonical enterprise log envelope.
type Record struct {
	ID           string         `json:"id"`
	Timestamp    time.Time      `json:"ts"`
	Level        string         `json:"level"`
	Category     string         `json:"category"`
	Service      string         `json:"service"`
	PID          int            `json:"pid"`
	Message      string         `json:"msg"`
	Caller       string         `json:"caller,omitempty"`
	TraceID      string         `json:"trace_id,omitempty"`
	RequestID    string         `json:"request_id,omitempty"`
	TenantID     string         `json:"tenant_id,omitempty"`
	UserID       string         `json:"user_id,omitempty"`
	ClientIP     string         `json:"ip,omitempty"`
	HTTPMethod   string         `json:"http_method,omitempty"`
	HTTPPath     string         `json:"http_path,omitempty"`
	HTTPStatus   int            `json:"http_status,omitempty"`
	LatencyMs    float64        `json:"latency_ms,omitempty"`
	ErrorKind    string         `json:"error_kind,omitempty"`
	ErrorMessage string         `json:"error_message,omitempty"`
	StackTrace   string         `json:"stack_trace,omitempty"`
	Attrs        map[string]any `json:"attrs,omitempty"`
}

func newRecordID() string {
	if id, err := uuid.NewV7(); err == nil {
		return id.String()
	}
	return uuid.NewString()
}

type redactor struct {
	keys     map[string]struct{}
	patterns []*regexp.Regexp
}

func compileRedactor(keys, patterns []string) *redactor {
	r := &redactor{
		keys: make(map[string]struct{}, len(keys)),
	}
	for _, k := range keys {
		k = strings.ToLower(strings.TrimSpace(k))
		if k != "" {
			r.keys[k] = struct{}{}
		}
	}
	for _, p := range patterns {
		if re, err := regexp.Compile(p); err == nil {
			r.patterns = append(r.patterns, re)
		}
	}
	return r
}

func (r *redactor) scrubString(s string) string {
	for _, re := range r.patterns {
		s = re.ReplaceAllString(s, "[REDACTED]")
	}
	return s
}

func (r *redactor) scrubMap(m map[string]any) map[string]any {
	if len(m) == 0 {
		return nil
	}
	out := make(map[string]any, len(m))
	for k, v := range m {
		if _, sensitive := r.keys[strings.ToLower(k)]; sensitive {
			out[k] = "[REDACTED]"
			continue
		}
		switch tv := v.(type) {
		case string:
			out[k] = r.scrubString(tv)
		case map[string]any:
			out[k] = r.scrubMap(tv)
		default:
			out[k] = v
		}
	}
	return out
}

func normalizeRecord(rec Record, cfg Config, red *redactor) Record {
	if rec.ID == "" {
		rec.ID = newRecordID()
	}
	if rec.Timestamp.IsZero() {
		rec.Timestamp = time.Now().UTC()
	} else {
		rec.Timestamp = rec.Timestamp.UTC()
	}
	if rec.Level == "" {
		rec.Level = "INFO"
	} else {
		rec.Level = strings.ToUpper(rec.Level)
	}
	if rec.Category == "" {
		rec.Category = "app"
	}
	if rec.Service == "" {
		rec.Service = "host"
	}
	if rec.PID == 0 {
		rec.PID = os.Getpid()
	}
	if !cfg.IncludeHTTPContext {
		rec.HTTPMethod = ""
		rec.HTTPPath = ""
		rec.HTTPStatus = 0
		rec.LatencyMs = 0
		rec.ClientIP = ""
	}
	if len(cfg.StaticTags) > 0 {
		if rec.Attrs == nil {
			rec.Attrs = make(map[string]any, len(cfg.StaticTags))
		}
		for k, v := range cfg.StaticTags {
			if _, exists := rec.Attrs[k]; !exists {
				rec.Attrs[k] = v
			}
		}
	}
	if red != nil {
		rec.Message = red.scrubString(rec.Message)
		rec.ErrorMessage = red.scrubString(rec.ErrorMessage)
		rec.Attrs = red.scrubMap(rec.Attrs)
	}
	return rec
}

// FormatLine serializes rec according to cfg.Format ("json" or "logfmt").
func FormatLine(rec Record, cfg Config) ([]byte, error) {
	if cfg.Format == "logfmt" {
		ts := formatTimestamp(rec.Timestamp, cfg.TimestampFormat)
		parts := []string{
			"ts=" + ts,
			"level=" + rec.Level,
			"category=" + rec.Category,
			"service=" + rec.Service,
			"pid=" + strconv.Itoa(rec.PID),
			"msg=" + strconv.Quote(rec.Message),
		}
		if rec.TraceID != "" {
			parts = append(parts, "trace_id="+rec.TraceID)
		}
		if rec.RequestID != "" {
			parts = append(parts, "request_id="+rec.RequestID)
		}
		if rec.TenantID != "" {
			parts = append(parts, "tenant_id="+rec.TenantID)
		}
		if rec.HTTPMethod != "" {
			parts = append(parts, fmt.Sprintf("http=%q", rec.HTTPMethod+" "+rec.HTTPPath), "status="+strconv.Itoa(rec.HTTPStatus))
		}
		if len(rec.Attrs) > 0 {
			keys := make([]string, 0, len(rec.Attrs))
			for k := range rec.Attrs {
				keys = append(keys, k)
			}
			sort.Strings(keys)
			for _, k := range keys {
				parts = append(parts, fmt.Sprintf("%s=%q", k, fmt.Sprint(rec.Attrs[k])))
			}
		}
		return []byte(strings.Join(parts, " ") + "\n"), nil
	}

	b, err := json.Marshal(rec)
	if err != nil {
		return nil, err
	}
	return append(b, '\n'), nil
}

func formatTimestamp(t time.Time, mode string) string {
	switch mode {
	case "rfc3339":
		return t.Format(time.RFC3339)
	case "unix_ms":
		return strconv.FormatInt(t.UnixMilli(), 10)
	default:
		return t.Format(time.RFC3339Nano)
	}
}
