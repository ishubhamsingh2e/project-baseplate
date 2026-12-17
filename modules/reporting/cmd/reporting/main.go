package main

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"strings"

	"github.com/99designs/gqlgen/graphql"
	"github.com/99designs/gqlgen/graphql/executor"
	"github.com/hashicorp/go-plugin"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/project-baseplate/baseplate/modules/reporting"
	"github.com/project-baseplate/baseplate/modules/reporting/graph"
	"github.com/project-baseplate/baseplate/modules/reporting/graph/generated"
	"github.com/project-baseplate/baseplate/modules/reporting/internal/action"
	"github.com/project-baseplate/baseplate/modules/reporting/internal/service"
	"github.com/project-baseplate/baseplate/modules/reporting/migrations"
	reportingweb "github.com/project-baseplate/baseplate/modules/reporting/web"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

type reportingServer struct {
	platformv1.UnimplementedModuleServiceServer
	authz   *sdk.Authorizer
	broker  *plugin.GRPCBroker
	pool    *pgxpool.Pool
	hostSvc platformv1.HostServiceClient
	actions *action.Actions
	exec    *executor.Executor
}

func newReportingServer(authz *sdk.Authorizer) *reportingServer {
	s := &reportingServer{authz: authz}
	s.rebuildExecutor(nil, nil)
	return s
}

func (s *reportingServer) SetHostBroker(b *plugin.GRPCBroker) {
	s.broker = b
}

func (s *reportingServer) rebuildExecutor(pool *pgxpool.Pool, hostSvc platformv1.HostServiceClient) {
	svc := service.New(s.authz)
	act := action.New(pool, svc, hostSvc)
	s.actions = act
	cfg := generated.Config{
		Resolvers: &graph.Resolver{Actions: act},
		Directives: generated.DirectiveRoot{
			Requires: func(ctx context.Context, _ any, next graphql.Resolver, _ string) (any, error) {
				return next(ctx)
			},
		},
	}
	s.exec = executor.New(generated.NewExecutableSchema(cfg))
}

func (s *reportingServer) Manifest(_ context.Context, _ *platformv1.ManifestRequest) (*platformv1.ManifestResponse, error) {
	sdlBytes, err := reporting.ModuleFS.ReadFile("graph/schema.graphqls")
	if err != nil {
		return nil, err
	}
	return sdk.BuildManifest(reporting.ModuleFS, "module.yaml", string(sdlBytes))
}

func (s *reportingServer) Init(ctx context.Context, req *platformv1.InitRequest) (*platformv1.InitResponse, error) {
	if req.HostBrokerId != 0 && s.broker != nil {
		hostSvc, _, err := sdk.DialHostService(s.broker, req.HostBrokerId)
		if err != nil {
			return nil, fmt.Errorf("dial host service: %w", err)
		}
		s.hostSvc = hostSvc
	}
	if req.Dsn != "" {
		pool, err := sdk.OpenPool(ctx, req.Dsn)
		if err != nil {
			return nil, err
		}
		s.pool = pool
	}
	s.rebuildExecutor(s.pool, s.hostSvc)
	slog.Info("reporting module initialized", "env", req.Environment, "hasDSN", req.Dsn != "", "hasHostSvc", s.hostSvc != nil)
	return &platformv1.InitResponse{}, nil
}

func (s *reportingServer) Migrate(ctx context.Context, req *platformv1.MigrateRequest) (*platformv1.MigrateResponse, error) {
	if req.Dsn == "" {
		return &platformv1.MigrateResponse{}, nil
	}
	pool := s.pool
	if pool == nil {
		var err error
		pool, err = sdk.OpenPool(ctx, req.Dsn)
		if err != nil {
			return nil, err
		}
		defer pool.Close()
	}

	db := stdlib.OpenDBFromPool(pool)
	defer db.Close()

	goose.SetBaseFS(migrations.FS)
	if err := goose.SetDialect("postgres"); err != nil {
		return nil, err
	}
	goose.SetTableName("reporting.goose_db_version")
	if err := goose.UpContext(ctx, db, "."); err != nil {
		return nil, err
	}
	return &platformv1.MigrateResponse{}, nil
}

func (s *reportingServer) Execute(ctx context.Context, req *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
	return sdk.RunGraphQL(ctx, s.exec, req)
}

func (s *reportingServer) HandleJob(ctx context.Context, req *platformv1.HandleJobRequest) (*platformv1.HandleJobResponse, error) {
	switch req.Kind {
	case "reporting.export":
		if err := s.actions.HandleExportJob(ctx, req.PayloadJson); err != nil {
			return nil, err
		}
		return &platformv1.HandleJobResponse{}, nil
	case "reporting.scheduled_run":
		if err := s.actions.HandleExportJob(ctx, req.PayloadJson); err != nil {
			return nil, err
		}
		return &platformv1.HandleJobResponse{}, nil
	default:
		return nil, fmt.Errorf("unknown job kind: %s", req.Kind)
	}
}

func (s *reportingServer) Assets(_ *platformv1.AssetsRequest, stream platformv1.ModuleService_AssetsServer) error {
	sub, err := fs.Sub(reportingweb.Dist, "dist")
	if err != nil {
		return err
	}
	return fs.WalkDir(sub, ".", func(p string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil || d.IsDir() || strings.HasSuffix(p, ".gitkeep") {
			return walkErr
		}
		raw, err := fs.ReadFile(sub, p)
		if err != nil {
			return err
		}
		return stream.Send(&platformv1.AssetsResponse{
			Path:  p,
			Chunk: raw,
			Eof:   true,
		})
	})
}

func (s *reportingServer) Health(_ context.Context, _ *platformv1.HealthRequest) (*platformv1.HealthResponse, error) {
	return &platformv1.HealthResponse{Ok: true, Status: "ready"}, nil
}

func main() {
	authz, err := sdk.NewAuthorizer(reporting.ModuleFS)
	if err != nil {
		slog.Error("failed initializing reporting authorizer", "error", err)
		os.Exit(1)
	}
	sdk.Serve(newReportingServer(authz))
}
