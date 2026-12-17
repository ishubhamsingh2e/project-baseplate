package scheduler

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
)

// LaunchdDriver manages macOS launchd user agents (com.baseplate.<id>.plist).
type LaunchdDriver struct {
	Dir string
}

func (d *LaunchdDriver) Backend() string { return "launchd" }

func (d *LaunchdDriver) label(taskID string) string {
	return "com.baseplate." + taskID
}

func (d *LaunchdDriver) plistPath(taskID string) string {
	return filepath.Join(d.Dir, d.label(taskID)+".plist")
}

func (d *LaunchdDriver) Sync(ctx context.Context, task Task, runnerBin, workDir string) error {
	if err := os.MkdirAll(d.Dir, 0o755); err != nil {
		return err
	}
	plist, err := renderLaunchdPlist(d.label(task.ID), task, runnerBin, workDir)
	if err != nil {
		return err
	}
	path := d.plistPath(task.ID)
	if err := os.WriteFile(path, []byte(plist), 0o644); err != nil {
		return err
	}

	uid := strconv.Itoa(os.Getuid())
	domain := "gui/" + uid
	_ = exec.CommandContext(ctx, "launchctl", "bootout", domain, path).Run()
	if task.Enabled {
		_ = exec.CommandContext(ctx, "launchctl", "bootstrap", domain, path).Run()
	}
	return nil
}

func (d *LaunchdDriver) Remove(ctx context.Context, taskID string) error {
	path := d.plistPath(taskID)
	uid := strconv.Itoa(os.Getuid())
	_ = exec.CommandContext(ctx, "launchctl", "bootout", "gui/"+uid, path).Run()
	if err := os.Remove(path); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func (d *LaunchdDriver) Inspect(ctx context.Context, taskID string) OSStatus {
	path := d.plistPath(taskID)
	st := OSStatus{
		Backend:  "launchd",
		UnitPath: path,
	}
	if _, err := os.Stat(path); err == nil {
		st.Installed = true
	}
	uid := strconv.Itoa(os.Getuid())
	target := "gui/" + uid + "/" + d.label(taskID)
	out, err := exec.CommandContext(ctx, "launchctl", "print", target).CombinedOutput()
	if err == nil {
		st.Active = true
		st.Detail = "loaded in launchd"
	} else if st.Installed {
		st.Detail = strings.TrimSpace(string(out))
		if st.Detail == "" {
			st.Detail = "installed (disabled)"
		}
	} else {
		st.Detail = "not installed"
	}
	return st
}

func renderLaunchdPlist(label string, task Task, runnerBin, workDir string) (string, error) {
	cf, err := parseCronFields(task.Schedule)
	if err != nil {
		return "", err
	}
	var calEntries []string
	addInt := func(key, val string) {
		if val == "*" {
			return
		}
		if n, err := strconv.Atoi(val); err == nil {
			calEntries = append(calEntries, fmt.Sprintf("    <key>%s</key>\n    <integer>%d</integer>", key, n))
		}
	}
	addInt("Minute", cf.Minute)
	addInt("Hour", cf.Hour)
	addInt("Day", cf.Day)
	addInt("Month", cf.Month)
	addInt("Weekday", cf.Weekday)

	calBlock := "  <key>StartInterval</key>\n  <integer>3600</integer>"
	if strings.HasPrefix(cf.Day, "*/") {
		if n, err := strconv.Atoi(strings.TrimPrefix(cf.Day, "*/")); err == nil && n > 0 {
			calBlock = fmt.Sprintf("  <key>StartInterval</key>\n  <integer>%d</integer>", n*86400)
		}
	} else if strings.HasPrefix(cf.Hour, "*/") {
		if n, err := strconv.Atoi(strings.TrimPrefix(cf.Hour, "*/")); err == nil && n > 0 {
			calBlock = fmt.Sprintf("  <key>StartInterval</key>\n  <integer>%d</integer>", n*3600)
		}
	} else if len(calEntries) > 0 {
		calBlock = "  <key>StartCalendarInterval</key>\n  <dict>\n" + strings.Join(calEntries, "\n") + "\n  </dict>"
	}

	logOut := filepath.ToSlash(filepath.Join(workDir, "dist", "logs", "scheduler", task.ID+".log"))
	return fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>%s</string>
  <key>WorkingDirectory</key>
  <string>%s</string>
  <key>ProgramArguments</key>
  <array>
    <string>%s</string>
    <string>ops</string>
    <string>run</string>
    <string>%s</string>
  </array>
%s
  <key>StandardOutPath</key>
  <string>%s</string>
  <key>StandardErrorPath</key>
  <string>%s</string>
</dict>
</plist>
`, label, workDir, runnerBin, task.ID, calBlock, logOut, logOut), nil
}
