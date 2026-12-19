package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/alexedwards/scs/v2"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
	"github.com/project-baseplate/baseplate/host/internal/assets"
	"github.com/project-baseplate/baseplate/host/internal/audit"
	"github.com/project-baseplate/baseplate/host/internal/auth"
	"github.com/project-baseplate/baseplate/host/internal/authz"
	"github.com/project-baseplate/baseplate/host/internal/cache"
	"github.com/project-baseplate/baseplate/host/internal/config"
	"github.com/project-baseplate/baseplate/host/internal/database"
	"github.com/project-baseplate/baseplate/host/internal/events"
	"github.com/project-baseplate/baseplate/host/internal/gateway"
	"github.com/project-baseplate/baseplate/host/internal/hostsvc"
	"github.com/project-baseplate/baseplate/host/internal/jobs"
	"github.com/project-baseplate/baseplate/host/internal/observability"
	"github.com/project-baseplate/baseplate/host/internal/platform/files"
	"github.com/project-baseplate/baseplate/host/internal/platform/logging"
	"github.com/project-baseplate/baseplate/host/internal/platform/notify"
	"github.com/project-baseplate/baseplate/host/internal/platform/reporting"
	"github.com/project-baseplate/baseplate/host/internal/platform/scheduler"
	"github.com/project-baseplate/baseplate/host/internal/platform/templates"
	"github.com/project-baseplate/baseplate/host/internal/platform/updates"
	"github.com/project-baseplate/baseplate/host/internal/registry"
	"github.com/project-baseplate/baseplate/host/internal/supervisor"
	"github.com/project-baseplate/baseplate/host/internal/system"
	hostweb "github.com/project-baseplate/baseplate/host/web"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"github.com/spf13/cobra"
)

func main() {
	_ = godotenv.Load()

	rootCmd := &cobra.Command{
		Use:   "host",
		Short: config.AppName + " modular platform host",
	}

	serveCmd := &cobra.Command{
		Use:   "serve",
		Short: "Start the platform host and supervise module processes",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runServe(cmd.Context())
		},
	}

	adminCmd := &cobra.Command{
		Use:   "admin",
		Short: "Administrative commands",
	}

	var email, password, tenantSlug string
	adminCreateCmd := &cobra.Command{
		Use:   "create",
		Short: "Seed default tenant, super-admin role, and initial admin user",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runAdminCreate(cmd.Context(), email, password, tenantSlug)
		},
	}
	adminCreateCmd.Flags().StringVar(&email, "email", "", "Admin email address")
	adminCreateCmd.Flags().StringVar(&password, "password", "", "Admin password")
	adminCreateCmd.Flags().StringVar(&tenantSlug, "tenant-slug", "default", "Tenant slug")
	_ = adminCreateCmd.MarkFlagRequired("email")
	_ = adminCreateCmd.MarkFlagRequired("password")

	adminCmd.AddCommand(adminCreateCmd)

	auditCmd := &cobra.Command{Use: "audit", Short: "Audit log commands"}
	auditVerifyCmd := &cobra.Command{
		Use:   "verify",
		Short: "Verify cryptographic SHA-256 hash chain in platform.audit_logs",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runAuditVerify(cmd.Context())
		},
	}
	auditCmd.AddCommand(auditVerifyCmd)

	pluginCmd := &cobra.Command{Use: "plugin", Short: "Manage installed plugin packages"}
	pluginListCmd := &cobra.Command{
		Use:   "list",
		Short: "List discovered module binaries and their SHA-256 checksums",
		RunE: func(_ *cobra.Command, _ []string) error {
			cfg, err := config.Load()
			if err != nil {
				return err
			}
			bins, err := registry.DiscoverBinaries(cfg.ModulesDir)
			if err != nil {
				return err
			}
			return json.NewEncoder(os.Stdout).Encode(bins)
		},
	}
	pluginCmd.AddCommand(pluginListCmd)

	rootCmd.AddCommand(serveCmd, adminCmd, auditCmd, pluginCmd)
	rootCmd.RunE = serveCmd.RunE

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	if err := rootCmd.ExecuteContext(ctx); err != nil {
		if errors.Is(err, errRestartRequested) {
			slog.Info("Re-executing host process for restart")
			if exe, exeErr := os.Executable(); exeErr == nil {
				if execErr := syscall.Exec(exe, os.Args, os.Environ()); execErr != nil {
					slog.Error("failed to re-exec host", "error", execErr)
					os.Exit(1)
				}
			}
			os.Exit(0)
		}
		slog.Error("host exited with error", "error", err)
		os.Exit(1)
	}
}

func runAdminCreate(ctx context.Context, email, password, tenantSlug string) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required for admin create")
	}

	pool, err := database.OpenPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := database.MigratePlatform(ctx, pool); err != nil {
		return err
	}

	var tenantID uuid.UUID
	err = pool.QueryRow(ctx, `
		INSERT INTO platform.tenants (slug, name)
		VALUES ($1, $2)
		ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
		RETURNING id`, tenantSlug, config.AppName).Scan(&tenantID)
	if err != nil {
		return fmt.Errorf("upsert tenant: %w", err)
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return fmt.Errorf("hash password: %w", err)
	}

	var userID uuid.UUID
	err = pool.QueryRow(ctx, `
		INSERT INTO platform.users (id, tenant_id, user_type, email, password_hash, is_super_admin, is_active)
		VALUES ($1, $2, 'staff', $3, $4, TRUE, TRUE)
		ON CONFLICT (tenant_id, email) DO UPDATE
		SET password_hash = EXCLUDED.password_hash,
		    is_super_admin = TRUE,
		    is_active = TRUE,
		    deleted_at = NULL,
		    updated_at = now()
		RETURNING id`,
		uuid.New(), tenantID, email, hash,
	).Scan(&userID)
	if err != nil {
		return fmt.Errorf("create admin user: %w", err)
	}

	slog.Info("Super admin ready", "tenantId", tenantID, "userId", userID, "email", email)
	return nil
}

func runAuditVerify(ctx context.Context) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required for audit verify")
	}
	pool, err := database.OpenPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	count, err := audit.NewService(pool).VerifyChain(ctx)
	if err != nil {
		return err
	}
	slog.Info("Audit hash chain verified", "entries", count)
	return nil
}

var errRestartRequested = errors.New("restart requested")

func runServe(parentCtx context.Context) error {
	ctx, cancelServe := context.WithCancel(parentCtx)
	defer cancelServe()
	var restartRequested atomic.Bool

	cfg, err := config.Load()
	if err != nil {
		return err
	}

	var pool *pgxpool.Pool
	if cfg.DatabaseURL != "" {
		pool, err = database.OpenPool(ctx, cfg.DatabaseURL)
		if err != nil {
			return err
		}
		defer pool.Close()
		if err := database.MigratePlatform(ctx, pool); err != nil {
			return err
		}
	}

	logMgr := logging.NewManager(pool, cfg.DataDir)
	defer func() {
		shutCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = logMgr.Close(shutCtx)
	}()
	_ = logMgr.LoadFromDB(ctx)
	slog.SetDefault(slog.New(logging.NewSlogHandler(logMgr)))
	go func() {
		ticker := time.NewTicker(1 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				_, _ = logMgr.RunMaintenance(ctx)
			}
		}
	}()

	cacheClient, err := cache.Connect(ctx, cfg.RedisURL)
	if err != nil {
		return err
	}
	defer func() { _ = cacheClient.Close() }()

	az, err := authz.NewService(pool, cacheClient)
	if err != nil {
		return err
	}
	if err := az.SyncPermissions(ctx, "platform", system.PlatformPermissions); err != nil {
		slog.Error("failed syncing platform permissions", "error", err)
	}

	var userStore auth.UserStore
	var scsStore scs.Store
	if pool != nil {
		userStore = auth.NewPGUserStore(pool)
	} else {
		userStore = auth.NewInMemoryUserStore()
	}
	if rdb := cacheClient.Redis(); rdb != nil {
		scsStore = cache.NewSCSStore(rdb)
	}

	authSvc := auth.NewService(userStore, scsStore, az.ResolveEffective)
	authSvc.SetPool(pool, cfg.MasterKey)
	gw := gateway.New(az)

	auditSvc := audit.NewService(pool)
	tmplSvc := templates.NewService(pool, "")
	notifySvc := notify.NewService(pool, tmplSvc, notify.SMTPConfig{})
	defer func() {
		drainCtx, drainCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer drainCancel()
		_ = notifySvc.Close(drainCtx)
	}()
	hostSvc := hostsvc.New(auditSvc, tmplSvc, notifySvc)
	evReg := events.NewRegistry()

	fileSignKey := []byte(cfg.MasterKey)
	if len(fileSignKey) == 0 {
		fileSignKey = []byte("dev-file-signing-key")
	}
	fileStore, err := files.OpenFromURL(ctx, cfg.StorageURL, filepath.Join(cfg.DataDir, "files"), fileSignKey)
	if err != nil {
		return err
	}
	defer func() { _ = fileStore.Close() }()

	authSvc.SetFiles(fileStore)
	hostSvc.FileSvc = files.NewTenantStorage(fileStore)

	var dsnFunc func(string) string
	if pool != nil {
		dsnFunc = func(moduleID string) string {
			dsn, derr := database.ProvisionModuleDatabase(ctx, pool, cfg.DatabaseURL, moduleID)
			if derr != nil {
				slog.Error("failed provisioning module database", "module", moduleID, "error", derr)
				return ""
			}
			return dsn
		}
	}

	sup := supervisor.New(hostSvc, cfg.Environment, dsnFunc)
	defer sup.StopAll(context.Background())

	if cfg.DevMode {
		go sup.WatchDir(ctx, cfg.ModulesDir)
	}

	reportSvc := reporting.NewService(sup)

	var jobRunner *jobs.Runner
	if pool != nil {
		jobRunner, err = jobs.Start(ctx, pool, sup, evReg)
		if err != nil {
			return err
		}
		defer func() {
			shutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			_ = jobRunner.Stop(shutCtx)
		}()
	}

	assetsDir := filepath.Join(cfg.DataDir, "assets")
	binaries, err := registry.DiscoverBinaries(cfg.ModulesDir)
	if err != nil {
		return err
	}
	for _, b := range binaries {
		if pool != nil {
			var enabled bool
			if err := pool.QueryRow(ctx, `SELECT enabled FROM platform.installed_modules WHERE id = $1`, b.ID).Scan(&enabled); err == nil && !enabled {
				sup.RegisterStopped(b)
				slog.Info("Module disabled; skipping startup", "module", b.ID)
				continue
			}
		}
		if err := sup.StartModule(ctx, b); err != nil {
			slog.Error("failed starting module", "module", b.ID, "error", err)
			continue
		}
		if manifest, ok := sup.Manifest(b.ID); ok {
			if assets.IsReservedID(manifest.Id) {
				slog.Error("module uses reserved id; skipping registration", "module", manifest.Id)
				continue
			}
			if client, ok := sup.Client(b.ID); ok {
				if stream, aerr := client.Assets(ctx, &platformv1.AssetsRequest{}); aerr == nil {
					if uerr := assets.UnpackFromStream(ctx, assetsDir, manifest.Id, stream); uerr != nil {
						slog.Warn("failed unpacking module assets", "module", manifest.Id, "error", uerr)
					}
				}
			}
			var perms []authz.PermissionSpec
			var permKeys []string
			for _, p := range manifest.Permissions {
				perms = append(perms, authz.PermissionSpec{
					Key:         p.Key,
					Module:      manifest.Id,
					Description: p.Description,
				})
				permKeys = append(permKeys, p.Key)
			}
			if len(manifest.Subscribes) > 0 {
				evReg.RegisterModule(manifest.Id, manifest.Subscribes)
			}
			if len(manifest.Templates) > 0 {
				if err := tmplSvc.RegisterModuleDefaults(ctx, manifest.Id, manifest.Templates); err != nil {
					slog.Error("failed registering module templates", "module", manifest.Id, "error", err)
				}
			}
			if len(manifest.Datasets) > 0 {
				reportSvc.RegisterModuleDatasets(manifest.Id, manifest.Datasets)
			}
			if err := az.SyncPermissions(ctx, manifest.Id, perms); err != nil {
				slog.Error("failed syncing permissions", "module", manifest.Id, "error", err)
			}
			modID := manifest.Id
			if err := gw.RegisterModule(modID, manifest.Sdl, permKeys, func(execCtx context.Context, req *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
				client, ok := sup.Client(modID)
				if !ok {
					return nil, fmt.Errorf("module %s unavailable", modID)
				}
				return client.Execute(execCtx, req)
			}); err != nil {
				slog.Error("failed registering module GraphQL", "module", modID, "error", err)
			}
		}
	}

	sysSvc := system.NewService(pool, cfg, az, auditSvc, sup)
	sysSvc.SetLogger(logMgr)
	sysSvc.SetNotifier(notifySvc)
	updMgr := updates.NewManager(pool, cfg.ModulesDir, nil, notifySvc)
	sysSvc.SetUpdater(updMgr)
	sysSvc.SetFiles(fileStore)
	sysSvc.SetRestartHandler(func() {
		restartRequested.Store(true)
		cancelServe()
	})
	schedSvc := scheduler.NewService(pool, nil, cfg.DataDir, func(execCtx context.Context, task scheduler.Task) (string, error) {
		switch task.TaskKind {
		case "log_maintenance":
			sum, err := logMgr.RunMaintenance(execCtx)
			if err != nil {
				return "", err
			}
			return fmt.Sprintf("compressed=%d stashed=%d purgedDb=%d purgedCold=%d", sum.Compressed, sum.Stashed, sum.PurgedDB, sum.PurgedCold), nil
		case "health_sweep":
			if pool != nil {
				if err := pool.Ping(execCtx); err != nil {
					return "", err
				}
			}
			return "health sweep ok", nil
		case "report_export":
			client, ok := sup.Client("reporting")
			if !ok {
				return "", fmt.Errorf("reporting module is not ready")
			}
			if _, err := client.HandleJob(execCtx, &platformv1.HandleJobRequest{
				JobId:       task.ID,
				TenantId:    task.TenantID,
				Kind:        "reporting.scheduled_run",
				PayloadJson: task.ArgsJSON,
			}); err != nil {
				return "", err
			}
			return "dispatched scheduled report export " + task.ID, nil
		default:
			return "executed " + task.TaskKind, nil
		}
	})
	sysSvc.SetScheduler(schedSvc)

	metrics := observability.NewMetrics(pool, sup)

	r := chi.NewRouter()
	r.Use(middleware.RequestID, middleware.Recoverer, metrics.Middleware, authSvc.SessionMiddleware)
	r.Use(logging.HTTPMiddleware(logMgr, func(req *http.Request) (string, string) {
		if p, ok := auth.PrincipalFromRequest(req.Context()); ok {
			return p.TenantID, p.UserID
		}
		return "", ""
	}))

	r.Get("/metrics", metrics.PrometheusHandler)

	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	r.Get("/readyz", func(w http.ResponseWriter, _ *http.Request) {
		statuses := sup.Statuses()
		allReady := true
		for _, st := range statuses {
			if st.State != supervisor.StateReady && st.State != supervisor.StateStopped {
				allReady = false
				break
			}
		}
		w.Header().Set("Content-Type", "application/json")
		if !allReady {
			w.WriteHeader(http.StatusServiceUnavailable)
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"service": config.AppName,
			"ready":   allReady,
			"modules": statuses,
		})
	})

	r.Get("/files/download", func(w http.ResponseWriter, r *http.Request) {
		key := r.URL.Query().Get("key")
		exp, _ := strconv.ParseInt(r.URL.Query().Get("exp"), 10, 64)
		sig := r.URL.Query().Get("sig")
		if !files.VerifyKey(fileSignKey, key, exp, sig) {
			http.Error(w, "invalid or expired download signature", http.StatusForbidden)
			return
		}
		rc, err := fileStore.Open(r.Context(), key)
		if err != nil {
			http.Error(w, "file not found", http.StatusNotFound)
			return
		}
		defer rc.Close()
		_, _ = io.Copy(w, rc)
	})
	r.With(authSvc.RequireAuth).Post("/reports/{key}/export", func(w http.ResponseWriter, r *http.Request) {
		p, _ := auth.PrincipalFromRequest(r.Context())
		var body struct {
			Format  string          `json:"format"`
			Columns []string        `json:"columns"`
			Filters json.RawMessage `json:"filters"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
			http.Error(w, "invalid request body", http.StatusBadRequest)
			return
		}
		ct, out, err := reportSvc.ExportDataset(r.Context(), p, chi.URLParam(r, "key"), body.Format, body.Columns, body.Filters)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", ct)
		_, _ = w.Write(out)
	})

	r.Route("/api/auth", authSvc.Routes)
	r.Post("/graphql/auth", authSvc.GraphQLHandler().ServeHTTP)
	r.With(authSvc.RequireAuth).Handle("/graphql/system", sysSvc.GraphQLHandler(gw))
	r.With(authSvc.RequireAuth).Post("/graphql/{module}", gw.ServeHTTP)
	r.With(authSvc.RequireAuth).Route("/api/system", sysSvc.Routes)

	var viteProxy *httputil.ReverseProxy
	if cfg.DevMode {
		if raw := os.Getenv("VITE_DEV_URL"); raw != "" {
			if target, err := url.Parse(raw); err == nil {
				slog.Info("Proxying frontend dev requests to Vite HMR", "target", raw)
				viteProxy = httputil.NewSingleHostReverseProxy(target)
			}
		}
	}

	assetsHandler := assets.Handler(assetsDir)
	r.Get("/modules/{module}/*", func(w http.ResponseWriter, req *http.Request) {
		if viteProxy != nil && strings.Contains(req.URL.Path, "/web/") {
			viteProxy.ServeHTTP(w, req)
			return
		}
		assetsHandler.ServeHTTP(w, req)
	})
	if viteProxy != nil {
		r.Handle("/*", viteProxy)
	} else {
		webDir := filepath.Join(cfg.DataDir, "web")
		if _, err := os.Stat(filepath.Join(webDir, "index.html")); err == nil {
			slog.Info("Serving exploded frontend from disk", "dir", webDir)
			r.Handle("/*", hostweb.HandlerFromDir(webDir))
		} else {
			r.Handle("/*", hostweb.Handler())
		}
	}

	srv := &http.Server{
		Addr:              cfg.BindAddr,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		slog.Info("Starting "+config.AppName+" host", "addr", cfg.BindAddr, "modulesDir", cfg.ModulesDir)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case <-ctx.Done():
		shutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutCtx)
		if restartRequested.Load() {
			return errRestartRequested
		}
		return nil
	case err := <-errCh:
		return err
	}
}
