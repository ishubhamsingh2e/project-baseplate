package main

import (
	"archive/tar"
	"bufio"
	"compress/gzip"
	"context"
	"fmt"
	"hash/fnv"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/spf13/cobra"
)

func buildOpsCmd() *cobra.Command {
	opsCmd := &cobra.Command{
		Use:   "ops",
		Short: "Run and inspect native-OS-scheduled operational tasks",
	}

	runCmd := &cobra.Command{
		Use:   "run <task-id>",
		Short: "Execute a scheduled task by ID with PostgreSQL advisory locking",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			return runOpsTask(cmd.Context(), args[0])
		},
	}

	listCmd := &cobra.Command{
		Use:   "list",
		Short: "List configured scheduled tasks from PostgreSQL",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return listOpsTasks(cmd.Context())
		},
	}

	opsCmd.AddCommand(runCmd, listCmd)
	return opsCmd
}

func loadDotEnv() {
	f, err := os.Open(".env")
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		k = strings.TrimSpace(k)
		v = strings.Trim(strings.TrimSpace(v), `"'`)
		if os.Getenv(k) == "" {
			_ = os.Setenv(k, v)
		}
	}
}

func connectOpsDB(ctx context.Context) (*pgxpool.Pool, string, error) {
	loadDotEnv()
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return nil, "", fmt.Errorf("DATABASE_URL is not set")
	}
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return nil, "", err
	}
	return pool, dsn, nil
}

func listOpsTasks(ctx context.Context) error {
	pool, _, err := connectOpsDB(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()

	rows, err := pool.Query(ctx, `
		SELECT id, task_kind, schedule, enabled, COALESCE(last_status, '')
		FROM platform.scheduled_tasks
		ORDER BY id`)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id, kind, sched, status string
		var enabled bool
		if err := rows.Scan(&id, &kind, &sched, &enabled, &status); err != nil {
			return err
		}
		fmt.Printf("%-24s %-18s %-14s enabled=%-5v last=%s\n", id, kind, sched, enabled, status)
	}
	return rows.Err()
}

func opsAdvisoryKey(taskID string) int64 {
	h := fnv.New64a()
	_, _ = h.Write([]byte("baseplate-task:" + taskID))
	return int64(h.Sum64() & 0x7fffffffffffffff)
}

func runOpsTask(ctx context.Context, taskID string) error {
	pool, dsn, err := connectOpsDB(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()

	var taskKind string
	var enabled bool
	if err := pool.QueryRow(ctx, `
		SELECT task_kind, enabled FROM platform.scheduled_tasks WHERE id = $1`, taskID,
	).Scan(&taskKind, &enabled); err != nil {
		return fmt.Errorf("load task %s: %w", taskID, err)
	}

	startedAt := time.Now().UTC()
	runID := uuid.NewString()
	lockKey := opsAdvisoryKey(taskID)

	var acquired bool
	if err := pool.QueryRow(ctx, `SELECT pg_try_advisory_lock($1)`, lockKey).Scan(&acquired); err == nil && !acquired {
		_, _ = pool.Exec(ctx, `
			INSERT INTO platform.task_runs (id, task_id, started_at, finished_at, status, exit_code, output, triggered_by)
			VALUES ($1::uuid, $2, $3, now(), 'skipped_locked', 0, 'advisory lock held', 'os_timer')`,
			runID, taskID, startedAt,
		)
		return nil
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `SELECT pg_advisory_unlock($1)`, lockKey)
	}()

	dataDir := os.Getenv("DATA_DIR")
	if dataDir == "" {
		dataDir = "./dist"
	}

	output, execErr := executeAllowlistedTask(ctx, pool, dsn, dataDir, taskKind)
	status := "succeeded"
	exitCode := 0
	lastErr := ""
	if execErr != nil {
		status = "failed"
		exitCode = 1
		lastErr = execErr.Error()
		if output == "" {
			output = lastErr
		}
	}

	_, _ = pool.Exec(ctx, `
		INSERT INTO platform.task_runs (id, task_id, started_at, finished_at, status, exit_code, output, triggered_by)
		VALUES ($1::uuid, $2, $3, now(), $4, $5, $6, 'os_timer')`,
		runID, taskID, startedAt, status, exitCode, output,
	)
	_, _ = pool.Exec(ctx, `
		UPDATE platform.scheduled_tasks
		SET last_run_at = now(), last_status = $2, last_error = $3, updated_at = now()
		WHERE id = $1`,
		taskID, status, lastErr,
	)
	fmt.Println(output)
	return execErr
}

func executeAllowlistedTask(ctx context.Context, pool *pgxpool.Pool, dsn, dataDir, kind string) (string, error) {
	switch kind {
	case "db_backup":
		backupDir := filepath.Join(dataDir, "backups")
		if err := os.MkdirAll(backupDir, 0o755); err != nil {
			return "", err
		}
		outFile := filepath.Join(backupDir, fmt.Sprintf("db-%s.dump", time.Now().UTC().Format("20060102T150405Z")))
		cmd := exec.CommandContext(ctx, "pg_dump", "--format=custom", "--file="+outFile, dsn)
		out, err := cmd.CombinedOutput()
		if err != nil {
			return string(out), fmt.Errorf("pg_dump failed: %w: %s", err, strings.TrimSpace(string(out)))
		}
		return "database backup written to " + filepath.ToSlash(outFile), nil

	case "files_backup":
		backupDir := filepath.Join(dataDir, "backups")
		if err := os.MkdirAll(backupDir, 0o755); err != nil {
			return "", err
		}
		srcDir := filepath.Join(dataDir, "files")
		outFile := filepath.Join(backupDir, fmt.Sprintf("files-%s.tar.gz", time.Now().UTC().Format("20060102T150405Z")))
		if err := tarGzDir(srcDir, outFile); err != nil {
			return "", err
		}
		return "files backup written to " + filepath.ToSlash(outFile), nil

	case "log_maintenance":
		cutoff := time.Now().UTC().Add(-30 * 24 * time.Hour)
		tag, err := pool.Exec(ctx, `DELETE FROM platform.system_logs WHERE ts < $1`, cutoff)
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("pruned %d expired DB log rows", tag.RowsAffected()), nil

	case "health_sweep":
		if err := pool.Ping(ctx); err != nil {
			return "", err
		}
		return "database ping ok", nil

	default:
		return "", fmt.Errorf("unsupported task kind %q", kind)
	}
}

func tarGzDir(srcDir, outPath string) error {
	if err := os.MkdirAll(srcDir, 0o755); err != nil {
		return err
	}
	f, err := os.Create(outPath)
	if err != nil {
		return err
	}
	defer f.Close()
	gw := gzip.NewWriter(f)
	defer gw.Close()
	tw := tar.NewWriter(gw)
	defer tw.Close()

	return filepath.WalkDir(srcDir, func(p string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(srcDir, p)
		if err != nil {
			return err
		}
		hdr, err := tar.FileInfoHeader(info, "")
		if err != nil {
			return err
		}
		hdr.Name = filepath.ToSlash(rel)
		if err := tw.WriteHeader(hdr); err != nil {
			return err
		}
		in, err := os.Open(p)
		if err != nil {
			return err
		}
		defer in.Close()
		_, err = io.Copy(tw, in)
		return err
	})
}
