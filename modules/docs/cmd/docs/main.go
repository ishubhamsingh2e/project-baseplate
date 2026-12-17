package main

import (
	"context"
	"io/fs"
	"log/slog"
	"os"
	"strings"

	"github.com/99designs/gqlgen/graphql"
	"github.com/99designs/gqlgen/graphql/executor"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/project-baseplate/baseplate/modules/docs"
	"github.com/project-baseplate/baseplate/modules/docs/graph"
	"github.com/project-baseplate/baseplate/modules/docs/graph/generated"
	"github.com/project-baseplate/baseplate/modules/docs/internal/action"
	"github.com/project-baseplate/baseplate/modules/docs/internal/service"
	"github.com/project-baseplate/baseplate/modules/docs/migrations"
	docsweb "github.com/project-baseplate/baseplate/modules/docs/web"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

type docsServer struct {
	platformv1.UnimplementedModuleServiceServer
	authz *sdk.Authorizer
	pool  *pgxpool.Pool
	exec  *executor.Executor
}

func newDocsServer(authz *sdk.Authorizer) *docsServer {
	s := &docsServer{authz: authz}
	s.rebuildExecutor(nil, nil)
	return s
}

func (s *docsServer) rebuildExecutor(pool *pgxpool.Pool, hostSvc platformv1.HostServiceClient) {
	svc := service.New(s.authz)
	act := action.New(pool, svc, hostSvc)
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

func (s *docsServer) Manifest(_ context.Context, _ *platformv1.ManifestRequest) (*platformv1.ManifestResponse, error) {
	sdlBytes, err := docs.ModuleFS.ReadFile("graph/schema.graphqls")
	if err != nil {
		return nil, err
	}
	return sdk.BuildManifest(docs.ModuleFS, "module.yaml", string(sdlBytes))
}

func (s *docsServer) Init(ctx context.Context, req *platformv1.InitRequest) (*platformv1.InitResponse, error) {
	if req.Dsn != "" {
		pool, err := sdk.OpenPool(ctx, req.Dsn)
		if err != nil {
			return nil, err
		}
		s.pool = pool
		s.rebuildExecutor(pool, nil)
	}
	slog.Info("docs module initialized", "env", req.Environment, "hasDSN", req.Dsn != "")
	return &platformv1.InitResponse{}, nil
}

func (s *docsServer) Migrate(ctx context.Context, req *platformv1.MigrateRequest) (*platformv1.MigrateResponse, error) {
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
	goose.SetTableName("docs.goose_db_version")
	if err := goose.UpContext(ctx, db, "."); err != nil {
		return nil, err
	}
	return &platformv1.MigrateResponse{}, nil
}

func (s *docsServer) Execute(ctx context.Context, req *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
	return sdk.RunGraphQL(ctx, s.exec, req)
}

func (s *docsServer) Assets(_ *platformv1.AssetsRequest, stream platformv1.ModuleService_AssetsServer) error {
	sub, err := fs.Sub(docsweb.Dist, "dist")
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

func (s *docsServer) Health(_ context.Context, _ *platformv1.HealthRequest) (*platformv1.HealthResponse, error) {
	return &platformv1.HealthResponse{Ok: true, Status: "ready"}, nil
}

func main() {
	authz, err := sdk.NewAuthorizer(docs.ModuleFS)
	if err != nil {
		slog.Error("failed initializing docs authorizer", "error", err)
		os.Exit(1)
	}
	sdk.Serve(newDocsServer(authz))
}
