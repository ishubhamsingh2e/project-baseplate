package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var validModuleIDRe = regexp.MustCompile(`^[a-z][a-z0-9_]{1,32}$`)

func toTitleName(id string) string {
	parts := strings.Split(id, "_")
	for i, p := range parts {
		if p == "" {
			continue
		}
		parts[i] = strings.ToUpper(p[:1]) + p[1:]
	}
	return strings.Join(parts, " ")
}

func toPascalName(id string) string {
	return strings.ReplaceAll(toTitleName(id), " ", "")
}

// scaffoldModule writes a complete Go + React Module Federation starter module under modules/<id>.
func scaffoldModule(id, displayName string) (string, error) {
	id = strings.TrimSpace(strings.ToLower(id))
	if !validModuleIDRe.MatchString(id) {
		return "", fmt.Errorf("invalid module id %q (must match ^[a-z][a-z0-9_]{1,32}$)", id)
	}
	if displayName == "" {
		displayName = toTitleName(id)
	}

	root := filepath.Join("modules", id)
	if _, err := os.Stat(root); err == nil {
		return "", fmt.Errorf("module directory %s already exists", root)
	}

	files := map[string]string{
		filepath.Join(root, "module.yaml"): fmt.Sprintf(`id: %s
name: %s
version: 0.1.0
sdk: 1
permissions:
  - key: %s.view
    description: View %s records and dashboards
  - key: %s.manage
    description: Create, edit, and delete %s records
subscribes: []
requires: []
schedules: []
`, id, displayName, id, displayName, id, displayName),

		filepath.Join(root, "go.mod"): fmt.Sprintf(`module github.com/project-baseplate/baseplate/modules/%s

go 1.26.0

replace github.com/project-baseplate/baseplate/sdk/go => ../../sdk/go

require (
	github.com/99designs/gqlgen v0.17.98
	github.com/hashicorp/go-plugin v1.8.0
	github.com/jackc/pgx/v5 v5.13.0
	github.com/pressly/goose/v3 v3.30.2
	github.com/project-baseplate/baseplate/sdk/go v0.0.0-00010101000000-000000000000
	github.com/vektah/gqlparser/v2 v2.5.66
)
`, id),

		filepath.Join(root, "embed.go"): fmt.Sprintf(`package %s

import "embed"

//go:embed module.yaml graph/schema.graphqls policies/*.cedar
var ModuleFS embed.FS
`, id),

		filepath.Join(root, "gqlgen.yml"): `schema:
  - graph/schema.graphqls

exec:
  filename: graph/generated/generated.go
  package: generated

model:
  filename: graph/model/models_gen.go
  package: model

resolver:
  layout: follow-schema
  dir: graph
  package: graph
  filename_template: "{name}.resolvers.go"
`,

		filepath.Join(root, "policies", id+".cedar"): fmt.Sprintf(`permit (principal, action, resource)
when {
  context.permission == "%s.view" ||
  context.permission == "%s.manage"
};
`, id, id),

		filepath.Join(root, "graph", "schema.graphqls"): fmt.Sprintf(`directive @requires(perm: String!) on FIELD_DEFINITION

type %sSummary {
  module: String!
  status: String!
}

type Query {
  %sSummary: %sSummary! @requires(perm: "%s.view")
}
`, toPascalName(id), id, toPascalName(id), id),

		filepath.Join(root, "graph", "resolver.go"): `package graph

import "github.com/jackc/pgx/v5/pgxpool"

type Resolver struct {
	Pool *pgxpool.Pool
}
`,

		filepath.Join(root, "migrations", "embed.go"): `package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
`,

		filepath.Join(root, "migrations", "001_init.sql"): fmt.Sprintf(`-- +goose Up
CREATE SCHEMA IF NOT EXISTS %s;

-- +goose Down
DROP SCHEMA IF EXISTS %s CASCADE;
`, id, id),

		filepath.Join(root, "cmd", id, "main.go"): fmt.Sprintf(`package main

import (
	"context"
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
	"github.com/project-baseplate/baseplate/modules/%[1]s"
	"github.com/project-baseplate/baseplate/modules/%[1]s/graph"
	"github.com/project-baseplate/baseplate/modules/%[1]s/graph/generated"
	"github.com/project-baseplate/baseplate/modules/%[1]s/migrations"
	modweb "github.com/project-baseplate/baseplate/modules/%[1]s/web"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

type server struct {
	platformv1.UnimplementedModuleServiceServer
	authz  *sdk.Authorizer
	broker *plugin.GRPCBroker
	pool   *pgxpool.Pool
	exec   *executor.Executor
}

func newServer(authz *sdk.Authorizer) *server {
	s := &server{authz: authz}
	s.rebuildExecutor(nil)
	return s
}

func (s *server) SetHostBroker(b *plugin.GRPCBroker) { s.broker = b }

func (s *server) rebuildExecutor(pool *pgxpool.Pool) {
	cfg := generated.Config{
		Resolvers: &graph.Resolver{Pool: pool},
		Directives: generated.DirectiveRoot{
			Requires: func(ctx context.Context, _ any, next graphql.Resolver, _ string) (any, error) {
				return next(ctx)
			},
		},
	}
	s.exec = executor.New(generated.NewExecutableSchema(cfg))
}

func (s *server) Manifest(_ context.Context, _ *platformv1.ManifestRequest) (*platformv1.ManifestResponse, error) {
	sdlBytes, err := %[1]s.ModuleFS.ReadFile("graph/schema.graphqls")
	if err != nil {
		return nil, err
	}
	return sdk.BuildManifest(%[1]s.ModuleFS, "module.yaml", string(sdlBytes))
}

func (s *server) Init(ctx context.Context, req *platformv1.InitRequest) (*platformv1.InitResponse, error) {
	if req.Dsn != "" {
		pool, err := sdk.OpenPool(ctx, req.Dsn)
		if err != nil {
			return nil, err
		}
		s.pool = pool
	}
	s.rebuildExecutor(s.pool)
	return &platformv1.InitResponse{}, nil
}

func (s *server) Migrate(ctx context.Context, req *platformv1.MigrateRequest) (*platformv1.MigrateResponse, error) {
	if req.Dsn == "" {
		return &platformv1.MigrateResponse{}, nil
	}
	pool, err := sdk.OpenPool(ctx, req.Dsn)
	if err != nil {
		return nil, err
	}
	defer pool.Close()
	db := stdlib.OpenDBFromPool(pool)
	defer db.Close()
	goose.SetBaseFS(migrations.FS)
	if err := goose.SetDialect("postgres"); err != nil {
		return nil, err
	}
	goose.SetTableName("%[1]s.goose_db_version")
	if err := goose.UpContext(ctx, db, "."); err != nil {
		return nil, err
	}
	return &platformv1.MigrateResponse{}, nil
}

func (s *server) Execute(ctx context.Context, req *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
	return sdk.RunGraphQL(ctx, s.exec, req)
}

func (s *server) Assets(_ *platformv1.AssetsRequest, stream platformv1.ModuleService_AssetsServer) error {
	sub, err := fs.Sub(modweb.Dist, "dist")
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
		return stream.Send(&platformv1.AssetsResponse{Path: p, Chunk: raw, Eof: true})
	})
}

func (s *server) Health(_ context.Context, _ *platformv1.HealthRequest) (*platformv1.HealthResponse, error) {
	return &platformv1.HealthResponse{Ok: true, Status: "ready"}, nil
}

func main() {
	az, err := sdk.NewAuthorizer(%[1]s.ModuleFS)
	if err != nil {
		slog.Error("failed initializing authorizer", "module", "%[1]s", "error", err)
		os.Exit(1)
	}
	sdk.Serve(newServer(az))
}
`, id),

		filepath.Join(root, "web", "web.go"): fmt.Sprintf(`package %sweb

import "embed"

//go:embed dist
var Dist embed.FS
`, id),

		filepath.Join(root, "web", "dist", ".gitkeep"): "",

		filepath.Join(root, "web", "package.json"): fmt.Sprintf(`{
  "name": "@module/%s-web",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "vite build",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@platform/ui": "workspace:*",
    "@platform/web-sdk": "workspace:*",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "react-router": "^7.2.0"
  },
  "devDependencies": {
    "@module-federation/vite": "^1.3.0",
    "@tailwindcss/vite": "^4",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "@vitejs/plugin-react": "^4.3.4",
    "tailwindcss": "^4",
    "typescript": "^5.7.2",
    "vite": "^6.2.0"
  }
}
`, id),

		filepath.Join(root, "web", "tsconfig.json"): `{
  "include": ["src/**/*.ts", "src/**/*.tsx"],
  "compilerOptions": {
    "target": "ES2022",
    "jsx": "react-jsx",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "paths": {
      "@/*": ["../../../sdk/ui/src/*"]
    }
  }
}
`,

		filepath.Join(root, "web", "vite.config.ts"): fmt.Sprintf(`import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { federation } from "@module-federation/vite";
import { shared } from "../../../web/federation.shared";

const rootDir = path.resolve(import.meta.dirname, "../../..");

export default defineConfig({
  base: "/modules/%s/",
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "sdk/ui/src"),
    },
  },
  plugins: [
    tailwindcss(),
    react(),
    federation({
      name: "%s",
      filename: "remoteEntry.js",
      exposes: {
        "./module": "./src/index.ts",
      },
      shared,
    }),
  ],
  build: {
    target: "esnext",
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, "src/index.ts"),
    },
  },
});
`, id, id),

		filepath.Join(root, "web", "src", "index.ts"): fmt.Sprintf(`import { defineModule } from "@platform/web-sdk";

export default defineModule({
  id: "%s",
  name: "%s",
  nav: [],
  routes: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import("./pages/HomePage")).HomePage,
      }),
    },
  ],
});
`, id, displayName),

		filepath.Join(root, "web", "src", "pages", "HomePage.tsx"): fmt.Sprintf(`import { WorkspacePageLayout } from "@platform/ui";

export function HomePage() {
  return (
    <WorkspacePageLayout
      title="%s"
      subtitle="Starter workspace for the %s module."
      contentClassName="p-4 sm:p-6"
    >
      <div className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        Replace this starter view with EntityPage, FormEngine, or DashboardPage widgets.
      </div>
    </WorkspacePageLayout>
  );
}
`, displayName, id),
	}

	for path, content := range files {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			return "", fmt.Errorf("mkdir %s: %w", path, err)
		}
		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			return "", fmt.Errorf("write %s: %w", path, err)
		}
	}

	if err := ensureGoWorkModule(filepath.ToSlash("./" + root)); err != nil {
		return "", err
	}
	return root, nil
}

func ensureGoWorkModule(modPath string) error {
	raw, err := os.ReadFile("go.work")
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	text := string(raw)
	if strings.Contains(text, modPath) {
		return nil
	}
	idx := strings.LastIndex(text, ")")
	if idx < 0 {
		return nil
	}
	updated := text[:idx] + "\t" + modPath + "\n" + text[idx:]
	return os.WriteFile("go.work", []byte(updated), 0o644)
}
