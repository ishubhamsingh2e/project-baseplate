package gateway

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strings"
	"sync"

	"github.com/go-chi/chi/v5"
	"github.com/project-baseplate/baseplate/host/internal/auth"
	"github.com/project-baseplate/baseplate/host/internal/authz"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"github.com/vektah/gqlparser/v2"
	"github.com/vektah/gqlparser/v2/ast"
)

const (
	MaxRequestBodyBytes = 1 << 20 // 1 MiB
	MaxQueryDepth       = 10
)

// ModuleExecutor executes a GraphQL request for a module (either gRPC subprocess or in-process).
type ModuleExecutor func(ctx context.Context, req *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error)

// Gateway validates module GraphQL SDLs, checks @requires permissions via AST walk + Cedar,
// and routes POST /graphql/{module} to the target module.
type Gateway struct {
	mu        sync.RWMutex
	schemas   map[string]*ast.Schema
	sdls      map[string]string
	executors map[string]ModuleExecutor
	authz     *authz.Service
}

// New creates a GraphQL Gateway.
func New(az *authz.Service) *Gateway {
	return &Gateway{
		schemas:   make(map[string]*ast.Schema),
		sdls:      make(map[string]string),
		executors: make(map[string]ModuleExecutor),
		authz:     az,
	}
}

// RegisterModule validates sdl against declaredPerms (requiring @requires on every root field)
// and registers exec for moduleID.
func (g *Gateway) RegisterModule(moduleID, sdl string, declaredPerms []string, exec ModuleExecutor) error {
	if strings.TrimSpace(sdl) == "" {
		return fmt.Errorf("module %s: empty GraphQL SDL", moduleID)
	}
	schema, gqlErr := gqlparser.LoadSchema(&ast.Source{
		Name:  moduleID + ".graphqls",
		Input: sdl,
	})
	if gqlErr != nil {
		return fmt.Errorf("module %s invalid SDL: %w", moduleID, gqlErr)
	}

	declared := make(map[string]bool, len(declaredPerms))
	for _, p := range declaredPerms {
		declared[p] = true
	}

	for _, root := range []*ast.Definition{schema.Query, schema.Mutation, schema.Subscription} {
		if root == nil {
			continue
		}
		for _, f := range root.Fields {
			if strings.HasPrefix(f.Name, "__") {
				continue
			}
			perm := requiresPerm(f.Directives)
			if perm == "" {
				return fmt.Errorf("module %s root field %s.%s lacks @requires(perm: \"...\")", moduleID, root.Name, f.Name)
			}
			if !declared[perm] {
				return fmt.Errorf("module %s root field %s.%s references undeclared permission %q", moduleID, root.Name, f.Name, perm)
			}
		}
	}

	// Also validate any non-root field @requires reference declared permissions
	for _, def := range schema.Types {
		if def.BuiltIn || def == schema.Query || def == schema.Mutation || def == schema.Subscription {
			continue
		}
		for _, f := range def.Fields {
			if perm := requiresPerm(f.Directives); perm != "" && !declared[perm] {
				return fmt.Errorf("module %s field %s.%s references undeclared permission %q", moduleID, def.Name, f.Name, perm)
			}
		}
	}

	g.mu.Lock()
	g.schemas[moduleID] = schema
	g.sdls[moduleID] = sdl
	g.executors[moduleID] = exec
	g.mu.Unlock()
	return nil
}

// CollectRequiredPermissions parses query against moduleID's SDL, checks query depth,
// and returns all sorted @requires permission keys in the selected operation.
func (g *Gateway) CollectRequiredPermissions(moduleID, query, operationName string) ([]string, error) {
	g.mu.RLock()
	schema, ok := g.schemas[moduleID]
	g.mu.RUnlock()
	if !ok {
		return nil, fmt.Errorf("unknown module %q", moduleID)
	}

	doc, gqlErrs := gqlparser.LoadQuery(schema, query)
	if len(gqlErrs) > 0 {
		return nil, gqlErrs
	}

	op := doc.Operations.ForName(operationName)
	if op == nil {
		return nil, fmt.Errorf("operation %q not found", operationName)
	}

	if depth := selectionDepth(op.SelectionSet, 1); depth > MaxQueryDepth {
		return nil, fmt.Errorf("query depth %d exceeds limit %d", depth, MaxQueryDepth)
	}

	perms := make(map[string]bool)
	collectRequired(op.SelectionSet, perms)

	out := make([]string, 0, len(perms))
	for p := range perms {
		out = append(out, p)
	}
	sort.Strings(out)
	return out, nil
}

// ServeHTTP handles POST /graphql/{module}.
func (g *Gateway) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	moduleID := chi.URLParam(r, "module")
	if moduleID == "" {
		http.Error(w, "missing module id", http.StatusBadRequest)
		return
	}

	principal, ok := auth.PrincipalFromRequest(r.Context())
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}

	g.mu.RLock()
	exec, ok := g.executors[moduleID]
	g.mu.RUnlock()
	if !ok || exec == nil {
		http.Error(w, "module not found", http.StatusNotFound)
		return
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, MaxRequestBodyBytes+1))
	if err != nil {
		http.Error(w, "failed reading body", http.StatusBadRequest)
		return
	}
	if len(body) > MaxRequestBodyBytes {
		http.Error(w, "request body too large", http.StatusRequestEntityTooLarge)
		return
	}

	var gqlReq struct {
		Query         string          `json:"query"`
		OperationName string          `json:"operationName"`
		Variables     json.RawMessage `json:"variables"`
	}
	if err := json.Unmarshal(body, &gqlReq); err != nil || strings.TrimSpace(gqlReq.Query) == "" {
		http.Error(w, "invalid GraphQL payload", http.StatusBadRequest)
		return
	}

	reqPerms, err := g.CollectRequiredPermissions(moduleID, gqlReq.Query, gqlReq.OperationName)
	if err != nil {
		writeGraphQLError(w, http.StatusBadRequest, err.Error())
		return
	}

	if !g.authz.AllowOperation(r.Context(), principal, reqPerms) {
		writeGraphQLError(w, http.StatusForbidden, "forbidden: missing required permission")
		return
	}

	resp, err := exec(r.Context(), &platformv1.ExecuteRequest{
		Query:         gqlReq.Query,
		OperationName: gqlReq.OperationName,
		VariablesJson: gqlReq.Variables,
		Principal:     principal.ToProto(),
	})
	if err != nil {
		writeGraphQLError(w, http.StatusBadGateway, err.Error())
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(resp.ResponseJson)
}

func requiresPerm(dirs ast.DirectiveList) string {
	d := dirs.ForName("requires")
	if d == nil {
		return ""
	}
	arg := d.Arguments.ForName("perm")
	if arg == nil {
		arg = d.Arguments.ForName("permission")
	}
	if arg == nil || arg.Value == nil {
		return ""
	}
	return arg.Value.Raw
}

func collectRequired(set ast.SelectionSet, out map[string]bool) {
	for _, sel := range set {
		switch s := sel.(type) {
		case *ast.Field:
			if s.Definition != nil {
				if perm := requiresPerm(s.Definition.Directives); perm != "" {
					out[perm] = true
				}
			}
			collectRequired(s.SelectionSet, out)
		case *ast.InlineFragment:
			collectRequired(s.SelectionSet, out)
		case *ast.FragmentSpread:
			if s.Definition != nil {
				collectRequired(s.Definition.SelectionSet, out)
			}
		}
	}
}

func selectionDepth(set ast.SelectionSet, cur int) int {
	if len(set) == 0 {
		return cur - 1
	}
	maxD := cur
	for _, sel := range set {
		var child ast.SelectionSet
		switch s := sel.(type) {
		case *ast.Field:
			child = s.SelectionSet
		case *ast.InlineFragment:
			child = s.SelectionSet
		case *ast.FragmentSpread:
			if s.Definition != nil {
				child = s.Definition.SelectionSet
			}
		}
		if len(child) > 0 {
			if d := selectionDepth(child, cur+1); d > maxD {
				maxD = d
			}
		}
	}
	return maxD
}

func writeGraphQLError(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"errors": []map[string]any{{"message": msg}},
	})
}
