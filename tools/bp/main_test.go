package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestDiscoverModules(t *testing.T) {
	tmp := t.TempDir()
	t.Chdir(tmp)

	for _, dir := range []string{
		filepath.Join("modules", "alpha"),
		filepath.Join("modules", "zeta"),
		filepath.Join("modules", "no_manifest"),
		filepath.Join("modules", ".hidden"),
	} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			t.Fatalf("mkdir %s: %v", dir, err)
		}
	}
	for _, f := range []string{
		filepath.Join("modules", "alpha", "module.yaml"),
		filepath.Join("modules", "zeta", "module.yaml"),
		filepath.Join("modules", ".hidden", "module.yaml"),
	} {
		if err := os.WriteFile(f, []byte("id: test\n"), 0o644); err != nil {
			t.Fatalf("write %s: %v", f, err)
		}
	}

	got, err := discoverModules()
	if err != nil {
		t.Fatalf("discoverModules: %v", err)
	}
	if len(got) != 2 || got[0] != "alpha" || got[1] != "zeta" {
		t.Fatalf("got %v, want [alpha zeta]", got)
	}
}

func TestProcessGroupTermination(t *testing.T) {
	cmd := exec.Command("sh", "-c", "sleep 30")
	setProcessGroup(cmd)
	if err := cmd.Start(); err != nil {
		t.Fatalf("start child: %v", err)
	}

	done := make(chan error, 1)
	go func() {
		done <- cmd.Wait()
	}()

	// Give the shell a moment to spawn sleep inside the process group.
	time.Sleep(50 * time.Millisecond)
	terminateProcessGroup(cmd)

	select {
	case <-done:
		// Exited cleanly after process group termination.
	case <-time.After(2 * time.Second):
		killProcessGroup(cmd)
		t.Fatal("child process group did not terminate within 2s")
	}
}

func TestCreateMigrationFile(t *testing.T) {
	tmp := t.TempDir()
	t.Chdir(tmp)

	hostMigDir := filepath.Join("host", "migrations")
	if err := os.MkdirAll(hostMigDir, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(hostMigDir, "010_platform_notifications.sql"), []byte("-- existing\n"), 0o644); err != nil {
		t.Fatalf("seed migration: %v", err)
	}

	got, err := createMigrationFile("host", "Scheduler Tenant-Isolation")
	if err != nil {
		t.Fatalf("createMigrationFile(host): %v", err)
	}
	want := filepath.Join("host", "migrations", "011_scheduler_tenant_isolation.sql")
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}

	modGot, err := createMigrationFile("reporting", "add indexes")
	if err != nil {
		t.Fatalf("createMigrationFile(reporting): %v", err)
	}
	modWant := filepath.Join("modules", "reporting", "migrations", "001_add_indexes.sql")
	if modGot != modWant {
		t.Fatalf("got %q, want %q", modGot, modWant)
	}
}

func TestScaffoldModule(t *testing.T) {
	tmp := t.TempDir()
	t.Chdir(tmp)

	if err := os.WriteFile("go.work", []byte("go 1.26.0\n\nuse (\n\t./host\n)\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	rootDir, err := scaffoldModule("inventory", "Inventory & Stock")
	if err != nil {
		t.Fatalf("scaffoldModule: %v", err)
	}
	for _, rel := range []string{
		"module.yaml",
		"go.mod",
		"embed.go",
		"gqlgen.yml",
		"policies/inventory.cedar",
		"graph/schema.graphqls",
		"graph/resolver.go",
		"migrations/embed.go",
		"migrations/001_init.sql",
		"cmd/inventory/main.go",
		"web/package.json",
		"web/vite.config.ts",
		"web/src/index.ts",
		"web/src/pages/HomePage.tsx",
	} {
		if _, err := os.Stat(filepath.Join(rootDir, rel)); err != nil {
			t.Fatalf("missing scaffolded file %s: %v", rel, err)
		}
	}
	gw, err := os.ReadFile("go.work")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(gw), "./modules/inventory") {
		t.Fatalf("expected go.work to contain ./modules/inventory, got:\n%s", string(gw))
	}
}

func TestGenerateTSFromSchemas(t *testing.T) {
	tmp := t.TempDir()
	sdlPath := filepath.Join(tmp, "schema.graphqls")
	sdl := `
enum Status { ACTIVE ARCHIVED }
input ItemInput { name: String! }
type Item { id: ID! name: String! status: Status! }
type Query { items(limit: Int): [Item!]! }
type Mutation { createItem(input: ItemInput!): Item! }
`
	if err := os.WriteFile(sdlPath, []byte(sdl), 0o644); err != nil {
		t.Fatal(err)
	}
	outPath := filepath.Join(tmp, "generated.ts")
	if err := generateTSFromSchemas([]string{sdlPath}, outPath); err != nil {
		t.Fatalf("generateTSFromSchemas: %v", err)
	}
	raw, err := os.ReadFile(outPath)
	if err != nil {
		t.Fatal(err)
	}
	text := string(raw)
	for _, want := range []string{
		`export type Status = "ACTIVE" | "ARCHIVED";`,
		`export interface ItemInput`,
		`export interface Item`,
		`export interface QueryOperations`,
		`export interface MutationOperations`,
	} {
		if !strings.Contains(text, want) {
			t.Fatalf("expected %q in generated TS:\n%s", want, text)
		}
	}
}

func TestDoctorHostPortAndChecks(t *testing.T) {
	if got := urlHostPort("postgres://u:p@db.internal/app", "5432"); got != "db.internal:5432" {
		t.Fatalf("got %q, want db.internal:5432", got)
	}
	if got := urlHostPort("redis://localhost:6380/0", "6379"); got != "localhost:6380" {
		t.Fatalf("got %q, want localhost:6380", got)
	}
}
