package logging

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestRedactionAndFormatting(t *testing.T) {
	cfg := DefaultConfig(t.TempDir())
	red := compileRedactor(cfg.RedactKeys, cfg.RedactPatterns)

	rec := normalizeRecord(Record{
		Level:   "info",
		Message: "login with Bearer secret-jwt-123",
		Attrs: map[string]any{
			"password": "my-password",
			"email":    "alice@example.com",
		},
	}, cfg, red)

	if strings.Contains(rec.Message, "secret-jwt-123") {
		t.Fatalf("expected bearer token redacted, got %q", rec.Message)
	}
	if rec.Attrs["password"] != "[REDACTED]" {
		t.Fatalf("expected password key redacted, got %v", rec.Attrs["password"])
	}
	if rec.Attrs["email"] != "alice@example.com" {
		t.Fatalf("expected non-sensitive email preserved, got %v", rec.Attrs["email"])
	}

	cfg.Format = "logfmt"
	line, err := FormatLine(rec, cfg)
	if err != nil {
		t.Fatalf("FormatLine logfmt: %v", err)
	}
	if !strings.Contains(string(line), "level=INFO") {
		t.Fatalf("expected logfmt output, got %q", string(line))
	}
}

func TestRotationCompressionAndStashing(t *testing.T) {
	tmp := t.TempDir()
	mgr := NewManager(nil, tmp)
	defer func() { _ = mgr.Close(context.Background()) }()

	cfg := DefaultConfig(tmp)
	cfg.MaxFileSizeMB = 1
	cfg.Compression = "gzip"
	cfg.CompressAfterHours = 0
	cfg.StashEnabled = true
	cfg.StashAfterDays = 0
	cfg.DeleteLocalAfterStash = true
	mgr.UpdateConfig(cfg)

	// Emit a record into local file
	mgr.Emit(Record{
		Level:    "INFO",
		Category: "http",
		Message:  "GET /healthz",
	})
	// Wait briefly for async worker to flush to file
	time.Sleep(150 * time.Millisecond)

	// Simulate an aged rotated file to test compression + stashing
	rotated := filepath.Join(cfg.LocalDir, "http", "http-20260101T000000.000Z.jsonl")
	if err := os.WriteFile(rotated, []byte(`{"ts":"2026-01-01T00:00:00Z","level":"INFO","msg":"old"}`+"\n"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	oldTime := time.Now().Add(-48 * time.Hour)
	_ = os.Chtimes(rotated, oldTime, oldTime)

	sum, err := mgr.RunMaintenance(context.Background())
	if err != nil {
		t.Fatalf("RunMaintenance: %v", err)
	}
	if sum.Stashed < 1 {
		t.Fatalf("expected at least 1 stashed archive, got %+v", sum)
	}
	if _, err := os.Stat(rotated); !os.IsNotExist(err) {
		t.Fatalf("expected local rotated file removed after stash")
	}

	archives, err := mgr.ListArchives(context.Background(), 10)
	if err != nil || len(archives) == 0 {
		t.Fatalf("expected archive index entry, got len=%d err=%v", len(archives), err)
	}
	if archives[0].SHA256 == "" || archives[0].Compression != "gzip" {
		t.Fatalf("unexpected archive metadata: %+v", archives[0])
	}
}
