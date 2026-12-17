package scheduler

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"time"
)

var validTaskIDRe = regexp.MustCompile(`^[a-z][a-z0-9_-]{1,48}$`)

// Task represents a native-OS-scheduled operational task.
type Task struct {
	ID         string          `json:"id"`
	TenantID   string          `json:"tenantId,omitempty"`
	Name       string          `json:"name"`
	TaskKind   string          `json:"taskKind"` // "log_maintenance" | "db_backup" | "files_backup" | "health_sweep"
	Schedule   string          `json:"schedule"` // 5-field cron (e.g. "0 2 * * *") or "@hourly" | "@daily" | "@weekly"
	Enabled    bool            `json:"enabled"`
	ArgsJSON   json.RawMessage `json:"argsJson"`
	LastRunAt  *time.Time      `json:"lastRunAt,omitempty"`
	LastStatus string          `json:"lastStatus"`
	LastError  string          `json:"lastError"`
	OSStatus   OSStatus        `json:"osStatus"`
	CreatedAt  time.Time       `json:"createdAt"`
	UpdatedAt  time.Time       `json:"updatedAt"`
}

// TaskRun records one execution of a scheduled task.
type TaskRun struct {
	ID          string     `json:"id"`
	TenantID    string     `json:"tenantId,omitempty"`
	TaskID      string     `json:"taskId"`
	StartedAt   time.Time  `json:"startedAt"`
	FinishedAt  *time.Time `json:"finishedAt,omitempty"`
	Status      string     `json:"status"` // "running" | "succeeded" | "failed" | "skipped_locked"
	ExitCode    int        `json:"exitCode"`
	Output      string     `json:"output"`
	TriggeredBy string     `json:"triggeredBy"` // "os_timer" | "manual"
}

// OSStatus reflects live native OS scheduler state for a task.
type OSStatus struct {
	Backend   string `json:"backend"` // "launchd" | "systemd" | "schtasks" | "unsupported"
	Installed bool   `json:"installed"`
	Active    bool   `json:"active"`
	UnitPath  string `json:"unitPath"`
	Detail    string `json:"detail"`
}

// Driver manages native OS timer/plist units for scheduled tasks.
type Driver interface {
	Backend() string
	Sync(ctx context.Context, task Task, runnerBin, workDir string) error
	Remove(ctx context.Context, taskID string) error
	Inspect(ctx context.Context, taskID string) OSStatus
}

// NewDefaultDriver selects the native OS scheduler driver for the host OS.
func NewDefaultDriver() Driver {
	home, _ := os.UserHomeDir()
	switch runtime.GOOS {
	case "darwin":
		return &LaunchdDriver{
			Dir: filepath.Join(home, "Library", "LaunchAgents"),
		}
	case "linux":
		return &SystemdDriver{
			Dir: filepath.Join(home, ".config", "systemd", "user"),
		}
	default:
		return &NoopDriver{backend: runtime.GOOS}
	}
}

// ValidateTask checks task ID, kind, and schedule syntax.
func ValidateTask(t Task) error {
	if !validTaskIDRe.MatchString(t.ID) {
		return fmt.Errorf("invalid task id %q (must match ^[a-z][a-z0-9_-]{1,48}$)", t.ID)
	}
	switch t.TaskKind {
	case "log_maintenance", "db_backup", "files_backup", "health_sweep":
	default:
		return fmt.Errorf("unsupported task_kind %q", t.TaskKind)
	}
	if _, err := parseCronFields(t.Schedule); err != nil {
		return err
	}
	return nil
}

type cronFields struct {
	Minute  string
	Hour    string
	Day     string
	Month   string
	Weekday string
}

func parseCronFields(expr string) (cronFields, error) {
	switch expr {
	case "@hourly":
		return cronFields{Minute: "0", Hour: "*", Day: "*", Month: "*", Weekday: "*"}, nil
	case "@daily", "@midnight":
		return cronFields{Minute: "0", Hour: "0", Day: "*", Month: "*", Weekday: "*"}, nil
	case "@weekly":
		return cronFields{Minute: "0", Hour: "0", Day: "*", Month: "*", Weekday: "0"}, nil
	}
	parts := splitWhitespace(expr)
	if len(parts) != 5 {
		return cronFields{}, fmt.Errorf("invalid cron schedule %q (expected 5 fields or @hourly/@daily/@weekly)", expr)
	}
	return cronFields{
		Minute:  parts[0],
		Hour:    parts[1],
		Day:     parts[2],
		Month:   parts[3],
		Weekday: parts[4],
	}, nil
}

func splitWhitespace(s string) []string {
	var out []string
	cur := ""
	for _, r := range s {
		if r == ' ' || r == '\t' {
			if cur != "" {
				out = append(out, cur)
				cur = ""
			}
			continue
		}
		cur += string(r)
	}
	if cur != "" {
		out = append(out, cur)
	}
	return out
}
