package scheduler

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// SystemdDriver manages Linux systemd user units (baseplate-<id>.service + .timer).
type SystemdDriver struct {
	Dir string
}

func (d *SystemdDriver) Backend() string { return "systemd" }

func (d *SystemdDriver) serviceName(taskID string) string { return "baseplate-" + taskID + ".service" }
func (d *SystemdDriver) timerName(taskID string) string   { return "baseplate-" + taskID + ".timer" }

func (d *SystemdDriver) Sync(ctx context.Context, task Task, runnerBin, workDir string) error {
	if err := os.MkdirAll(d.Dir, 0o755); err != nil {
		return err
	}
	onCal, err := cronToOnCalendar(task.Schedule)
	if err != nil {
		return err
	}
	svc := fmt.Sprintf(`[Unit]
Description=Project Baseplate Scheduled Task (%s)

[Service]
Type=oneshot
WorkingDirectory=%s
ExecStart=%s ops run %s
`, task.Name, workDir, runnerBin, task.ID)

	tmr := fmt.Sprintf(`[Unit]
Description=Project Baseplate Timer (%s)

[Timer]
OnCalendar=%s
Persistent=true

[Install]
WantedBy=timers.target
`, task.Name, onCal)

	if err := os.WriteFile(filepath.Join(d.Dir, d.serviceName(task.ID)), []byte(svc), 0o644); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(d.Dir, d.timerName(task.ID)), []byte(tmr), 0o644); err != nil {
		return err
	}

	_ = exec.CommandContext(ctx, "systemctl", "--user", "daemon-reload").Run()
	if task.Enabled {
		_ = exec.CommandContext(ctx, "systemctl", "--user", "enable", "--now", d.timerName(task.ID)).Run()
	} else {
		_ = exec.CommandContext(ctx, "systemctl", "--user", "disable", "--now", d.timerName(task.ID)).Run()
	}
	return nil
}

func (d *SystemdDriver) Remove(ctx context.Context, taskID string) error {
	_ = exec.CommandContext(ctx, "systemctl", "--user", "disable", "--now", d.timerName(taskID)).Run()
	_ = os.Remove(filepath.Join(d.Dir, d.timerName(taskID)))
	_ = os.Remove(filepath.Join(d.Dir, d.serviceName(taskID)))
	_ = exec.CommandContext(ctx, "systemctl", "--user", "daemon-reload").Run()
	return nil
}

func (d *SystemdDriver) Inspect(ctx context.Context, taskID string) OSStatus {
	timerPath := filepath.Join(d.Dir, d.timerName(taskID))
	st := OSStatus{
		Backend:  "systemd",
		UnitPath: timerPath,
	}
	if _, err := os.Stat(timerPath); err == nil {
		st.Installed = true
	}
	out, err := exec.CommandContext(ctx, "systemctl", "--user", "is-active", d.timerName(taskID)).CombinedOutput()
	state := strings.TrimSpace(string(out))
	if err == nil && state == "active" {
		st.Active = true
		st.Detail = "active"
	} else if st.Installed {
		if state == "" {
			state = "inactive"
		}
		st.Detail = state
	} else {
		st.Detail = "not installed"
	}
	return st
}

func cronToOnCalendar(expr string) (string, error) {
	cf, err := parseCronFields(expr)
	if err != nil {
		return "", err
	}
	dow := "*"
	if cf.Weekday != "*" {
		dow = cf.Weekday
	}
	return fmt.Sprintf("%s *-%s-%s %s:%s:00", dow, cf.Month, cf.Day, padCron(cf.Hour), padCron(cf.Minute)), nil
}

func padCron(v string) string {
	if len(v) == 1 && v >= "0" && v <= "9" {
		return "0" + v
	}
	return v
}

// NoopDriver is used on unsupported platforms or in unit tests.
type NoopDriver struct {
	backend string
}

func (d *NoopDriver) Backend() string                                   { return d.backend }
func (d *NoopDriver) Sync(_ context.Context, _ Task, _, _ string) error { return nil }
func (d *NoopDriver) Remove(_ context.Context, _ string) error          { return nil }
func (d *NoopDriver) Inspect(_ context.Context, _ string) OSStatus {
	return OSStatus{Backend: d.backend, Detail: "noop"}
}
