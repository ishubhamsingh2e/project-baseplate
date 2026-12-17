package main

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/fsnotify/fsnotify"
	"github.com/joho/godotenv"
	"github.com/spf13/cobra"
)

func main() {
	_ = godotenv.Load()

	root := &cobra.Command{
		Use:   "bp",
		Short: "Project Baseplate unified dev, build, codegen, and admin CLI",
	}

	setupCmd := &cobra.Command{
		Use:   "setup",
		Short: "Bootstrap .env, frontend dependencies, and initial module builds (no Docker required)",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runSetup(cmd.Context())
		},
	}

	devCmd := &cobra.Command{
		Use:   "dev",
		Short: "Run host, Vite shell, and module hot-rebuild watcher in one terminal using .env",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runDev(cmd.Context())
		},
	}

	var target string
	var release, skipGen bool
	buildCmd := &cobra.Command{
		Use:   "build",
		Short: "Build federated UIs, host, and all discovered modules into dist/",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runBuild(cmd.Context(), target, release, skipGen)
		},
	}
	buildCmd.Flags().StringVar(&target, "target", "", "Go os/arch target (e.g. linux/amd64)")
	buildCmd.Flags().BoolVar(&release, "release", true, "Strip debug symbols (-s -w) and trim paths")
	buildCmd.Flags().BoolVar(&skipGen, "skip-gen", false, "Skip Protobuf/sqlc/gqlgen codegen")

	var tsOnly bool
	genCmd := &cobra.Command{
		Use:   "gen",
		Short: "Run Protobuf (buf), sqlc, gqlgen, and TypeScript GraphQL code generation",
		RunE: func(cmd *cobra.Command, _ []string) error {
			if tsOnly {
				return runTSGraphQLCodegen()
			}
			return runGen(cmd.Context())
		},
	}
	genCmd.Flags().BoolVar(&tsOnly, "ts-only", false, "Generate only TypeScript GraphQL types from .graphqls schemas")

	testCmd := &cobra.Command{
		Use:   "test",
		Short: "Run frontend typecheck, Go vet, and uncached Go tests",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runTest(cmd.Context())
		},
	}

	adminCmd := &cobra.Command{Use: "admin", Short: "Admin management commands"}
	var email, password, tenantSlug string
	adminCreateCmd := &cobra.Command{
		Use:   "create",
		Short: "Create or update initial superadmin user using DATABASE_URL from .env",
		RunE: func(cmd *cobra.Command, _ []string) error {
			args := []string{"run", "./host/cmd/host", "admin", "create", "--email", email, "--password", password, "--tenant-slug", tenantSlug}
			return runFg(cmd.Context(), ".", nil, "go", args...)
		},
	}
	adminCreateCmd.Flags().StringVar(&email, "email", "", "Superadmin email address")
	adminCreateCmd.Flags().StringVar(&password, "password", "", "Superadmin password")
	adminCreateCmd.Flags().StringVar(&tenantSlug, "tenant-slug", "default", "Tenant slug")
	_ = adminCreateCmd.MarkFlagRequired("email")
	_ = adminCreateCmd.MarkFlagRequired("password")
	adminCmd.AddCommand(adminCreateCmd)

	migrateCmd := &cobra.Command{Use: "migrate", Short: "Database migration utilities"}
	var migrateModule string
	migrateCreateCmd := &cobra.Command{
		Use:   "create <name>",
		Short: "Generate a numbered SQL migration file in host/migrations or modules/<id>/migrations",
		Args:  cobra.ExactArgs(1),
		RunE: func(_ *cobra.Command, args []string) error {
			path, err := createMigrationFile(migrateModule, args[0])
			if err != nil {
				return err
			}
			fmt.Printf("[bp] Created migration: %s\n", path)
			return nil
		},
	}
	migrateCreateCmd.Flags().StringVar(&migrateModule, "module", "host", "Target module ('host' or module id under modules/)")
	migrateCmd.AddCommand(migrateCreateCmd)

	root.AddCommand(setupCmd, devCmd, buildCmd, genCmd, testCmd, adminCmd, migrateCmd)

	newCmd := &cobra.Command{Use: "new", Short: "Scaffold new workspace artifacts"}
	var moduleDisplayName string
	newModuleCmd := &cobra.Command{
		Use:   "module <id>",
		Short: "Scaffold a Go + React Module Federation module under modules/<id>",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			rootDir, err := scaffoldModule(args[0], moduleDisplayName)
			if err != nil {
				return err
			}
			fmt.Printf("[bp] Scaffolded module in %s\n", rootDir)
			fmt.Println("[bp] Running gqlgen in module...")
			_ = runFg(cmd.Context(), rootDir, nil, "go", "run", "github.com/99designs/gqlgen", "generate")
			fmt.Println("[bp] Next steps: run `pnpm install`, `go run ./tools/pluginctl validate " + rootDir + "`, and `bp build`.")
			return nil
		},
	}
	newModuleCmd.Flags().StringVar(&moduleDisplayName, "name", "", "Human-readable module display name")
	newCmd.AddCommand(newModuleCmd)

	doctorCmd := &cobra.Command{
		Use:   "doctor",
		Short: "Verify database, cache, encryption keys, typst binary, and production dist/ readiness",
		RunE: func(_ *cobra.Command, _ []string) error {
			_, err := runDoctorChecks()
			return err
		},
	}

	root.AddCommand(newCmd, doctorCmd)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	if err := root.ExecuteContext(ctx); err != nil && !errors.Is(err, context.Canceled) {
		fmt.Fprintf(os.Stderr, "bp error: %v\n", err)
		os.Exit(1)
	}
}

func discoverModules() ([]string, error) {
	entries, err := os.ReadDir("modules")
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	var out []string
	for _, e := range entries {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		if _, err := os.Stat(filepath.Join("modules", e.Name(), "module.yaml")); err == nil {
			out = append(out, e.Name())
		}
	}
	sort.Strings(out)
	return out, nil
}

func ensureEnvFile() error {
	if _, err := os.Stat(".env"); err == nil {
		return nil
	}
	raw, err := os.ReadFile(".env.example")
	if err != nil {
		return nil
	}
	if err := os.WriteFile(".env", raw, 0o600); err != nil {
		return err
	}
	fmt.Println("[bp] Created .env from .env.example — update DATABASE_URL and REDIS_URL for your environment.")
	_ = godotenv.Load()
	return nil
}

func runSetup(ctx context.Context) error {
	if err := ensureEnvFile(); err != nil {
		return err
	}
	if err := runFg(ctx, ".", nil, "pnpm", "install"); err != nil {
		return err
	}
	if err := runFg(ctx, ".", nil, "pnpm", "-r", "--if-present", "build"); err != nil {
		return err
	}
	return buildAllGo(ctx, "", false)
}

func runGen(ctx context.Context) error {
	fmt.Println("[bp] Running Protobuf codegen (buf)...")
	if err := runFg(ctx, ".", nil, "go", "run", "github.com/bufbuild/buf/cmd/buf@latest", "generate"); err != nil {
		return err
	}
	mods, err := discoverModules()
	if err != nil {
		return err
	}
	for _, m := range mods {
		modDir := filepath.Join("modules", m)
		if _, err := os.Stat(filepath.Join(modDir, "sqlc.yaml")); err == nil {
			fmt.Printf("[bp] Running sqlc for module %s...\n", m)
			if err := runFg(ctx, modDir, nil, "go", "run", "github.com/sqlc-dev/sqlc/cmd/sqlc@latest", "generate"); err != nil {
				return err
			}
		}
		if _, err := os.Stat(filepath.Join(modDir, "gqlgen.yml")); err == nil {
			fmt.Printf("[bp] Running gqlgen for module %s...\n", m)
			if err := runFg(ctx, modDir, nil, "go", "run", "github.com/99designs/gqlgen@latest", "generate"); err != nil {
				return err
			}
		}
	}
	return runTSGraphQLCodegen()
}

func runBuild(ctx context.Context, target string, release, skipGen bool) error {
	if !skipGen {
		if err := runGen(ctx); err != nil {
			return err
		}
	}
	if err := runFg(ctx, ".", nil, "pnpm", "-r", "--if-present", "typecheck"); err != nil {
		return err
	}
	if err := runFg(ctx, ".", nil, "pnpm", "-r", "--if-present", "build"); err != nil {
		return err
	}
	if err := buildAllGo(ctx, target, release); err != nil {
		return err
	}
	if err := stageExplodedDist(target); err != nil {
		return err
	}
	return writeSHA256Sums()
}

func stageExplodedDist(target string) error {
	fmt.Println("[bp] Staging exploded dist/ layout...")
	if err := copyDir("host/web/dist", filepath.Join("dist", "web")); err != nil {
		return fmt.Errorf("stage dist/web: %w", err)
	}
	mods, err := discoverModules()
	if err != nil {
		return err
	}
	for _, m := range mods {
		modWebDist := filepath.Join("modules", m, "web", "dist")
		if info, err := os.Stat(modWebDist); err == nil && info.IsDir() {
			if err := copyDir(modWebDist, filepath.Join("dist", "assets", m)); err != nil {
				return fmt.Errorf("stage dist/assets/%s: %w", m, err)
			}
		}
	}
	for _, cfgFile := range []string{"baseplate.yaml", ".env.example"} {
		if _, err := os.Stat(cfgFile); err == nil {
			if err := copyFile(cfgFile, filepath.Join("dist", cfgFile)); err != nil {
				return fmt.Errorf("stage dist/%s: %w", cfgFile, err)
			}
		}
	}
	if err := stageTypstBinary(target); err != nil {
		return err
	}
	return os.MkdirAll(filepath.Join("dist", "files"), 0o755)
}

func stageTypstBinary(target string) error {
	goos, goarch := runtime.GOOS, runtime.GOARCH
	isCross := false
	if target != "" {
		parts := strings.SplitN(target, "/", 2)
		if len(parts) == 2 {
			goos, goarch = parts[0], parts[1]
			isCross = goos != runtime.GOOS || goarch != runtime.GOARCH
		}
	}
	ext := ""
	if goos == "windows" {
		ext = ".exe"
	}
	dst := filepath.Join("dist", "typst"+ext)

	var src string
	if isCross {
		envKey := fmt.Sprintf("TYPST_BIN_%s_%s", strings.ToUpper(goos), strings.ToUpper(goarch))
		if p := os.Getenv(envKey); p != "" {
			if _, err := os.Stat(p); err == nil {
				src = p
			}
		}
		if src == "" {
			fmt.Printf("[bp] Skipping typst binary for cross-target %s/%s (set %s to bundle it)\n", goos, goarch, envKey)
			return nil
		}
	} else {
		for _, candidate := range []string{
			os.Getenv("TYPST_BIN"),
			"/opt/homebrew/bin/typst",
			"/usr/local/bin/typst",
		} {
			if candidate == "" {
				continue
			}
			if _, err := os.Stat(candidate); err == nil {
				src = candidate
				break
			}
		}
		if src == "" {
			if p, err := exec.LookPath("typst"); err == nil {
				src = p
			}
		}
		if src == "" {
			fmt.Println("[bp] Warning: typst binary not found in PATH; PDF exports will require typst installed at runtime")
			return nil
		}
	}

	if resolved, err := filepath.EvalSymlinks(src); err == nil {
		src = resolved
	}
	if err := copyFile(src, dst); err != nil {
		return fmt.Errorf("stage dist/typst: %w", err)
	}
	if err := os.Chmod(dst, 0o755); err != nil {
		return fmt.Errorf("chmod dist/typst: %w", err)
	}
	fmt.Printf("[bp] Bundled typst binary -> %s\n", dst)
	return nil
}

func copyDir(src, dst string) error {
	if err := os.RemoveAll(dst); err != nil {
		return err
	}
	return filepath.WalkDir(src, func(p string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(src, p)
		if err != nil {
			return err
		}
		target := filepath.Join(dst, rel)
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		return copyFile(p, target)
	})
}

func copyFile(src, dst string) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()
	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Close()
}

func buildModuleBinary(ctx context.Context, modID, goos, goarch string, release bool) error {
	if err := os.MkdirAll("dist/modules", 0o755); err != nil {
		return err
	}
	ext := ""
	if goos == "windows" {
		ext = ".exe"
	}
	finalPath := filepath.Join("dist", "modules", modID+ext)
	tmpPath := finalPath + ".tmp"

	args := []string{"build"}
	if release {
		args = append(args, "-trimpath", "-ldflags", "-s -w")
	}
	args = append(args, "-o", tmpPath, "./modules/"+modID+"/cmd/"+modID)

	env := []string{"CGO_ENABLED=0"}
	if goos != "" {
		env = append(env, "GOOS="+goos)
	}
	if goarch != "" {
		env = append(env, "GOARCH="+goarch)
	}

	if err := runFg(ctx, ".", env, "go", args...); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return os.Rename(tmpPath, finalPath)
}

func buildAllGo(ctx context.Context, target string, release bool) error {
	var goos, goarch string
	if target != "" {
		parts := strings.SplitN(target, "/", 2)
		if len(parts) != 2 {
			return fmt.Errorf("invalid --target %q (expected os/arch)", target)
		}
		goos, goarch = parts[0], parts[1]
	}

	mods, err := discoverModules()
	if err != nil {
		return err
	}
	for _, m := range mods {
		fmt.Printf("[bp] Building module %s...\n", m)
		if err := buildModuleBinary(ctx, m, goos, goarch, release); err != nil {
			return err
		}
	}

	ext := ""
	if goos == "windows" {
		ext = ".exe"
	}
	args := []string{"build"}
	if release {
		args = append(args, "-trimpath", "-ldflags", "-s -w")
	}
	args = append(args, "-o", filepath.Join("dist", "host"+ext), "./host/cmd/host")

	env := []string{"CGO_ENABLED=0"}
	if goos != "" {
		env = append(env, "GOOS="+goos)
	}
	if goarch != "" {
		env = append(env, "GOARCH="+goarch)
	}
	fmt.Println("[bp] Building host...")
	if err := runFg(ctx, ".", env, "go", args...); err != nil {
		return err
	}

	cliArgs := []string{"build"}
	if release {
		cliArgs = append(cliArgs, "-trimpath", "-ldflags", "-s -w")
	}
	cliArgs = append(cliArgs, "-o", filepath.Join("dist", "pluginctl"+ext), "./tools/pluginctl")
	fmt.Println("[bp] Building pluginctl...")
	if err := runFg(ctx, ".", env, "go", cliArgs...); err != nil {
		return err
	}

	bpArgs := []string{"build"}
	if release {
		bpArgs = append(bpArgs, "-trimpath", "-ldflags", "-s -w")
	}
	bpArgs = append(bpArgs, "-o", filepath.Join("dist", "bp"+ext), "./tools/bp")
	fmt.Println("[bp] Building bp CLI...")
	return runFg(ctx, ".", env, "go", bpArgs...)
}

func writeSHA256Sums() error {
	var lines []string
	_ = filepath.WalkDir("dist", func(p string, d os.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			if p == filepath.Join("dist", "assets") || p == filepath.Join("dist", "files") || p == filepath.Join("dist", "web") {
				return filepath.SkipDir
			}
			return nil
		}
		if strings.HasSuffix(p, "SHA256SUMS") || strings.HasSuffix(p, ".tmp") || p == filepath.Join("dist", "baseplate.yaml") || p == filepath.Join("dist", ".env.example") {
			return nil
		}
		b, err := os.ReadFile(p)
		if err != nil {
			return nil
		}
		sum := sha256.Sum256(b)
		lines = append(lines, fmt.Sprintf("%s  %s", hex.EncodeToString(sum[:]), filepath.ToSlash(p)))
		return nil
	})
	sort.Strings(lines)
	return os.WriteFile(filepath.Join("dist", "SHA256SUMS"), []byte(strings.Join(lines, "\n")+"\n"), 0o644)
}

func runTest(ctx context.Context) error {
	if err := runFg(ctx, ".", nil, "pnpm", "-r", "--if-present", "typecheck"); err != nil {
		return err
	}
	mods, err := discoverModules()
	if err != nil {
		return err
	}
	pkgs := []string{"./sdk/go/...", "./host/...", "./tools/pluginctl/...", "./tools/bp/..."}
	for _, m := range mods {
		pkgs = append(pkgs, "./modules/"+m+"/...")
	}
	if err := runFg(ctx, ".", []string{"CGO_ENABLED=0"}, "go", append([]string{"vet"}, pkgs...)...); err != nil {
		return err
	}
	return runFg(ctx, ".", []string{"CGO_ENABLED=0"}, "go", append([]string{"test", "-count=1"}, pkgs...)...)
}

func runDev(ctx context.Context) error {
	if err := ensureEnvFile(); err != nil {
		return err
	}

	// Ensure embedded dist directories have at least a built asset if empty
	if _, err := os.Stat("host/web/dist/index.html"); os.IsNotExist(err) {
		fmt.Println("[bp] Building initial frontend bundles for go:embed...")
		if err := runFg(ctx, ".", nil, "pnpm", "-r", "--if-present", "build"); err != nil {
			return err
		}
	}

	mods, err := discoverModules()
	if err != nil {
		return err
	}
	for _, m := range mods {
		fmt.Printf("[bp] Building module %s...\n", m)
		if err := buildModuleBinary(ctx, m, runtime.GOOS, runtime.GOARCH, false); err != nil {
			return err
		}
	}

	var procsMu sync.Mutex
	var webCmd *exec.Cmd
	var hostCmd *exec.Cmd
	var hostDone chan struct{}
	var hostStopping bool
	var wg sync.WaitGroup
	errCh := make(chan error, 4)

	startHost := func() {
		cmd := exec.Command("go", "run", "./host/cmd/host", "serve")
		cmd.Dir = "."
		cmd.Env = append(os.Environ(), "DEV_MODE=true", "VITE_DEV_URL=http://127.0.0.1:5173")
		setProcessGroup(cmd)

		stdout, _ := cmd.StdoutPipe()
		stderr, _ := cmd.StderrPipe()
		if err := cmd.Start(); err != nil {
			errCh <- fmt.Errorf("start host: %w", err)
			return
		}

		doneCh := make(chan struct{})
		procsMu.Lock()
		hostCmd = cmd
		hostDone = doneCh
		hostStopping = false
		procsMu.Unlock()

		wg.Add(2)
		go streamPrefixed(&wg, "host", stdout)
		go streamPrefixed(&wg, "host", stderr)
		go func() {
			err := cmd.Wait()
			close(doneCh)
			procsMu.Lock()
			intentional := hostStopping
			procsMu.Unlock()
			if !intentional && ctx.Err() == nil && err != nil {
				errCh <- fmt.Errorf("host exited: %w", err)
			}
		}()
	}

	restartHost := func() {
		procsMu.Lock()
		cmd := hostCmd
		doneCh := hostDone
		hostStopping = true
		procsMu.Unlock()

		if cmd != nil {
			terminateProcessGroup(cmd)
			if doneCh != nil {
				select {
				case <-doneCh:
				case <-time.After(3 * time.Second):
					killProcessGroup(cmd)
					<-doneCh
				}
			}
		}
		if ctx.Err() == nil {
			fmt.Println("[watch] Restarting host...")
			startHost()
		}
	}

	startWeb := func() {
		cmd := exec.Command("pnpm", "--filter", "shell", "dev")
		cmd.Dir = "."
		cmd.Env = os.Environ()
		setProcessGroup(cmd)

		stdout, _ := cmd.StdoutPipe()
		stderr, _ := cmd.StderrPipe()
		if err := cmd.Start(); err != nil {
			errCh <- fmt.Errorf("start web: %w", err)
			return
		}
		procsMu.Lock()
		webCmd = cmd
		procsMu.Unlock()

		wg.Add(2)
		go streamPrefixed(&wg, "web", stdout)
		go streamPrefixed(&wg, "web", stderr)
		go func() {
			err := cmd.Wait()
			if ctx.Err() == nil && err != nil {
				errCh <- fmt.Errorf("web exited: %w", err)
			}
		}()
	}

	startHost()
	startWeb()
	fmt.Println("[bp] Application ready at http://localhost:8080 (single port with live Vite HMR)")

	// Start module & host Go watchers
	wg.Add(2)
	go func() {
		defer wg.Done()
		watchModules(ctx, mods)
	}()
	go func() {
		defer wg.Done()
		watchHost(ctx, restartHost)
	}()

	var exitErr error
	select {
	case <-ctx.Done():
		fmt.Println("\n[bp] Shutting down host, Vite shell, and watchers cleanly...")
	case exitErr = <-errCh:
		fmt.Printf("\n[bp] %v — shutting down remaining processes...\n", exitErr)
	}

	// Graceful process-group shutdown
	procsMu.Lock()
	hostStopping = true
	hCmd := hostCmd
	wCmd := webCmd
	procsMu.Unlock()
	terminateProcessGroup(hCmd)
	terminateProcessGroup(wCmd)

	done := make(chan struct{})
	go func() {
		wg.Wait()
		close(done)
	}()

	select {
	case <-done:
	case <-time.After(5 * time.Second):
		killProcessGroup(hCmd)
		killProcessGroup(wCmd)
	}

	return exitErr
}

func dirSourceFingerprint(dirs []string, exts []string) string {
	var files []string
	for _, root := range dirs {
		_ = filepath.WalkDir(root, func(p string, d os.DirEntry, err error) error {
			if err != nil {
				return nil
			}
			if d.IsDir() {
				name := d.Name()
				if name == "node_modules" || name == "dist" || name == ".vite" || name == ".tanstack" || name == ".git" {
					return filepath.SkipDir
				}
				return nil
			}
			for _, ext := range exts {
				if strings.HasSuffix(p, ext) {
					files = append(files, p)
					break
				}
			}
			return nil
		})
	}
	sort.Strings(files)
	h := sha256.New()
	for _, f := range files {
		_, _ = h.Write([]byte(f))
		if data, err := os.ReadFile(f); err == nil {
			_, _ = h.Write(data)
		}
	}
	return hex.EncodeToString(h.Sum(nil))
}

func isSourceWriteOp(ev fsnotify.Event) bool {
	return ev.Has(fsnotify.Write) || ev.Has(fsnotify.Create) || ev.Has(fsnotify.Remove) || ev.Has(fsnotify.Rename)
}

func watchHost(ctx context.Context, onReload func()) {
	watcher, err := fsnotify.NewWatcher()
	if err != nil {
		return
	}
	defer watcher.Close()

	dirs := []string{"host", filepath.Join("sdk", "go")}
	exts := []string{".go"}
	for _, root := range dirs {
		_ = filepath.WalkDir(root, func(p string, d os.DirEntry, err error) error {
			if err != nil || !d.IsDir() {
				return nil
			}
			name := d.Name()
			if name == "dist" || name == "node_modules" || name == ".git" {
				return filepath.SkipDir
			}
			return watcher.Add(p)
		})
	}

	lastHash := dirSourceFingerprint(dirs, exts)
	var mu sync.Mutex
	var timer *time.Timer
	var building bool

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-watcher.Events:
			if !ok {
				return
			}
			if !isSourceWriteOp(ev) || !strings.HasSuffix(ev.Name, ".go") {
				continue
			}
			mu.Lock()
			if timer != nil {
				timer.Stop()
			}
			timer = time.AfterFunc(450*time.Millisecond, func() {
				if ctx.Err() != nil {
					return
				}
				mu.Lock()
				if building {
					mu.Unlock()
					return
				}
				nextHash := dirSourceFingerprint(dirs, exts)
				if nextHash == lastHash {
					mu.Unlock()
					return
				}
				building = true
				mu.Unlock()

				onReload()

				mu.Lock()
				lastHash = nextHash
				building = false
				mu.Unlock()
			})
			mu.Unlock()
		case <-watcher.Errors:
		}
	}
}

func watchModules(ctx context.Context, mods []string) {
	watcher, err := fsnotify.NewWatcher()
	if err != nil {
		return
	}
	defer watcher.Close()

	exts := []string{".go", ".graphqls", ".cedar"}
	lastHash := make(map[string]string, len(mods))
	for _, m := range mods {
		root := filepath.Join("modules", m)
		lastHash[m] = dirSourceFingerprint([]string{root}, exts)
		_ = filepath.WalkDir(root, func(p string, d os.DirEntry, err error) error {
			if err != nil || !d.IsDir() {
				return nil
			}
			name := d.Name()
			if name == "node_modules" || name == "dist" || name == ".vite" || name == ".tanstack" || name == ".git" {
				return filepath.SkipDir
			}
			return watcher.Add(p)
		})
	}

	var mu sync.Mutex
	timers := make(map[string]*time.Timer)
	inFlight := make(map[string]bool)

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-watcher.Events:
			if !ok {
				return
			}
			if !isSourceWriteOp(ev) {
				continue
			}
			if !(strings.HasSuffix(ev.Name, ".go") || strings.HasSuffix(ev.Name, ".graphqls") || strings.HasSuffix(ev.Name, ".cedar")) {
				continue
			}
			parts := strings.Split(filepath.ToSlash(ev.Name), "/")
			if len(parts) < 2 || parts[0] != "modules" {
				continue
			}
			modID := parts[1]

			mu.Lock()
			if t, exists := timers[modID]; exists {
				t.Stop()
			}
			timers[modID] = time.AfterFunc(450*time.Millisecond, func() {
				if ctx.Err() != nil {
					return
				}
				root := filepath.Join("modules", modID)
				mu.Lock()
				if inFlight[modID] {
					mu.Unlock()
					return
				}
				nextHash := dirSourceFingerprint([]string{root}, exts)
				if nextHash == lastHash[modID] {
					mu.Unlock()
					return
				}
				inFlight[modID] = true
				mu.Unlock()

				start := time.Now()
				if err := buildModuleBinary(ctx, modID, runtime.GOOS, runtime.GOARCH, false); err != nil {
					fmt.Printf("[watch] Rebuild %s failed: %v\n", modID, err)
				} else {
					fmt.Printf("[watch] Rebuilt %s (%s) -> host will hot-reload\n", modID, time.Since(start).Round(time.Millisecond))
				}

				mu.Lock()
				lastHash[modID] = nextHash
				inFlight[modID] = false
				mu.Unlock()
			})
			mu.Unlock()
		case <-watcher.Errors:
		}
	}
}

func streamPrefixed(wg *sync.WaitGroup, prefix string, r io.ReadCloser) {
	defer wg.Done()
	if r == nil {
		return
	}
	sc := bufio.NewScanner(r)
	for sc.Scan() {
		fmt.Printf("[%s] %s\n", prefix, sc.Text())
	}
}

func runFg(ctx context.Context, dir string, extraEnv []string, name string, args ...string) error {
	cmd := exec.CommandContext(ctx, name, args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), extraEnv...)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	return cmd.Run()
}

func sanitizeMigrationName(raw string) (string, error) {
	var b strings.Builder
	prevUnderscore := false
	for _, r := range strings.ToLower(strings.TrimSpace(raw)) {
		switch {
		case (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9'):
			b.WriteRune(r)
			prevUnderscore = false
		case r == '_' || r == '-' || r == ' ':
			if b.Len() > 0 && !prevUnderscore {
				b.WriteByte('_')
				prevUnderscore = true
			}
		}
	}
	slug := strings.Trim(b.String(), "_")
	if slug == "" {
		return "", fmt.Errorf("invalid migration name %q", raw)
	}
	return slug, nil
}

func createMigrationFile(module, rawName string) (string, error) {
	slug, err := sanitizeMigrationName(rawName)
	if err != nil {
		return "", err
	}
	target := strings.TrimSpace(module)
	if target == "" || target == "host" {
		target = filepath.Join("host", "migrations")
	} else {
		target = filepath.Join("modules", target, "migrations")
	}
	if err := os.MkdirAll(target, 0o755); err != nil {
		return "", fmt.Errorf("create migrations dir: %w", err)
	}
	entries, err := os.ReadDir(target)
	if err != nil {
		return "", fmt.Errorf("read migrations dir: %w", err)
	}
	maxSeq := 0
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".sql") {
			continue
		}
		prefix, _, ok := strings.Cut(e.Name(), "_")
		if !ok {
			continue
		}
		if seq, convErr := strconv.Atoi(prefix); convErr == nil && seq > maxSeq {
			maxSeq = seq
		}
	}
	filename := fmt.Sprintf("%03d_%s.sql", maxSeq+1, slug)
	fullPath := filepath.Join(target, filename)
	header := fmt.Sprintf("-- Migration: %s\n-- Created: %s\n\nBEGIN;\n\n\n\nCOMMIT;\n", filename, time.Now().UTC().Format(time.RFC3339))
	if err := os.WriteFile(fullPath, []byte(header), 0o644); err != nil {
		return "", fmt.Errorf("write migration file: %w", err)
	}
	return fullPath, nil
}
