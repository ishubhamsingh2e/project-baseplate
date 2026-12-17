package scheduler

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCronParsingAndPlistGeneration(t *testing.T) {
	task := Task{
		ID:       "nightly-backup",
		Name:     "Nightly Backup",
		TaskKind: "db_backup",
		Schedule: "30 2 * * *",
		Enabled:  true,
	}
	if err := ValidateTask(task); err != nil {
		t.Fatalf("ValidateTask: %v", err)
	}
	plist, err := renderLaunchdPlist("com.baseplate.nightly-backup", task, "/opt/platform/pluginctl", "/opt/platform")
	if err != nil {
		t.Fatalf("renderLaunchdPlist: %v", err)
	}
	if !strings.Contains(plist, "<integer>30</integer>") || !strings.Contains(plist, "<string>nightly-backup</string>") {
		t.Fatalf("unexpected plist:\n%s", plist)
	}

	onCal, err := cronToOnCalendar("15 3 * * 1")
	if err != nil {
		t.Fatalf("cronToOnCalendar: %v", err)
	}
	if onCal != "1 *-*-* 03:15:00" {
		t.Fatalf("unexpected OnCalendar: %q", onCal)
	}
}

func TestSchedulerServiceCRUDAndRun(t *testing.T) {
	tmp := t.TempDir()
	svc := NewService(nil, &NoopDriver{backend: "test"}, tmp, func(_ context.Context, task Task) (string, error) {
		return "executed " + task.TaskKind, nil
	})

	created, err := svc.UpsertTask(context.Background(), Task{
		ID:       "log-archive",
		TenantID: "tenant-a",
		Name:     "Hourly Log Archive",
		TaskKind: "log_maintenance",
		Schedule: "@hourly",
		Enabled:  true,
	})
	if err != nil {
		t.Fatalf("UpsertTask: %v", err)
	}
	if created.ID != "log-archive" {
		t.Fatalf("unexpected task: %+v", created)
	}

	// Tenant B must not see or execute Tenant A's task
	if listB, err := svc.ListTasks(context.Background(), "tenant-b"); err != nil || len(listB) != 0 {
		t.Fatalf("expected 0 tasks for tenant-b, got %d err=%v", len(listB), err)
	}
	if _, err := svc.RunNow(context.Background(), "tenant-b", "log-archive", "manual"); err == nil {
		t.Fatal("expected error when tenant-b runs tenant-a task")
	}

	run, err := svc.RunNow(context.Background(), "tenant-a", "log-archive", "manual")
	if err != nil {
		t.Fatalf("RunNow: %v", err)
	}
	if run.Status != "succeeded" || run.Output != "executed log_maintenance" {
		t.Fatalf("unexpected run: %+v", run)
	}

	runs, err := svc.ListRuns(context.Background(), "tenant-a", "log-archive", 10)
	if err != nil || len(runs) != 1 {
		t.Fatalf("expected 1 run, got %d err=%v", len(runs), err)
	}

	// Verify SystemdDriver writes .service and .timer files cleanly without requiring systemctl
	sd := &SystemdDriver{Dir: filepath.Join(tmp, "systemd")}
	if err := os.MkdirAll(sd.Dir, 0o755); err != nil {
		t.Fatal(err)
	}
	_ = sd.Sync(context.Background(), created, "/usr/local/bin/pluginctl", tmp)
	if st := sd.Inspect(context.Background(), created.ID); !st.Installed {
		t.Fatalf("expected systemd timer file installed: %+v", st)
	}
}
