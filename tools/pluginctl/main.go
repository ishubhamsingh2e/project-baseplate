package main

import (
	"archive/tar"
	"compress/gzip"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"

	"github.com/project-baseplate/baseplate/sdk/go"
	"github.com/spf13/cobra"
	"github.com/vektah/gqlparser/v2"
	"github.com/vektah/gqlparser/v2/ast"
	"gopkg.in/yaml.v3"
)

var validIDRe = regexp.MustCompile(`^[a-z][a-z0-9_]{0,31}$`)

func main() {
	root := &cobra.Command{
		Use:   "pluginctl",
		Short: "Project Baseplate module & connector CLI",
	}

	newCmd := &cobra.Command{Use: "new", Short: "Scaffold a new module or connector"}
	newModCmd := &cobra.Command{
		Use:   "module <id>",
		Short: "Scaffold a new isolated go-plugin + federated UI module",
		Args:  cobra.ExactArgs(1),
		RunE: func(_ *cobra.Command, args []string) error {
			return scaffoldModule(args[0])
		},
	}
	newConnCmd := &cobra.Command{
		Use:   "connector <id>",
		Short: "Scaffold a new external service connector plugin (storage / email / messaging)",
		Args:  cobra.ExactArgs(1),
		RunE: func(_ *cobra.Command, args []string) error {
			return scaffoldConnector(args[0])
		},
	}
	newCmd.AddCommand(newModCmd, newConnCmd)

	validateCmd := &cobra.Command{
		Use:   "validate [dir]",
		Short: "Validate module.yaml, GraphQL @requires SDL, and Cedar policies",
		Args:  cobra.MaximumNArgs(1),
		RunE: func(_ *cobra.Command, args []string) error {
			dir := "."
			if len(args) == 1 {
				dir = args[0]
			}
			return validateModule(dir)
		},
	}

	buildCmd := &cobra.Command{
		Use:   "build [dir]",
		Short: "Build module federated UI and CGO_ENABLED=0 binary",
		Args:  cobra.MaximumNArgs(1),
		RunE: func(_ *cobra.Command, args []string) error {
			dir := "."
			if len(args) == 1 {
				dir = args[0]
			}
			return buildModule(dir)
		},
	}

	var outDir string
	packCmd := &cobra.Command{
		Use:   "pack [dir]",
		Short: "Package module binary and manifest into a .plugin tar.gz with SHA256SUMS",
		Args:  cobra.MaximumNArgs(1),
		RunE: func(_ *cobra.Command, args []string) error {
			dir := "."
			if len(args) == 1 {
				dir = args[0]
			}
			return packModule(dir, outDir)
		},
	}
	packCmd.Flags().StringVar(&outDir, "out", "dist/plugins", "Output directory for .plugin archive")

	var keyPath string
	signCmd := &cobra.Command{
		Use:   "sign <SHA256SUMS>",
		Short: "Sign SHA256SUMS with an Ed25519 private key",
		Args:  cobra.ExactArgs(1),
		RunE: func(_ *cobra.Command, args []string) error {
			return signFile(args[0], keyPath)
		},
	}
	signCmd.Flags().StringVar(&keyPath, "key", "publisher.key", "Hex-encoded Ed25519 private key file")

	keygenCmd := &cobra.Command{
		Use:   "keygen",
		Short: "Generate an Ed25519 publisher keypair (publisher.key + publisher.pub)",
		RunE: func(_ *cobra.Command, _ []string) error {
			pub, priv, err := ed25519.GenerateKey(rand.Reader)
			if err != nil {
				return err
			}
			if err := os.WriteFile("publisher.key", []byte(hex.EncodeToString(priv)), 0o600); err != nil {
				return err
			}
			if err := os.WriteFile("publisher.pub", []byte(hex.EncodeToString(pub)), 0o644); err != nil {
				return err
			}
			fmt.Println("Generated publisher.key and publisher.pub")
			return nil
		},
	}

	root.AddCommand(newCmd, validateCmd, buildCmd, packCmd, signCmd, keygenCmd, buildOpsCmd())
	if err := root.Execute(); err != nil {
		os.Exit(1)
	}
}

func validateModule(dir string) error {
	fsys := os.DirFS(dir)
	sdlBytes, err := os.ReadFile(filepath.Join(dir, "graph", "schema.graphqls"))
	if err != nil {
		return fmt.Errorf("read graph/schema.graphqls: %w", err)
	}
	manifest, err := sdk.BuildManifest(fsys, "module.yaml", string(sdlBytes))
	if err != nil {
		return err
	}

	schema, gqlErr := gqlparser.LoadSchema(&ast.Source{Name: manifest.Id + ".graphqls", Input: string(sdlBytes)})
	if gqlErr != nil {
		return fmt.Errorf("invalid GraphQL SDL: %w", gqlErr)
	}
	declared := make(map[string]bool, len(manifest.Permissions))
	for _, p := range manifest.Permissions {
		declared[p.Key] = true
	}
	for _, root := range []*ast.Definition{schema.Query, schema.Mutation} {
		if root == nil {
			continue
		}
		for _, f := range root.Fields {
			if strings.HasPrefix(f.Name, "__") {
				continue
			}
			d := f.Directives.ForName("requires")
			if d == nil || d.Arguments.ForName("perm") == nil {
				return fmt.Errorf("%s.%s lacks @requires(perm: \"...\")", root.Name, f.Name)
			}
			perm := d.Arguments.ForName("perm").Value.Raw
			if !declared[perm] {
				return fmt.Errorf("%s.%s references undeclared permission %q", root.Name, f.Name, perm)
			}
		}
	}

	if _, err := sdk.NewAuthorizer(fsys); err != nil {
		return fmt.Errorf("validate Cedar policies: %w", err)
	}

	fmt.Printf("Validated module %q (v%s, %d permissions)\n", manifest.Id, manifest.Version, len(manifest.Permissions))
	return nil
}

func buildModule(dir string) error {
	if err := validateModule(dir); err != nil {
		return err
	}
	raw, err := os.ReadFile(filepath.Join(dir, "module.yaml"))
	if err != nil {
		return err
	}
	var m sdk.ModuleYAML
	if err := yaml.Unmarshal(raw, &m); err != nil {
		return err
	}

	webDir := filepath.Join(dir, "web")
	if _, err := os.Stat(filepath.Join(webDir, "package.json")); err == nil {
		cmd := exec.Command("pnpm", "run", "build")
		cmd.Dir = webDir
		cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
		if err := cmd.Run(); err != nil {
			return fmt.Errorf("build UI: %w", err)
		}
	}

	outBin := filepath.Join("dist", "modules", m.ID)
	if err := os.MkdirAll(filepath.Dir(outBin), 0o755); err != nil {
		return err
	}
	goCmd := exec.Command("go", "build", "-trimpath", "-ldflags", "-s -w", "-o", outBin, "./"+filepath.ToSlash(filepath.Join(dir, "cmd", m.ID)))
	goCmd.Env = append(os.Environ(), "CGO_ENABLED=0")
	goCmd.Stdout, goCmd.Stderr = os.Stdout, os.Stderr
	if err := goCmd.Run(); err != nil {
		return fmt.Errorf("build go binary: %w", err)
	}
	fmt.Printf("Built module %s -> %s\n", m.ID, outBin)
	return nil
}

func packModule(dir, outDir string) error {
	if err := buildModule(dir); err != nil {
		return err
	}
	raw, err := os.ReadFile(filepath.Join(dir, "module.yaml"))
	if err != nil {
		return err
	}
	var m sdk.ModuleYAML
	if err := yaml.Unmarshal(raw, &m); err != nil {
		return err
	}

	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return err
	}
	binSrc := filepath.Join("dist", "modules", m.ID)
	binBytes, err := os.ReadFile(binSrc)
	if err != nil {
		return err
	}
	sum := sha256.Sum256(binBytes)
	binRel := fmt.Sprintf("bin/%s-%s/%s", runtime.GOOS, runtime.GOARCH, m.ID)
	sumsContent := fmt.Sprintf("%s  %s\n", hex.EncodeToString(sum[:]), binRel)

	archivePath := filepath.Join(outDir, fmt.Sprintf("%s-%s.plugin", m.ID, m.Version))
	f, err := os.Create(archivePath)
	if err != nil {
		return err
	}
	defer f.Close()
	gz := gzip.NewWriter(f)
	defer gz.Close()
	tw := tar.NewWriter(gz)
	defer tw.Close()

	addFile := func(name string, data []byte, mode int64) error {
		if err := tw.WriteHeader(&tar.Header{Name: name, Size: int64(len(data)), Mode: mode}); err != nil {
			return err
		}
		_, err := tw.Write(data)
		return err
	}
	if err := addFile("manifest.yaml", raw, 0o644); err != nil {
		return err
	}
	if err := addFile(binRel, binBytes, 0o755); err != nil {
		return err
	}
	if err := addFile("SHA256SUMS", []byte(sumsContent), 0o644); err != nil {
		return err
	}
	fmt.Printf("Packed %s\n", archivePath)
	return nil
}

func signFile(path, keyPath string) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	keyHex, err := os.ReadFile(keyPath)
	if err != nil {
		return err
	}
	privBytes, err := hex.DecodeString(strings.TrimSpace(string(keyHex)))
	if err != nil {
		return err
	}
	sig := ed25519.Sign(ed25519.PrivateKey(privBytes), data)
	sigPath := path + ".sig"
	if err := os.WriteFile(sigPath, []byte(hex.EncodeToString(sig)), 0o644); err != nil {
		return err
	}
	fmt.Printf("Signed %s -> %s\n", path, sigPath)
	return nil
}

func scaffoldModule(id string) error {
	if !validIDRe.MatchString(id) {
		return fmt.Errorf("invalid module id %q: must match ^[a-z][a-z0-9_]{0,31}$", id)
	}
	modDir := filepath.Join("modules", id)
	if _, err := os.Stat(modDir); err == nil {
		return fmt.Errorf("module directory %s already exists", modDir)
	}
	title := strings.ToUpper(id[:1]) + id[1:]

	dirs := []string{
		filepath.Join(modDir, "cmd", id),
		filepath.Join(modDir, "graph"),
		filepath.Join(modDir, "internal", "action"),
		filepath.Join(modDir, "internal", "service"),
		filepath.Join(modDir, "internal", "repository"),
		filepath.Join(modDir, "migrations"),
		filepath.Join(modDir, "policies"),
		filepath.Join(modDir, "web", "src", "pages"),
		filepath.Join(modDir, "web", "dist"),
	}
	for _, d := range dirs {
		if err := os.MkdirAll(d, 0o755); err != nil {
			return err
		}
	}

	write := func(rel, content string) error {
		return os.WriteFile(filepath.Join(modDir, rel), []byte(content), 0o644)
	}

	_ = write("go.mod", fmt.Sprintf("module github.com/project-baseplate/baseplate/modules/%s\n\ngo 1.26.0\n\nrequire github.com/project-baseplate/baseplate/sdk/go v0.0.0\n\nreplace github.com/project-baseplate/baseplate/sdk/go => ../../sdk/go\n", id))
	_ = write("embed.go", fmt.Sprintf("package %s\n\nimport \"embed\"\n\n//go:embed module.yaml graph/schema.graphqls policies/*.cedar\nvar ModuleFS embed.FS\n", id))
	_ = write("module.yaml", fmt.Sprintf("id: %s\nname: %s\nversion: 0.1.0\nsdk: 1\npermissions:\n  - key: %s.item.read\n    description: View %s items\n  - key: %s.item.write\n    description: Create and edit %s items\nsubscribes: []\nrequires: []\nschedules: []\n", id, title, id, id, id, id))
	_ = write("sqlc.yaml", "version: \"2\"\nsql:\n  - engine: \"postgresql\"\n    queries: \"internal/repository/queries.sql\"\n    schema: \"migrations/001_init.sql\"\n    gen:\n      go:\n        package: \"repository\"\n        out: \"internal/repository\"\n        sql_package: \"pgx/v5\"\n        emit_json_tags: true\n")
	_ = write("gqlgen.yml", "schema:\n  - graph/schema.graphqls\nexec:\n  filename: graph/generated/generated.go\n  package: generated\nmodel:\n  filename: graph/model/models_gen.go\n  package: model\nresolver:\n  layout: follow-schema\n  dir: graph\n  package: graph\n  filename_template: \"{name}.resolvers.go\"\n")
	_ = write("migrations/embed.go", "package migrations\n\nimport \"embed\"\n\n//go:embed *.sql\nvar FS embed.FS\n")
	_ = write("migrations/001_init.sql", fmt.Sprintf("-- +goose Up\nCREATE TABLE IF NOT EXISTS %s_items (\n    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id UUID NOT NULL,\n    scope_id UUID,\n    name TEXT NOT NULL,\n    created_at TIMESTAMPTZ NOT NULL DEFAULT now()\n);\nALTER TABLE %s_items ENABLE ROW LEVEL SECURITY;\n-- +goose Down\nDROP TABLE IF EXISTS %s_items;\n", id, id, id))
	_ = write("internal/repository/queries.sql", fmt.Sprintf("-- name: ListItems :many\nSELECT id, tenant_id, scope_id, name FROM %s_items WHERE tenant_id = $1 LIMIT $2;\n", id))
	_ = write("policies/"+id+".cedar", fmt.Sprintf("// Module %s Cedar forbid rules\nforbid (principal, action, resource)\nwhen {\n  context.permission == \"%s.item.write\" &&\n  resource.locked == true\n};\n", id, id))
	_ = write("graph/schema.graphqls", fmt.Sprintf("directive @requires(perm: String!) on FIELD_DEFINITION\n\ntype %sItem {\n  id: ID!\n  name: String!\n}\n\ntype Query {\n  %sPing: String! @requires(perm: \"%s.item.read\")\n  %sItems(limit: Int! = 20): [%sItem!]! @requires(perm: \"%s.item.read\")\n}\n", title, id, id, id, title, id))
	_ = write("web/dist/.gitkeep", "")
	_ = write("web/tsconfig.json", "{\n  \"include\": [\"src/**/*.ts\", \"src/**/*.tsx\"],\n  \"compilerOptions\": {\n    \"target\": \"ES2022\",\n    \"jsx\": \"react-jsx\",\n    \"module\": \"ESNext\",\n    \"moduleResolution\": \"bundler\",\n    \"strict\": true,\n    \"noEmit\": true,\n    \"skipLibCheck\": true\n  }\n}\n")
	_ = write("web/web.go", "package web\n\nimport \"embed\"\n\n//go:embed all:dist\nvar Dist embed.FS\n")
	_ = write("web/package.json", fmt.Sprintf("{\n  \"name\": \"@module/%s-web\",\n  \"version\": \"0.1.0\",\n  \"private\": true,\n  \"type\": \"module\",\n  \"scripts\": {\n    \"build\": \"vite build\",\n    \"typecheck\": \"tsc --noEmit\"\n  },\n  \"dependencies\": {\n    \"@platform/ui\": \"workspace:*\",\n    \"@platform/web-sdk\": \"workspace:*\",\n    \"@tanstack/react-query\": \"^5.66.0\",\n    \"react\": \"^19.3.1\",\n    \"react-dom\": \"^19.3.1\",\n    \"react-router\": \"^7.2.0\"\n  },\n  \"devDependencies\": {\n    \"@module-federation/vite\": \"^1.3.0\",\n    \"@tailwindcss/vite\": \"^4\",\n    \"@types/react\": \"^19\",\n    \"@types/react-dom\": \"^19\",\n    \"@vitejs/plugin-react\": \"^4.3.4\",\n    \"tailwindcss\": \"^4\",\n    \"typescript\": \"^5.7.2\",\n    \"vite\": \"^6.2.0\"\n  }\n}\n", id))
	_ = write("web/vite.config.ts", fmt.Sprintf("import path from \"node:path\";\nimport { defineConfig } from \"vite\";\nimport react from \"@vitejs/plugin-react\";\nimport tailwindcss from \"@tailwindcss/vite\";\nimport { federation } from \"@module-federation/vite\";\nimport { shared } from \"../../../web/federation.shared\";\n\nconst rootDir = path.resolve(import.meta.dirname, \"../../..\");\n\nexport default defineConfig({\n  base: \"/modules/%s/\",\n  resolve: { alias: { \"@\": path.resolve(rootDir, \"sdk/ui/src\") } },\n  plugins: [\n    tailwindcss(),\n    react(),\n    federation({ name: \"%s\", filename: \"remoteEntry.js\", exposes: { \"./module\": \"./src/index.ts\" }, shared }),\n  ],\n  build: { target: \"esnext\", outDir: \"dist\", emptyOutDir: true, rollupOptions: { input: path.resolve(import.meta.dirname, \"src/index.ts\") } },\n});\n", id, id))
	_ = write("web/src/index.ts", fmt.Sprintf("import { defineModule } from \"@platform/web-sdk\";\n\nexport default defineModule({\n  id: \"%s\",\n  name: \"%s\",\n  nav: [{ label: \"Overview\", to: \"\", permission: \"%s.item.read\" }],\n  routes: [{ index: true, lazy: async () => ({ Component: (await import(\"./pages/HomePage\")).HomePage }) }],\n});\n", id, title, id))
	_ = write("web/src/pages/HomePage.tsx", fmt.Sprintf("import { useQuery } from \"@tanstack/react-query\";\nimport { createGraphQLClient } from \"@platform/web-sdk\";\n\nconst gql = createGraphQLClient(\"%s\");\n\nexport function HomePage() {\n  const { data } = useQuery({\n    queryKey: [\"%s\", \"ping\"],\n    queryFn: () => gql.request<{ %sPing: string }>(`query { %sPing }`),\n  });\n  return <div className=\"p-6 text-sm\">%s module ready ({data?.%sPing ?? \"...\"})</div>;\n}\n", id, id, id, id, title, id))

	_ = write(filepath.Join("cmd", id, "main.go"), fmt.Sprintf(`package main

import (
	"context"
	"encoding/json"
	"io/fs"
	"log/slog"
	"os"
	"strings"

	mod "%s"
	modweb "%s/web"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

type server struct{ platformv1.UnimplementedModuleServiceServer }

func (s *server) Manifest(_ context.Context, _ *platformv1.ManifestRequest) (*platformv1.ManifestResponse, error) {
	sdl, err := mod.ModuleFS.ReadFile("graph/schema.graphqls")
	if err != nil {
		return nil, err
	}
	return sdk.BuildManifest(mod.ModuleFS, "module.yaml", string(sdl))
}

func (s *server) Init(_ context.Context, _ *platformv1.InitRequest) (*platformv1.InitResponse, error) {
	return &platformv1.InitResponse{}, nil
}

func (s *server) Migrate(_ context.Context, _ *platformv1.MigrateRequest) (*platformv1.MigrateResponse, error) {
	return &platformv1.MigrateResponse{}, nil
}

func (s *server) Execute(_ context.Context, _ *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
	b, _ := json.Marshal(map[string]any{"data": map[string]any{"%sPing": "pong"}})
	return &platformv1.ExecuteResponse{ResponseJson: b}, nil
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
	if _, err := sdk.NewAuthorizer(mod.ModuleFS); err != nil {
		slog.Error("authorizer init failed", "error", err)
		os.Exit(1)
	}
	sdk.Serve(&server{})
}
`, "github.com/project-baseplate/baseplate/modules/"+id, "github.com/project-baseplate/baseplate/modules/"+id, id))

	fmt.Printf("Scaffolded module %q at %s. Add ./modules/%s to go.work and run pnpm install.\n", id, modDir, id)
	return nil
}

func scaffoldConnector(id string) error {
	connDir := filepath.Join("connectors", id)
	if _, err := os.Stat(connDir); err == nil {
		return fmt.Errorf("connector directory %s already exists", connDir)
	}
	write := func(rel, content string) error {
		p := filepath.Join(connDir, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			return err
		}
		return os.WriteFile(p, []byte(content), 0o644)
	}

	_ = write("go.mod", fmt.Sprintf("module github.com/project-baseplate/baseplate/connectors/%s\n\ngo 1.24.0\n\nrequire github.com/project-baseplate/baseplate/sdk/go v0.0.0\n", id))
	_ = write("module.yaml", fmt.Sprintf("id: %s\nname: %s\nversion: 0.1.0\nsdk_version: 1\n", id, strings.ToUpper(id[:1])+id[1:]))
	_ = write("cmd/"+id+"/main.go", fmt.Sprintf(`package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"time"

	sdk "github.com/project-baseplate/baseplate/sdk/go"
)

var settingsSchema = json.RawMessage(`+"`"+`{
	"type": "object",
	"required": ["endpoint", "apiKey"],
	"properties": {
		"endpoint": { "type": "string", "title": "Endpoint URL" },
		"apiKey": { "type": "string", "title": "API Key", "format": "password" }
	}
}`+"`"+`)

type impl struct{}

func (i *impl) Test(_ context.Context, raw json.RawMessage) error {
	var cfg map[string]any
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return err
	}
	if cfg["endpoint"] == "" || cfg["apiKey"] == "" {
		return errors.New("endpoint and apiKey are required")
	}
	return nil
}

func (i *impl) Send(_ context.Context, _ json.RawMessage, m sdk.Email) (string, error) {
	return "%s-email-" + m.To, nil
}

func (i *impl) Put(_ context.Context, _ json.RawMessage, _ string, _ string, r io.Reader) (int64, error) {
	return io.Copy(io.Discard, r)
}

func (i *impl) Open(_ context.Context, _ json.RawMessage, _ string) (io.ReadCloser, error) {
	return nil, errors.New("not implemented")
}

func (i *impl) Delete(_ context.Context, _ json.RawMessage, _ string) (bool, error) {
	return false, nil
}

func (i *impl) SignedURL(_ context.Context, _ json.RawMessage, key string, _ time.Duration) (string, error) {
	return "https://example.invalid/" + key, nil
}

func main() {
	c := &impl{}
	sdk.ServeConnector(sdk.Connector{
		ID:             "%s",
		Version:        "0.1.0",
		SettingsSchema: settingsSchema,
		Email:          c,
		Storage:        c,
	})
}
`, id, id))

	fmt.Printf("Scaffolded connector %q at %s. Add ./connectors/%s to go.work.\n", id, connDir, id)
	return nil
}

var _ io.Writer = os.Stdout
