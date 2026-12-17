package system

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/handler/transport"
	"github.com/google/uuid"
	"github.com/project-baseplate/baseplate/host/internal/auth"
	"github.com/project-baseplate/baseplate/host/internal/connectors"
	"github.com/project-baseplate/baseplate/host/internal/gateway"
	"github.com/project-baseplate/baseplate/host/internal/platform/logging"
	"github.com/project-baseplate/baseplate/host/internal/platform/notify"
	"github.com/project-baseplate/baseplate/host/internal/platform/scheduler"
	"github.com/project-baseplate/baseplate/host/internal/platform/updates"
	"github.com/project-baseplate/baseplate/host/internal/supervisor"
	systemgraph "github.com/project-baseplate/baseplate/host/internal/system/graph"
	"github.com/project-baseplate/baseplate/host/internal/system/graph/generated"
	"github.com/project-baseplate/baseplate/host/internal/system/graph/model"
	sdk "github.com/project-baseplate/baseplate/sdk/go"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

//go:embed graph/schema.graphqls
var systemSchemaSDL string

type gatewayContextKey struct{}

// SchemaSDL returns the GraphQL SDL for the system endpoint.
func SchemaSDL() string {
	return systemSchemaSDL
}

// GraphQLHandler returns an HTTP handler serving POST /graphql/system.
// Caller must wrap with auth.RequireAuth.
func (s *Service) GraphQLHandler(gw *gateway.Gateway) http.Handler {
	srv := handler.New(generated.NewExecutableSchema(generated.Config{
		Resolvers: &systemgraph.Resolver{Backend: s},
	}))
	srv.AddTransport(transport.POST{})
	srv.AddTransport(transport.Websocket{
		KeepAlivePingInterval: 15 * time.Second,
	})

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := context.WithValue(r.Context(), gatewayContextKey{}, gw)
		srv.ServeHTTP(w, r.WithContext(ctx))
	})
}

func requireAnyPerm(ctx context.Context, allowed ...string) (sdk.Principal, error) {
	p, ok := auth.PrincipalFromRequest(ctx)
	if !ok {
		return sdk.Principal{}, &gqlerror.Error{
			Message:    "authentication required",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	if slices.Contains(p.Permissions, "*") {
		return p, nil
	}
	for _, perm := range allowed {
		if slices.Contains(p.Permissions, perm) {
			return p, nil
		}
	}
	return sdk.Principal{}, &gqlerror.Error{
		Message:    "forbidden",
		Extensions: map[string]any{"code": "FORBIDDEN"},
	}
}

func (s *Service) ReadyModules(ctx context.Context) ([]*model.ReadyModule, error) {
	if _, ok := auth.PrincipalFromRequest(ctx); !ok {
		return nil, &gqlerror.Error{
			Message:    "authentication required",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	out := []*model.ReadyModule{}
	if s.modules != nil {
		for _, st := range s.modules.Statuses() {
			if st.State != supervisor.StateReady {
				continue
			}
			enabled := true
			s.mu.RLock()
			if v, ok := s.memModules[st.ID]; ok {
				enabled = v
			}
			s.mu.RUnlock()
			if s.pool != nil {
				var dbEnabled bool
				if err := s.pool.QueryRow(ctx, `SELECT enabled FROM platform.installed_modules WHERE id = $1`, st.ID).Scan(&dbEnabled); err == nil {
					enabled = dbEnabled
				}
			}
			if !enabled {
				continue
			}
			out = append(out, &model.ReadyModule{
				ID:      st.ID,
				Version: st.Version,
			})
		}
	}
	return out, nil
}

func toGraphQLModuleDoc(d gateway.ModuleSchemaDoc) *model.GraphQLModuleDoc {
	convertFields := func(src []gateway.FieldDoc) []*model.GraphQLFieldDoc {
		out := make([]*model.GraphQLFieldDoc, 0, len(src))
		for _, f := range src {
			args := make([]*model.GraphQLArgDoc, 0, len(f.Args))
			for _, a := range f.Args {
				var desc, defVal *string
				if a.Description != "" {
					v := a.Description
					desc = &v
				}
				if a.DefaultValue != "" {
					v := a.DefaultValue
					defVal = &v
				}
				args = append(args, &model.GraphQLArgDoc{
					Name:         a.Name,
					Type:         a.Type,
					Description:  desc,
					DefaultValue: defVal,
				})
			}
			var desc, perm *string
			if f.Description != "" {
				v := f.Description
				desc = &v
			}
			if f.Permission != "" {
				v := f.Permission
				perm = &v
			}
			out = append(out, &model.GraphQLFieldDoc{
				Name:        f.Name,
				Type:        f.Type,
				Description: desc,
				Permission:  perm,
				Args:        args,
			})
		}
		return out
	}

	types := make([]*model.GraphQLTypeDoc, 0, len(d.Types))
	for _, t := range d.Types {
		var desc *string
		if t.Description != "" {
			v := t.Description
			desc = &v
		}
		enumVals := t.EnumValues
		if enumVals == nil {
			enumVals = []string{}
		}
		types = append(types, &model.GraphQLTypeDoc{
			Name:        t.Name,
			Kind:        t.Kind,
			Description: desc,
			Fields:      convertFields(t.Fields),
			EnumValues:  enumVals,
		})
	}

	return &model.GraphQLModuleDoc{
		ModuleID:      d.ModuleID,
		Endpoint:      d.Endpoint,
		Queries:       convertFields(d.Queries),
		Mutations:     convertFields(d.Mutations),
		Subscriptions: convertFields(d.Subscriptions),
		Types:         types,
		Sdl:           d.SDL,
	}
}

func (s *Service) GraphQLDocs(ctx context.Context) ([]*model.GraphQLModuleDoc, error) {
	if _, err := requireAnyPerm(ctx, "system.settings.read", "docs.view", "docs.showcase.view"); err != nil {
		return nil, err
	}
	docs := []*model.GraphQLModuleDoc{}
	if authDoc, err := gateway.BuildSchemaDoc("auth", auth.SchemaSDL()); err == nil {
		docs = append(docs, toGraphQLModuleDoc(authDoc))
	}
	if sysDoc, err := gateway.BuildSchemaDoc("system", systemSchemaSDL); err == nil {
		docs = append(docs, toGraphQLModuleDoc(sysDoc))
	}
	if gw, _ := ctx.Value(gatewayContextKey{}).(*gateway.Gateway); gw != nil {
		for _, d := range gw.DescribeModules() {
			docs = append(docs, toGraphQLModuleDoc(d))
		}
	}
	return docs, nil
}

func (s *Service) Settings(ctx context.Context, namespace string) (string, error) {
	p, err := requireAnyPerm(ctx, namespacePerm(namespace, false))
	if err != nil {
		return "", err
	}
	merged := s.defaultSettings(namespace)
	if s.pool == nil {
		s.mu.RLock()
		if stored, ok := s.memSettings[p.TenantID+":"+namespace]; ok {
			for k, v := range stored {
				merged[k] = v
			}
		}
		s.mu.RUnlock()
		maskSettingSecrets(namespace, merged)
		raw, _ := json.Marshal(merged)
		return string(raw), nil
	}

	var raw []byte
	if err := s.pool.QueryRow(ctx, `
		SELECT value_json
		FROM platform.settings
		WHERE tenant_id = $1 AND key = $2`,
		p.TenantID, namespace,
	).Scan(&raw); err == nil && len(raw) > 0 {
		var stored map[string]any
		if json.Unmarshal(raw, &stored) == nil {
			for k, v := range stored {
				if k != "runtime" {
					merged[k] = v
				}
			}
		}
	}
	maskSettingSecrets(namespace, merged)
	out, _ := json.Marshal(merged)
	return string(out), nil
}

func (s *Service) UpdateSettings(ctx context.Context, namespace string, data string) (bool, error) {
	p, err := requireAnyPerm(ctx, namespacePerm(namespace, true))
	if err != nil {
		return false, err
	}
	var body map[string]any
	if err := json.Unmarshal([]byte(data), &body); err != nil {
		return false, gqlerror.Errorf("invalid settings json")
	}
	delete(body, "runtime")
	if namespace == "notifications" && body["smtpPass"] == "********" {
		delete(body, "smtpPass")
	}

	if s.pool == nil {
		s.mu.Lock()
		key := p.TenantID + ":" + namespace
		cur := s.memSettings[key]
		if cur == nil {
			cur = make(map[string]any)
		}
		for k, v := range body {
			cur[k] = v
		}
		s.memSettings[key] = cur
		s.mu.Unlock()
		if namespace == "logging" && s.logger != nil {
			var lcfg logging.Config
			if raw, _ := json.Marshal(cur); json.Unmarshal(raw, &lcfg) == nil {
				s.logger.UpdateConfig(lcfg)
			}
		}
		s.recordAudit(ctx, p.TenantID, p.UserID, "platform.settings", "UPDATE", namespace, body)
		return true, nil
	}

	existing := map[string]any{}
	var rawExisting []byte
	if err := s.pool.QueryRow(ctx, `
		SELECT value_json FROM platform.settings WHERE tenant_id = $1 AND key = $2`,
		p.TenantID, namespace,
	).Scan(&rawExisting); err == nil && len(rawExisting) > 0 {
		_ = json.Unmarshal(rawExisting, &existing)
	}
	for k, v := range body {
		existing[k] = v
	}
	encoded, _ := json.Marshal(existing)
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO platform.settings (tenant_id, key, value_json, updated_by, updated_at)
		VALUES ($1, $2, $3::jsonb, $4, now())
		ON CONFLICT (tenant_id, key) DO UPDATE
		SET value_json = EXCLUDED.value_json,
		    updated_by = EXCLUDED.updated_by,
		    updated_at = now()`,
		p.TenantID, namespace, string(encoded), p.UserID,
	); err != nil {
		return false, err
	}
	if namespace == "logging" && s.logger != nil {
		var lcfg logging.Config
		if json.Unmarshal(encoded, &lcfg) == nil {
			s.logger.UpdateConfig(lcfg)
		}
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.settings", "UPDATE", namespace, body)
	return true, nil
}

func (s *Service) Modules(ctx context.Context) ([]*model.ModuleView, error) {
	if _, err := requireAnyPerm(ctx, "system.config.read", "system.modules.manage"); err != nil {
		return nil, err
	}
	items := []*model.ModuleView{}
	if s.modules != nil {
		for _, st := range s.modules.Statuses() {
			enabled := true
			s.mu.RLock()
			if v, ok := s.memModules[st.ID]; ok {
				enabled = v
			}
			s.mu.RUnlock()
			if s.pool != nil {
				var dbEnabled bool
				if err := s.pool.QueryRow(ctx, `SELECT enabled FROM platform.installed_modules WHERE id = $1`, st.ID).Scan(&dbEnabled); err == nil {
					enabled = dbEnabled
				}
			}
			items = append(items, &model.ModuleView{
				ID:      st.ID,
				Name:    st.ID,
				Version: st.Version,
				State:   string(st.State),
				Enabled: enabled,
				Pid:     st.PID,
				Running: st.Running,
			})
		}
	}
	return items, nil
}

func (s *Service) ToggleModule(ctx context.Context, id string, enabled bool) (bool, error) {
	p, err := requireAnyPerm(ctx, "system.modules.manage")
	if err != nil {
		return false, err
	}
	version := ""
	if s.modules != nil {
		for _, st := range s.modules.Statuses() {
			if st.ID == id {
				version = st.Version
				break
			}
		}
		if err := s.modules.SetModuleEnabled(ctx, id, enabled); err != nil {
			return false, err
		}
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memModules[id] = enabled
		s.mu.Unlock()
		s.recordAudit(ctx, p.TenantID, p.UserID, "platform.installed_modules", "UPDATE", id, map[string]bool{"enabled": enabled})
		return true, nil
	}
	status := "stopped"
	if enabled {
		status = "ready"
	}
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO platform.installed_modules (id, name, version, sha256, enabled, status, updated_at)
		VALUES ($1, $1, $2, '', $3, $4, now())
		ON CONFLICT (id) DO UPDATE SET enabled = EXCLUDED.enabled, status = EXCLUDED.status, updated_at = now()`,
		id, version, enabled, status,
	); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.installed_modules", "UPDATE", id, map[string]bool{"enabled": enabled})
	return true, nil
}

func (s *Service) AuthPolicy(ctx context.Context) (*model.AuthPolicy, error) {
	p, err := requireAnyPerm(ctx, "auth.policies.read")
	if err != nil {
		return nil, err
	}
	pol := defaultAuthPolicy()
	if s.pool == nil {
		s.mu.RLock()
		if v, ok := s.memPolicies[p.TenantID]; ok {
			pol = v
		}
		s.mu.RUnlock()
	} else {
		_ = s.pool.QueryRow(ctx, `
			SELECT min_password_length, min_password_length_mfa, password_expiry_days,
			       require_mfa, session_idle_minutes, session_max_hours, allow_self_signup
			FROM platform.auth_policies
			WHERE tenant_id = $1`, p.TenantID,
		).Scan(
			&pol.MinPasswordLength,
			&pol.MinPasswordLengthMFA,
			&pol.PasswordExpiryDays,
			&pol.RequireMFA,
			&pol.SessionIdleMinutes,
			&pol.SessionMaxHours,
			&pol.AllowSelfSignup,
		)
	}
	return &model.AuthPolicy{
		MinPasswordLength:    pol.MinPasswordLength,
		MinPasswordLengthMfa: pol.MinPasswordLengthMFA,
		PasswordExpiryDays:   pol.PasswordExpiryDays,
		RequireMfa:           pol.RequireMFA,
		SessionIdleMinutes:   pol.SessionIdleMinutes,
		SessionMaxHours:      pol.SessionMaxHours,
		AllowSelfSignup:      pol.AllowSelfSignup,
	}, nil
}

func (s *Service) UpdateAuthPolicy(ctx context.Context, input model.AuthPolicyInput) (bool, error) {
	p, err := requireAnyPerm(ctx, "auth.policies.write")
	if err != nil {
		return false, err
	}
	pol := AuthPolicy{
		MinPasswordLength:    input.MinPasswordLength,
		MinPasswordLengthMFA: input.MinPasswordLengthMfa,
		PasswordExpiryDays:   input.PasswordExpiryDays,
		RequireMFA:           input.RequireMfa,
		SessionIdleMinutes:   input.SessionIdleMinutes,
		SessionMaxHours:      input.SessionMaxHours,
		AllowSelfSignup:      input.AllowSelfSignup,
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memPolicies[p.TenantID] = pol
		s.mu.Unlock()
		s.recordAudit(ctx, p.TenantID, p.UserID, "platform.auth_policies", "UPDATE", p.TenantID, pol)
		return true, nil
	}
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO platform.auth_policies (
			tenant_id, min_password_length, min_password_length_mfa, password_expiry_days,
			require_mfa, session_idle_minutes, session_max_hours, allow_self_signup, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
		ON CONFLICT (tenant_id) DO UPDATE SET
			min_password_length = EXCLUDED.min_password_length,
			min_password_length_mfa = EXCLUDED.min_password_length_mfa,
			password_expiry_days = EXCLUDED.password_expiry_days,
			require_mfa = EXCLUDED.require_mfa,
			session_idle_minutes = EXCLUDED.session_idle_minutes,
			session_max_hours = EXCLUDED.session_max_hours,
			allow_self_signup = EXCLUDED.allow_self_signup,
			updated_at = now()`,
		p.TenantID, pol.MinPasswordLength, pol.MinPasswordLengthMFA, pol.PasswordExpiryDays,
		pol.RequireMFA, pol.SessionIdleMinutes, pol.SessionMaxHours, pol.AllowSelfSignup,
	); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.auth_policies", "UPDATE", p.TenantID, pol)
	return true, nil
}

func (s *Service) AuthProviders(ctx context.Context) ([]*model.AuthProvider, error) {
	p, err := requireAnyPerm(ctx, "auth.providers.read")
	if err != nil {
		return nil, err
	}
	if s.pool == nil {
		s.mu.RLock()
		list := slices.Clone(s.memProviders[p.TenantID])
		s.mu.RUnlock()
		out := make([]*model.AuthProvider, 0, len(list))
		for _, item := range list {
			out = append(out, &model.AuthProvider{
				ID:        item.ID,
				Kind:      item.Kind,
				Name:      item.Name,
				IssuerURL: item.IssuerURL,
				ClientID:  item.ClientID,
				Enabled:   item.Enabled,
			})
		}
		return out, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, kind, name, COALESCE(issuer_url, ''), COALESCE(client_id, ''), enabled
		FROM platform.auth_providers
		WHERE tenant_id = $1 AND deleted_at IS NULL
		ORDER BY created_at DESC`, p.TenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []*model.AuthProvider{}
	for rows.Next() {
		var ap model.AuthProvider
		if err := rows.Scan(&ap.ID, &ap.Kind, &ap.Name, &ap.IssuerURL, &ap.ClientID, &ap.Enabled); err == nil {
			out = append(out, &ap)
		}
	}
	return out, nil
}

func (s *Service) CreateAuthProvider(ctx context.Context, input model.AuthProviderInput) (*model.AuthProvider, error) {
	p, err := requireAnyPerm(ctx, "auth.providers.write")
	if err != nil {
		return nil, err
	}
	id := uuid.NewString()
	secret := ""
	if input.ClientSecret != nil {
		secret = *input.ClientSecret
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memProviders[p.TenantID] = append(s.memProviders[p.TenantID], AuthProvider{
			ID:           id,
			Kind:         input.Kind,
			Name:         input.Name,
			IssuerURL:    input.IssuerURL,
			ClientID:     input.ClientID,
			ClientSecret: secret,
			Enabled:      input.Enabled,
		})
		s.mu.Unlock()
		s.recordAudit(ctx, p.TenantID, p.UserID, "platform.auth_providers", "INSERT", id, input.Name)
		return &model.AuthProvider{
			ID:        id,
			Kind:      input.Kind,
			Name:      input.Name,
			IssuerURL: input.IssuerURL,
			ClientID:  input.ClientID,
			Enabled:   input.Enabled,
		}, nil
	}
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO platform.auth_providers (id, tenant_id, kind, name, issuer_url, client_id, client_secret_enc, enabled)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
		id, p.TenantID, input.Kind, input.Name, input.IssuerURL, input.ClientID, secret, input.Enabled,
	); err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.auth_providers", "INSERT", id, input.Name)
	return &model.AuthProvider{
		ID:        id,
		Kind:      input.Kind,
		Name:      input.Name,
		IssuerURL: input.IssuerURL,
		ClientID:  input.ClientID,
		Enabled:   input.Enabled,
	}, nil
}

func (s *Service) UpdateAuthProvider(ctx context.Context, id string, input model.AuthProviderInput) (bool, error) {
	p, err := requireAnyPerm(ctx, "auth.providers.write")
	if err != nil {
		return false, err
	}
	secret := ""
	if input.ClientSecret != nil {
		secret = *input.ClientSecret
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memProviders[p.TenantID]
		for i := range list {
			if list[i].ID == id {
				kept := list[i].ClientSecret
				if secret != "" && secret != "********" {
					kept = secret
				}
				list[i] = AuthProvider{
					ID:           id,
					Kind:         input.Kind,
					Name:         input.Name,
					IssuerURL:    input.IssuerURL,
					ClientID:     input.ClientID,
					ClientSecret: kept,
					Enabled:      input.Enabled,
				}
				break
			}
		}
		s.memProviders[p.TenantID] = list
		s.mu.Unlock()
		return true, nil
	}
	if secret == "" || secret == "********" {
		if _, err := s.pool.Exec(ctx, `
			UPDATE platform.auth_providers
			SET kind = $3, name = $4, issuer_url = $5, client_id = $6, enabled = $7
			WHERE id = $1 AND tenant_id = $2`,
			id, p.TenantID, input.Kind, input.Name, input.IssuerURL, input.ClientID, input.Enabled,
		); err != nil {
			return false, err
		}
	} else {
		if _, err := s.pool.Exec(ctx, `
			UPDATE platform.auth_providers
			SET kind = $3, name = $4, issuer_url = $5, client_id = $6, client_secret_enc = $7, enabled = $8
			WHERE id = $1 AND tenant_id = $2`,
			id, p.TenantID, input.Kind, input.Name, input.IssuerURL, input.ClientID, secret, input.Enabled,
		); err != nil {
			return false, err
		}
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.auth_providers", "UPDATE", id, input.Name)
	return true, nil
}

func (s *Service) DeleteAuthProvider(ctx context.Context, id string) (bool, error) {
	p, err := requireAnyPerm(ctx, "auth.providers.write")
	if err != nil {
		return false, err
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memProviders[p.TenantID]
		filtered := list[:0]
		for _, item := range list {
			if item.ID != id {
				filtered = append(filtered, item)
			}
		}
		s.memProviders[p.TenantID] = filtered
		s.mu.Unlock()
		return true, nil
	}
	if _, err := s.pool.Exec(ctx, `UPDATE platform.auth_providers SET deleted_at = now(), enabled = FALSE WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`, id, p.TenantID); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.auth_providers", "DELETE", id, nil)
	return true, nil
}

func (s *Service) Permissions(ctx context.Context) ([]*model.PermissionView, error) {
	if _, err := requireAnyPerm(ctx, "auth.roles.read"); err != nil {
		return nil, err
	}
	if s.pool == nil {
		out := make([]*model.PermissionView, 0, len(PlatformPermissions))
		for _, spec := range PlatformPermissions {
			out = append(out, &model.PermissionView{
				Key:         spec.Key,
				Module:      spec.Module,
				Description: spec.Description,
			})
		}
		return out, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT key, module, description
		FROM platform.permissions
		WHERE retired_at IS NULL
		ORDER BY module, key`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []*model.PermissionView{}
	for rows.Next() {
		var pv model.PermissionView
		if err := rows.Scan(&pv.Key, &pv.Module, &pv.Description); err == nil {
			out = append(out, &pv)
		}
	}
	return out, nil
}

func (s *Service) Roles(ctx context.Context) ([]*model.RoleRecord, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.read")
	if err != nil {
		return nil, err
	}
	if s.pool == nil {
		s.mu.RLock()
		list := slices.Clone(s.memRoles[p.TenantID])
		s.mu.RUnlock()
		out := make([]*model.RoleRecord, 0, len(list))
		for _, rr := range list {
			perms := rr.Permissions
			if perms == nil {
				perms = []string{}
			}
			out = append(out, &model.RoleRecord{
				ID:          rr.ID,
				Name:        rr.Name,
				Description: rr.Description,
				IsSystem:    rr.IsSystem,
				Permissions: perms,
			})
		}
		return out, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT r.id, r.name, r.description, r.is_system,
		       COALESCE(array_agg(rp.permission) FILTER (WHERE rp.permission IS NOT NULL), '{}')
		FROM platform.roles r
		LEFT JOIN platform.role_permissions rp ON rp.role_id = r.id
		WHERE r.tenant_id = $1 AND r.deleted_at IS NULL
		GROUP BY r.id
		ORDER BY r.is_system DESC, r.name`, p.TenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []*model.RoleRecord{}
	for rows.Next() {
		var rr model.RoleRecord
		if err := rows.Scan(&rr.ID, &rr.Name, &rr.Description, &rr.IsSystem, &rr.Permissions); err == nil {
			out = append(out, &rr)
		}
	}
	return out, nil
}

func (s *Service) CreateRole(ctx context.Context, input model.RoleInput) (*model.RoleRecord, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.write")
	if err != nil {
		return nil, err
	}
	id := uuid.NewString()
	perms := input.Permissions
	if perms == nil {
		perms = []string{}
	}
	rec := RoleRecord{
		ID:          id,
		Name:        input.Name,
		Description: input.Description,
		Permissions: perms,
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memRoles[p.TenantID] = append(s.memRoles[p.TenantID], rec)
		s.mu.Unlock()
		s.recordAudit(ctx, p.TenantID, p.UserID, "platform.roles", "INSERT", id, rec)
		return &model.RoleRecord{
			ID:          id,
			Name:        rec.Name,
			Description: rec.Description,
			IsSystem:    false,
			Permissions: perms,
		}, nil
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `
		INSERT INTO platform.roles (id, tenant_id, name, description, is_system)
		VALUES ($1, $2, $3, $4, FALSE)`,
		id, p.TenantID, input.Name, input.Description,
	); err != nil {
		return nil, err
	}
	for _, perm := range perms {
		if _, err := tx.Exec(ctx, `
			INSERT INTO platform.role_permissions (role_id, permission)
			VALUES ($1, $2) ON CONFLICT DO NOTHING`,
			id, perm,
		); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.roles", "INSERT", id, rec)
	return &model.RoleRecord{
		ID:          id,
		Name:        rec.Name,
		Description: rec.Description,
		IsSystem:    false,
		Permissions: perms,
	}, nil
}

func (s *Service) UpdateRole(ctx context.Context, id string, input model.RoleInput) (bool, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.write")
	if err != nil {
		return false, err
	}
	perms := input.Permissions
	if perms == nil {
		perms = []string{}
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memRoles[p.TenantID]
		for i := range list {
			if list[i].ID == id {
				list[i] = RoleRecord{
					ID:          id,
					Name:        input.Name,
					Description: input.Description,
					IsSystem:    list[i].IsSystem,
					Permissions: perms,
				}
				break
			}
		}
		s.memRoles[p.TenantID] = list
		s.mu.Unlock()
		s.recordAudit(ctx, p.TenantID, p.UserID, "platform.roles", "UPDATE", id, input)
		return true, nil
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `
		UPDATE platform.roles
		SET name = $3, description = $4
		WHERE id = $1 AND tenant_id = $2`,
		id, p.TenantID, input.Name, input.Description,
	); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM platform.role_permissions WHERE role_id = $1`, id); err != nil {
		return false, err
	}
	for _, perm := range perms {
		if _, err := tx.Exec(ctx, `
			INSERT INTO platform.role_permissions (role_id, permission)
			VALUES ($1, $2) ON CONFLICT DO NOTHING`,
			id, perm,
		); err != nil {
			return false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.roles", "UPDATE", id, input)
	return true, nil
}

func (s *Service) DeleteRole(ctx context.Context, id string) (bool, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.write")
	if err != nil {
		return false, err
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memRoles[p.TenantID]
		filtered := list[:0]
		for _, item := range list {
			if item.ID != id {
				filtered = append(filtered, item)
			}
		}
		s.memRoles[p.TenantID] = filtered
		s.mu.Unlock()
		return true, nil
	}
	if _, err := s.pool.Exec(ctx, `UPDATE platform.roles SET deleted_at = now() WHERE id = $1 AND tenant_id = $2 AND is_system = FALSE AND deleted_at IS NULL`, id, p.TenantID); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.roles", "DELETE", id, nil)
	return true, nil
}

func (s *Service) Users(ctx context.Context) ([]*model.UserAccessView, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.read")
	if err != nil {
		return nil, err
	}
	if s.pool == nil {
		return []*model.UserAccessView{}, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT u.id, u.email, u.user_type, u.is_super_admin, u.is_active,
		       COALESCE(array_agg(ur.role_id::text) FILTER (WHERE ur.role_id IS NOT NULL), '{}')
		FROM platform.users u
		LEFT JOIN platform.user_roles ur ON ur.user_id = u.id
		WHERE u.tenant_id = $1 AND u.deleted_at IS NULL
		GROUP BY u.id
		ORDER BY u.email`, p.TenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []*model.UserAccessView{}
	for rows.Next() {
		var u model.UserAccessView
		if err := rows.Scan(&u.ID, &u.Email, &u.UserType, &u.IsSuperAdmin, &u.IsActive, &u.RoleIds); err == nil {
			out = append(out, &u)
		}
	}
	return out, nil
}

func (s *Service) CreateUser(ctx context.Context, input model.CreateUserInput) (*model.UserAccessView, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.write")
	if err != nil {
		return nil, err
	}
	email := strings.TrimSpace(strings.ToLower(input.Email))
	if email == "" || !strings.Contains(email, "@") {
		return nil, fmt.Errorf("a valid email address is required")
	}
	if len(input.Password) < 8 {
		return nil, fmt.Errorf("password must be at least 8 characters")
	}
	userType := strings.TrimSpace(strings.ToLower(input.UserType))
	if userType == "" {
		userType = "staff"
	}
	if input.IsSuperAdmin && !slices.Contains(p.Permissions, "*") {
		return nil, fmt.Errorf("only super admins can grant super admin privileges")
	}
	hash, err := auth.HashPassword(input.Password)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}
	roleIDs := input.RoleIds
	if roleIDs == nil {
		roleIDs = []string{}
	}

	userID := uuid.New().String()
	if s.pool == nil {
		return &model.UserAccessView{
			ID:           userID,
			Email:        email,
			UserType:     userType,
			IsSuperAdmin: input.IsSuperAdmin,
			IsActive:     input.IsActive,
			RoleIds:      roleIDs,
		}, nil
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var exists bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM platform.users
			WHERE tenant_id = $1 AND lower(email) = $2 AND deleted_at IS NULL
		)`, p.TenantID, email).Scan(&exists); err != nil {
		return nil, err
	}
	if exists {
		return nil, fmt.Errorf("a user with email %q already exists", email)
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO platform.users (id, tenant_id, user_type, email, password_hash, is_super_admin, is_active)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		userID, p.TenantID, userType, email, hash, input.IsSuperAdmin, input.IsActive,
	); err != nil {
		return nil, err
	}

	for _, rid := range roleIDs {
		if _, err := tx.Exec(ctx, `
			INSERT INTO platform.user_roles (user_id, role_id)
			SELECT $1, r.id FROM platform.roles r
			WHERE r.id = $2 AND r.tenant_id = $3
			ON CONFLICT DO NOTHING`,
			userID, rid, p.TenantID,
		); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.users", "INSERT", userID, map[string]any{
		"email":        email,
		"userType":     userType,
		"isSuperAdmin": input.IsSuperAdmin,
		"isActive":     input.IsActive,
		"roleIds":      roleIDs,
	})

	return &model.UserAccessView{
		ID:           userID,
		Email:        email,
		UserType:     userType,
		IsSuperAdmin: input.IsSuperAdmin,
		IsActive:     input.IsActive,
		RoleIds:      roleIDs,
	}, nil
}

func (s *Service) UpdateUser(ctx context.Context, id string, input model.UpdateUserInput) (*model.UserAccessView, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.write")
	if err != nil {
		return nil, err
	}
	if _, err := uuid.Parse(id); err != nil {
		return nil, fmt.Errorf("invalid user id")
	}
	email := strings.TrimSpace(strings.ToLower(input.Email))
	if email == "" || !strings.Contains(email, "@") {
		return nil, fmt.Errorf("a valid email address is required")
	}
	userType := strings.TrimSpace(strings.ToLower(input.UserType))
	if userType == "" {
		userType = "staff"
	}
	if id == p.UserID && !input.IsActive {
		return nil, fmt.Errorf("you cannot disable your own account")
	}
	var newPasswordHash *string
	if input.Password != nil && strings.TrimSpace(*input.Password) != "" {
		if len(*input.Password) < 8 {
			return nil, fmt.Errorf("password must be at least 8 characters")
		}
		h, err := auth.HashPassword(*input.Password)
		if err != nil {
			return nil, fmt.Errorf("hash password: %w", err)
		}
		newPasswordHash = &h
	}
	roleIDs := input.RoleIds
	if roleIDs == nil {
		roleIDs = []string{}
	}

	if s.pool == nil {
		return &model.UserAccessView{
			ID:           id,
			Email:        email,
			UserType:     userType,
			IsSuperAdmin: input.IsSuperAdmin,
			IsActive:     input.IsActive,
			RoleIds:      roleIDs,
		}, nil
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var currentSuperAdmin bool
	if err := tx.QueryRow(ctx, `
		SELECT is_super_admin FROM platform.users
		WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
		id, p.TenantID,
	).Scan(&currentSuperAdmin); err != nil {
		return nil, fmt.Errorf("user not found")
	}
	if (input.IsSuperAdmin != currentSuperAdmin) && !slices.Contains(p.Permissions, "*") {
		return nil, fmt.Errorf("only super admins can change super admin privileges")
	}

	var duplicate bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM platform.users
			WHERE tenant_id = $1 AND lower(email) = $2 AND id <> $3 AND deleted_at IS NULL
		)`, p.TenantID, email, id).Scan(&duplicate); err != nil {
		return nil, err
	}
	if duplicate {
		return nil, fmt.Errorf("another user with email %q already exists", email)
	}

	if newPasswordHash != nil {
		if _, err := tx.Exec(ctx, `
			UPDATE platform.users
			SET email = $3, user_type = $4, is_super_admin = $5, is_active = $6, password_hash = $7, updated_at = now()
			WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
			id, p.TenantID, email, userType, input.IsSuperAdmin, input.IsActive, *newPasswordHash,
		); err != nil {
			return nil, err
		}
	} else {
		if _, err := tx.Exec(ctx, `
			UPDATE platform.users
			SET email = $3, user_type = $4, is_super_admin = $5, is_active = $6, updated_at = now()
			WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
			id, p.TenantID, email, userType, input.IsSuperAdmin, input.IsActive,
		); err != nil {
			return nil, err
		}
	}

	if _, err := tx.Exec(ctx, `DELETE FROM platform.user_roles WHERE user_id = $1`, id); err != nil {
		return nil, err
	}
	for _, rid := range roleIDs {
		if _, err := tx.Exec(ctx, `
			INSERT INTO platform.user_roles (user_id, role_id)
			SELECT $1, r.id FROM platform.roles r
			WHERE r.id = $2 AND r.tenant_id = $3
			ON CONFLICT DO NOTHING`,
			id, rid, p.TenantID,
		); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.users", "UPDATE", id, map[string]any{
		"email":           email,
		"userType":        userType,
		"isSuperAdmin":    input.IsSuperAdmin,
		"isActive":        input.IsActive,
		"passwordChanged": newPasswordHash != nil,
		"roleIds":         roleIDs,
	})

	return &model.UserAccessView{
		ID:           id,
		Email:        email,
		UserType:     userType,
		IsSuperAdmin: input.IsSuperAdmin,
		IsActive:     input.IsActive,
		RoleIds:      roleIDs,
	}, nil
}

func (s *Service) DeleteUser(ctx context.Context, id string) (bool, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.write")
	if err != nil {
		return false, err
	}
	if _, err := uuid.Parse(id); err != nil {
		return false, fmt.Errorf("invalid user id")
	}
	if id == p.UserID {
		return false, fmt.Errorf("you cannot delete your own account")
	}
	if s.pool == nil {
		return true, nil
	}

	res, err := s.pool.Exec(ctx, `
		UPDATE platform.users
		SET deleted_at = now(), is_active = FALSE, updated_at = now()
		WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
		id, p.TenantID,
	)
	if err != nil {
		return false, err
	}
	if res.RowsAffected() == 0 {
		return false, fmt.Errorf("user not found")
	}
	_, _ = s.pool.Exec(ctx, `DELETE FROM platform.user_roles WHERE user_id = $1`, id)
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.users", "DELETE", id, nil)
	return true, nil
}

func (s *Service) SetUserRoles(ctx context.Context, userID string, roleIDs []string) (bool, error) {
	p, err := requireAnyPerm(ctx, "auth.roles.write")
	if err != nil {
		return false, err
	}
	if s.pool == nil {
		return true, nil
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var exists bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM platform.users
			WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
		)`, userID, p.TenantID).Scan(&exists); err != nil {
		return false, err
	}
	if !exists {
		return false, fmt.Errorf("user not found")
	}

	if _, err := tx.Exec(ctx, `DELETE FROM platform.user_roles WHERE user_id = $1`, userID); err != nil {
		return false, err
	}
	for _, rid := range roleIDs {
		if _, err := tx.Exec(ctx, `
			INSERT INTO platform.user_roles (user_id, role_id)
			SELECT $1, r.id FROM platform.roles r
			WHERE r.id = $2 AND r.tenant_id = $3
			ON CONFLICT DO NOTHING`,
			userID, rid, p.TenantID,
		); err != nil {
			return false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.user_roles", "UPDATE", userID, map[string]any{"roleIds": roleIDs})
	return true, nil
}

func (s *Service) Webhooks(ctx context.Context) ([]*model.WebhookEndpoint, error) {
	p, err := requireAnyPerm(ctx, "platform.webhooks.manage")
	if err != nil {
		return nil, err
	}
	if s.pool == nil {
		s.mu.RLock()
		list := slices.Clone(s.memWebhooks[p.TenantID])
		s.mu.RUnlock()
		out := make([]*model.WebhookEndpoint, 0, len(list))
		for _, wh := range list {
			events := wh.Events
			if events == nil {
				events = []string{}
			}
			out = append(out, &model.WebhookEndpoint{
				ID:           wh.ID,
				URL:          wh.URL,
				Events:       events,
				Enabled:      wh.Enabled,
				FailureCount: wh.FailureCount,
			})
		}
		return out, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, url, events, enabled, failure_count
		FROM platform.webhook_endpoints
		WHERE tenant_id = $1 AND deleted_at IS NULL
		ORDER BY created_at DESC`, p.TenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []*model.WebhookEndpoint{}
	for rows.Next() {
		var wh model.WebhookEndpoint
		if err := rows.Scan(&wh.ID, &wh.URL, &wh.Events, &wh.Enabled, &wh.FailureCount); err == nil {
			out = append(out, &wh)
		}
	}
	return out, nil
}

func (s *Service) CreateWebhook(ctx context.Context, input model.WebhookInput) (*model.WebhookEndpoint, error) {
	p, err := requireAnyPerm(ctx, "platform.webhooks.manage")
	if err != nil {
		return nil, err
	}
	id := uuid.NewString()
	events := input.Events
	if events == nil {
		events = []string{}
	}
	secret := ""
	if input.Secret != nil {
		secret = *input.Secret
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memWebhooks[p.TenantID] = append(s.memWebhooks[p.TenantID], WebhookEndpoint{
			ID:      id,
			URL:     input.URL,
			Secret:  secret,
			Events:  events,
			Enabled: input.Enabled,
		})
		s.mu.Unlock()
		return &model.WebhookEndpoint{
			ID:           id,
			URL:          input.URL,
			Events:       events,
			Enabled:      input.Enabled,
			FailureCount: 0,
		}, nil
	}
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO platform.webhook_endpoints (id, tenant_id, url, secret_enc, events, enabled)
		VALUES ($1, $2, $3, $4, $5, $6)`,
		id, p.TenantID, input.URL, secret, events, input.Enabled,
	); err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.webhook_endpoints", "INSERT", id, input.URL)
	return &model.WebhookEndpoint{
		ID:           id,
		URL:          input.URL,
		Events:       events,
		Enabled:      input.Enabled,
		FailureCount: 0,
	}, nil
}

func (s *Service) UpdateWebhook(ctx context.Context, id string, input model.WebhookInput) (bool, error) {
	p, err := requireAnyPerm(ctx, "platform.webhooks.manage")
	if err != nil {
		return false, err
	}
	events := input.Events
	if events == nil {
		events = []string{}
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memWebhooks[p.TenantID]
		for i := range list {
			if list[i].ID == id {
				list[i].URL = input.URL
				list[i].Events = events
				list[i].Enabled = input.Enabled
				break
			}
		}
		s.memWebhooks[p.TenantID] = list
		s.mu.Unlock()
		return true, nil
	}
	if _, err := s.pool.Exec(ctx, `
		UPDATE platform.webhook_endpoints
		SET url = $3, events = $4, enabled = $5
		WHERE id = $1 AND tenant_id = $2`,
		id, p.TenantID, input.URL, events, input.Enabled,
	); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.webhook_endpoints", "UPDATE", id, input.URL)
	return true, nil
}

func (s *Service) DeleteWebhook(ctx context.Context, id string) (bool, error) {
	p, err := requireAnyPerm(ctx, "platform.webhooks.manage")
	if err != nil {
		return false, err
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memWebhooks[p.TenantID]
		filtered := list[:0]
		for _, item := range list {
			if item.ID != id {
				filtered = append(filtered, item)
			}
		}
		s.memWebhooks[p.TenantID] = filtered
		s.mu.Unlock()
		return true, nil
	}
	if _, err := s.pool.Exec(ctx, `UPDATE platform.webhook_endpoints SET deleted_at = now(), enabled = FALSE WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`, id, p.TenantID); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.webhook_endpoints", "DELETE", id, nil)
	return true, nil
}

type auditLogFilter struct {
	TenantID  string
	Table     string
	Operation string
	Search    string
	From      *time.Time
	To        *time.Time
	BeforeID  *int64
	Limit     int
}

func parseAuditDateParam(raw string, endOfDay bool) *time.Time {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil
	}
	if len(s) == 10 {
		if t, err := time.Parse("2006-01-02", s); err == nil {
			if endOfDay {
				t = t.Add(24*time.Hour - time.Nanosecond)
			}
			return &t
		}
	}
	if t, err := time.Parse(time.RFC3339Nano, s); err == nil {
		return &t
	}
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		return &t
	}
	return nil
}

func buildAuditLogWhere(f auditLogFilter, includeCursor bool) (string, []any) {
	clauses := []string{"tenant_id = $1"}
	args := []any{f.TenantID}
	addArg := func(v any) int {
		args = append(args, v)
		return len(args)
	}
	if f.Table != "" {
		n := addArg("%" + f.Table + "%")
		clauses = append(clauses, fmt.Sprintf("table_name ILIKE $%d", n))
	}
	if f.Operation != "" {
		n := addArg(strings.ToUpper(f.Operation))
		clauses = append(clauses, fmt.Sprintf("operation = $%d", n))
	}
	if f.Search != "" {
		n := addArg("%" + f.Search + "%")
		clauses = append(clauses, fmt.Sprintf("(table_name ILIKE $%d OR operation ILIKE $%d OR record_id ILIKE $%d OR COALESCE(actor_id::text, '') ILIKE $%d OR current_hash ILIKE $%d)", n, n, n, n, n))
	}
	if f.From != nil {
		n := addArg(*f.From)
		clauses = append(clauses, fmt.Sprintf("created_at >= $%d", n))
	}
	if f.To != nil {
		n := addArg(*f.To)
		clauses = append(clauses, fmt.Sprintf("created_at <= $%d", n))
	}
	if includeCursor && f.BeforeID != nil {
		n := addArg(*f.BeforeID)
		clauses = append(clauses, fmt.Sprintf("id < $%d", n))
	}
	return strings.Join(clauses, " AND "), args
}

func (s *Service) queryAuditLogEntries(ctx context.Context, f auditLogFilter) ([]*model.AuditLogEntry, int, bool, *string, error) {
	if s.pool == nil {
		return []*model.AuditLogEntry{}, 0, false, nil, nil
	}
	whereCount, countArgs := buildAuditLogWhere(f, false)
	var totalCount int
	if err := s.pool.QueryRow(ctx, "SELECT COUNT(*) FROM platform.audit_logs WHERE "+whereCount, countArgs...).Scan(&totalCount); err != nil {
		return nil, 0, false, nil, err
	}

	limit := f.Limit
	if limit <= 0 {
		limit = 50
	}
	whereRows, rowArgs := buildAuditLogWhere(f, true)
	rowArgs = append(rowArgs, limit+1)
	query := fmt.Sprintf(`
		SELECT id, current_hash, table_name, operation, record_id, COALESCE(actor_id::text, ''), created_at
		FROM platform.audit_logs
		WHERE %s
		ORDER BY id DESC
		LIMIT $%d`, whereRows, len(rowArgs))

	rows, err := s.pool.Query(ctx, query, rowArgs...)
	if err != nil {
		return nil, 0, false, nil, err
	}
	defer rows.Close()

	out := []*model.AuditLogEntry{}
	for rows.Next() {
		var id int64
		var currentHash, tableName, operation, recordID, actorID string
		var createdAt time.Time
		if err := rows.Scan(&id, &currentHash, &tableName, &operation, &recordID, &actorID, &createdAt); err == nil {
			out = append(out, &model.AuditLogEntry{
				ID:          strconv.FormatInt(id, 10),
				CurrentHash: currentHash,
				TableName:   tableName,
				Operation:   operation,
				RecordID:    recordID,
				ActorID:     actorID,
				CreatedAt:   createdAt.Format(time.RFC3339),
			})
		}
	}

	hasMore := len(out) > limit
	if hasMore {
		out = out[:limit]
	}
	var nextBeforeID *string
	if hasMore && len(out) > 0 {
		lastID := out[len(out)-1].ID
		nextBeforeID = &lastID
	}
	return out, totalCount, hasMore, nextBeforeID, nil
}

func (s *Service) AuditLogs(ctx context.Context, table *string) ([]*model.AuditLogEntry, error) {
	p, err := requireAnyPerm(ctx, "platform.audit.read")
	if err != nil {
		return nil, err
	}
	tableFilter := ""
	if table != nil {
		tableFilter = strings.TrimSpace(*table)
	}
	items, _, _, _, err := s.queryAuditLogEntries(ctx, auditLogFilter{
		TenantID: p.TenantID,
		Table:    tableFilter,
		Limit:    100,
	})
	return items, err
}

func (s *Service) AuditLogsPage(ctx context.Context, table *string, operation *string, search *string, from *string, to *string, limit *int, beforeID *string) (*model.AuditLogPage, error) {
	p, err := requireAnyPerm(ctx, "platform.audit.read")
	if err != nil {
		return nil, err
	}
	f := auditLogFilter{
		TenantID: p.TenantID,
		Limit:    50,
	}
	if table != nil {
		f.Table = strings.TrimSpace(*table)
	}
	if operation != nil {
		f.Operation = strings.TrimSpace(*operation)
	}
	if search != nil {
		f.Search = strings.TrimSpace(*search)
	}
	if from != nil {
		f.From = parseAuditDateParam(*from, false)
	}
	if to != nil {
		f.To = parseAuditDateParam(*to, true)
	}
	if limit != nil && *limit > 0 {
		f.Limit = min(*limit, 500)
	}
	if beforeID != nil && strings.TrimSpace(*beforeID) != "" {
		if id, parseErr := strconv.ParseInt(strings.TrimSpace(*beforeID), 10, 64); parseErr == nil && id > 0 {
			f.BeforeID = &id
		}
	}

	items, totalCount, hasMore, nextBeforeID, err := s.queryAuditLogEntries(ctx, f)
	if err != nil {
		return nil, err
	}
	return &model.AuditLogPage{
		Items:        items,
		TotalCount:   totalCount,
		HasMore:      hasMore,
		NextBeforeID: nextBeforeID,
	}, nil
}

func (s *Service) JobsStatus(ctx context.Context) (*model.JobsStatusResponse, error) {
	p, err := requireAnyPerm(ctx, "platform.jobs.read")
	if err != nil {
		return nil, err
	}
	if s.pool == nil {
		return &model.JobsStatusResponse{
			PendingCount: 0,
			Recent:       []*model.OutboxJobView{},
		}, nil
	}
	var pendingCount int
	_ = s.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM platform.outbox WHERE tenant_id = $1 AND dispatched_at IS NULL`,
		p.TenantID,
	).Scan(&pendingCount)

	rows, err := s.pool.Query(ctx, `
		SELECT id, dispatch_type, kind, dispatched_at, created_at
		FROM platform.outbox
		WHERE tenant_id = $1
		ORDER BY id DESC
		LIMIT 50`, p.TenantID)
	recent := []*model.OutboxJobView{}
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var id int64
			var dispatchType, kind string
			var dispatchedAt *time.Time
			var createdAt time.Time
			if err := rows.Scan(&id, &dispatchType, &kind, &dispatchedAt, &createdAt); err == nil {
				var dispStr *string
				if dispatchedAt != nil {
					v := dispatchedAt.Format(time.RFC3339)
					dispStr = &v
				}
				recent = append(recent, &model.OutboxJobView{
					ID:           strconv.FormatInt(id, 10),
					DispatchType: dispatchType,
					Kind:         kind,
					DispatchedAt: dispStr,
					CreatedAt:    createdAt.Format(time.RFC3339),
				})
			}
		}
	}
	return &model.JobsStatusResponse{
		PendingCount: pendingCount,
		Recent:       recent,
	}, nil
}

func recordToSystemLogEntry(r logging.Record) *model.SystemLogEntry {
	attrsBytes, _ := json.Marshal(r.Attrs)
	if len(attrsBytes) == 0 {
		attrsBytes = []byte("{}")
	}
	return &model.SystemLogEntry{
		ID:           r.ID,
		Ts:           r.Timestamp.Format(time.RFC3339Nano),
		Level:        r.Level,
		Category:     r.Category,
		Service:      r.Service,
		Pid:          r.PID,
		Message:      r.Message,
		TraceID:      r.TraceID,
		RequestID:    r.RequestID,
		TenantID:     r.TenantID,
		UserID:       r.UserID,
		ClientIP:     r.ClientIP,
		HTTPMethod:   r.HTTPMethod,
		HTTPPath:     r.HTTPPath,
		HTTPStatus:   r.HTTPStatus,
		LatencyMs:    r.LatencyMs,
		ErrorKind:    r.ErrorKind,
		ErrorMessage: r.ErrorMessage,
		StackTrace:   r.StackTrace,
		AttrsJSON:    string(attrsBytes),
	}
}

func buildLoggingQuery(category, level, service, search, traceID *string, limit *int, defaultLimit int) logging.LogQuery {
	q := logging.LogQuery{Limit: defaultLimit}
	if category != nil {
		q.Category = strings.TrimSpace(*category)
	}
	if level != nil {
		q.Level = strings.TrimSpace(*level)
	}
	if service != nil {
		q.Service = strings.TrimSpace(*service)
	}
	if search != nil {
		q.Search = strings.TrimSpace(*search)
	}
	if traceID != nil {
		q.TraceID = strings.TrimSpace(*traceID)
	}
	if limit != nil && *limit > 0 {
		q.Limit = min(*limit, 500)
	}
	return q
}

func (s *Service) SystemLogs(ctx context.Context, category *string, level *string, service *string, search *string, traceID *string, limit *int) ([]*model.SystemLogEntry, error) {
	if _, err := requireAnyPerm(ctx, "platform.logs.read"); err != nil {
		return nil, err
	}
	if s.logger == nil {
		return []*model.SystemLogEntry{}, nil
	}
	q := buildLoggingQuery(category, level, service, search, traceID, limit, 100)
	recs, err := s.logger.QueryLogs(ctx, q)
	if err != nil {
		return nil, err
	}
	out := make([]*model.SystemLogEntry, 0, len(recs))
	for _, r := range recs {
		out = append(out, recordToSystemLogEntry(r))
	}
	return out, nil
}

func (s *Service) SystemLogsPage(ctx context.Context, category *string, level *string, service *string, search *string, traceID *string, limit *int, beforeTs *string, beforeID *string) (*model.SystemLogPage, error) {
	if _, err := requireAnyPerm(ctx, "platform.logs.read"); err != nil {
		return nil, err
	}
	if s.logger == nil {
		return &model.SystemLogPage{
			Items:      []*model.SystemLogEntry{},
			TotalCount: 0,
			HasMore:    false,
		}, nil
	}
	q := buildLoggingQuery(category, level, service, search, traceID, limit, 50)
	if beforeTs != nil && strings.TrimSpace(*beforeTs) != "" {
		if ts, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(*beforeTs)); err == nil {
			q.BeforeTS = &ts
		}
	}
	if beforeID != nil {
		q.BeforeID = strings.TrimSpace(*beforeID)
	}
	res, err := s.logger.QueryLogsPage(ctx, q)
	if err != nil {
		return nil, err
	}
	items := make([]*model.SystemLogEntry, 0, len(res.Items))
	for _, r := range res.Items {
		items = append(items, recordToSystemLogEntry(r))
	}
	var nextBeforeTs *string
	if res.NextBeforeTS != nil {
		s := res.NextBeforeTS.Format(time.RFC3339Nano)
		nextBeforeTs = &s
	}
	var nextBeforeID *string
	if res.NextBeforeID != "" {
		id := res.NextBeforeID
		nextBeforeID = &id
	}
	return &model.SystemLogPage{
		Items:        items,
		TotalCount:   res.TotalCount,
		HasMore:      res.HasMore,
		NextBeforeTs: nextBeforeTs,
		NextBeforeID: nextBeforeID,
	}, nil
}

func (s *Service) LogArchives(ctx context.Context, limit *int) ([]*model.LogArchiveEntry, error) {
	if _, err := requireAnyPerm(ctx, "platform.logs.read"); err != nil {
		return nil, err
	}
	if s.logger == nil {
		return []*model.LogArchiveEntry{}, nil
	}
	lim := 50
	if limit != nil && *limit > 0 {
		lim = *limit
	}
	items, err := s.logger.ListArchives(ctx, lim)
	if err != nil {
		return nil, err
	}
	out := make([]*model.LogArchiveEntry, 0, len(items))
	for _, a := range items {
		out = append(out, &model.LogArchiveEntry{
			ID:          a.ID,
			Category:    a.Category,
			Source:      a.Source,
			StartTs:     a.StartTS.Format(time.RFC3339),
			EndTs:       a.EndTS.Format(time.RFC3339),
			RecordCount: int(a.RecordCount),
			SizeBytes:   int(a.SizeBytes),
			Compression: a.Compression,
			Sha256:      a.SHA256,
			StorageURI:  a.StorageURI,
			CreatedAt:   a.CreatedAt.Format(time.RFC3339),
		})
	}
	return out, nil
}

func (s *Service) TriggerLogMaintenance(ctx context.Context) (*model.LogMaintenanceSummary, error) {
	p, err := requireAnyPerm(ctx, "platform.logs.manage")
	if err != nil {
		return nil, err
	}
	if s.logger == nil {
		return &model.LogMaintenanceSummary{}, nil
	}
	sum, err := s.logger.RunMaintenance(ctx)
	if err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.log_archives", "MAINTENANCE", "manual", sum)
	return &model.LogMaintenanceSummary{
		Compressed: sum.Compressed,
		Stashed:    sum.Stashed,
		PurgedDb:   sum.PurgedDB,
		PurgedCold: sum.PurgedCold,
	}, nil
}

func toModelTask(t scheduler.Task) *model.ScheduledTask {
	var lastRun *string
	if t.LastRunAt != nil {
		v := t.LastRunAt.Format(time.RFC3339)
		lastRun = &v
	}
	argsStr := string(t.ArgsJSON)
	if argsStr == "" {
		argsStr = "{}"
	}
	return &model.ScheduledTask{
		ID:         t.ID,
		Name:       t.Name,
		TaskKind:   t.TaskKind,
		Schedule:   t.Schedule,
		Enabled:    t.Enabled,
		ArgsJSON:   argsStr,
		LastRunAt:  lastRun,
		LastStatus: t.LastStatus,
		LastError:  t.LastError,
		OsStatus: &model.ScheduledTaskOSStatus{
			Backend:   t.OSStatus.Backend,
			Installed: t.OSStatus.Installed,
			Active:    t.OSStatus.Active,
			UnitPath:  t.OSStatus.UnitPath,
			Detail:    t.OSStatus.Detail,
		},
	}
}

func toModelTaskRun(r scheduler.TaskRun) *model.TaskRunView {
	var fin *string
	if r.FinishedAt != nil {
		v := r.FinishedAt.Format(time.RFC3339)
		fin = &v
	}
	return &model.TaskRunView{
		ID:          r.ID,
		TaskID:      r.TaskID,
		StartedAt:   r.StartedAt.Format(time.RFC3339),
		FinishedAt:  fin,
		Status:      r.Status,
		ExitCode:    r.ExitCode,
		Output:      r.Output,
		TriggeredBy: r.TriggeredBy,
	}
}

func (s *Service) ScheduledTasks(ctx context.Context) ([]*model.ScheduledTask, error) {
	p, err := requireAnyPerm(ctx, "platform.scheduler.read", "platform.scheduler.manage")
	if err != nil {
		return nil, err
	}
	if s.scheduler == nil {
		return []*model.ScheduledTask{}, nil
	}
	tasks, err := s.scheduler.ListTasks(ctx, p.TenantID)
	if err != nil {
		return nil, err
	}
	out := make([]*model.ScheduledTask, 0, len(tasks))
	for _, t := range tasks {
		out = append(out, toModelTask(t))
	}
	return out, nil
}

func (s *Service) TaskRuns(ctx context.Context, taskID *string, limit *int) ([]*model.TaskRunView, error) {
	p, err := requireAnyPerm(ctx, "platform.scheduler.read", "platform.scheduler.manage")
	if err != nil {
		return nil, err
	}
	if s.scheduler == nil {
		return []*model.TaskRunView{}, nil
	}
	tid := ""
	if taskID != nil {
		tid = *taskID
	}
	lim := 50
	if limit != nil && *limit > 0 {
		lim = *limit
	}
	runs, err := s.scheduler.ListRuns(ctx, p.TenantID, tid, lim)
	if err != nil {
		return nil, err
	}
	out := make([]*model.TaskRunView, 0, len(runs))
	for _, r := range runs {
		out = append(out, toModelTaskRun(r))
	}
	return out, nil
}

func (s *Service) UpsertScheduledTask(ctx context.Context, input model.ScheduledTaskInput) (*model.ScheduledTask, error) {
	p, err := requireAnyPerm(ctx, "platform.scheduler.manage")
	if err != nil {
		return nil, err
	}
	if s.scheduler == nil {
		return nil, nil
	}
	argsJSON := json.RawMessage(`{}`)
	if input.ArgsJSON != nil && strings.TrimSpace(*input.ArgsJSON) != "" {
		argsJSON = json.RawMessage(*input.ArgsJSON)
	}
	saved, err := s.scheduler.UpsertTask(ctx, scheduler.Task{
		ID:       input.ID,
		TenantID: p.TenantID,
		Name:     input.Name,
		TaskKind: input.TaskKind,
		Schedule: input.Schedule,
		Enabled:  input.Enabled,
		ArgsJSON: argsJSON,
	})
	if err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.scheduled_tasks", "UPSERT", saved.ID, saved)
	return toModelTask(saved), nil
}

func (s *Service) ToggleScheduledTask(ctx context.Context, id string, enabled bool) (*model.ScheduledTask, error) {
	p, err := requireAnyPerm(ctx, "platform.scheduler.manage")
	if err != nil {
		return nil, err
	}
	if s.scheduler == nil {
		return nil, nil
	}
	saved, err := s.scheduler.ToggleTask(ctx, p.TenantID, id, enabled)
	if err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.scheduled_tasks", "TOGGLE", id, map[string]bool{"enabled": enabled})
	return toModelTask(saved), nil
}

func (s *Service) DeleteScheduledTask(ctx context.Context, id string) (bool, error) {
	p, err := requireAnyPerm(ctx, "platform.scheduler.manage")
	if err != nil {
		return false, err
	}
	if s.scheduler == nil {
		return false, nil
	}
	if err := s.scheduler.DeleteTask(ctx, p.TenantID, id); err != nil {
		return false, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.scheduled_tasks", "DELETE", id, nil)
	return true, nil
}

func (s *Service) RunScheduledTaskNow(ctx context.Context, id string) (*model.TaskRunView, error) {
	p, err := requireAnyPerm(ctx, "platform.scheduler.manage")
	if err != nil {
		return nil, err
	}
	if s.scheduler == nil {
		return nil, nil
	}
	run, err := s.scheduler.RunNow(ctx, p.TenantID, id, "manual")
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.task_runs", "RUN", id, run)
	if err != nil && run.ID == "" {
		return nil, err
	}
	return toModelTaskRun(run), nil
}

func toModelNotification(n notify.Notification) *model.NotificationEntry {
	var readAt *string
	if n.ReadAt != nil {
		s := n.ReadAt.Format(time.RFC3339)
		readAt = &s
	}
	return &model.NotificationEntry{
		ID:        n.ID,
		TenantID:  n.TenantID,
		UserID:    n.UserID,
		Category:  n.Category,
		Severity:  n.Severity,
		Title:     n.Title,
		Body:      n.Body,
		ActionURL: n.ActionURL,
		IsRead:    n.IsRead,
		IsStarred: n.IsStarred,
		ReadAt:    readAt,
		CreatedAt: n.CreatedAt.Format(time.RFC3339),
	}
}

func toModelReleaseRecord(r updates.ReleaseRecord) *model.ReleaseRecordView {
	var rolledBackAt *string
	if r.RolledBackAt != nil {
		s := r.RolledBackAt.Format(time.RFC3339)
		rolledBackAt = &s
	}
	return &model.ReleaseRecordView{
		ID:              r.ID,
		TargetKind:      r.TargetKind,
		TargetID:        r.TargetID,
		Version:         r.Version,
		PreviousVersion: r.PreviousVersion,
		Sha256:          r.SHA256,
		ReleaseNotes:    r.ReleaseNotes,
		Status:          r.Status,
		ErrorMsg:        r.ErrorMsg,
		InstalledBy:     r.InstalledBy,
		InstalledAt:     r.InstalledAt.Format(time.RFC3339),
		RolledBackAt:    rolledBackAt,
	}
}

func (s *Service) MyNotifications(ctx context.Context, filter *string, limit *int) ([]*model.NotificationEntry, error) {
	p, ok := auth.PrincipalFromRequest(ctx)
	if !ok {
		return nil, gqlerror.Errorf("unauthorized")
	}
	if s.notifier == nil {
		return []*model.NotificationEntry{}, nil
	}
	f := "all"
	if filter != nil && strings.TrimSpace(*filter) != "" {
		f = strings.TrimSpace(*filter)
	}
	lim := 50
	if limit != nil && *limit > 0 {
		lim = *limit
	}
	items, err := s.notifier.ListNotifications(ctx, p.TenantID, p.UserID, f, lim)
	if err != nil {
		return nil, err
	}
	out := make([]*model.NotificationEntry, 0, len(items))
	for _, n := range items {
		out = append(out, toModelNotification(n))
	}
	return out, nil
}

func (s *Service) UnreadNotificationCount(ctx context.Context) (int, error) {
	p, ok := auth.PrincipalFromRequest(ctx)
	if !ok {
		return 0, gqlerror.Errorf("unauthorized")
	}
	if s.notifier == nil {
		return 0, nil
	}
	return s.notifier.UnreadCount(ctx, p.TenantID, p.UserID)
}

func (s *Service) MarkNotificationRead(ctx context.Context, id string, isRead bool) (bool, error) {
	p, ok := auth.PrincipalFromRequest(ctx)
	if !ok {
		return false, gqlerror.Errorf("unauthorized")
	}
	if s.notifier == nil {
		return false, nil
	}
	return s.notifier.MarkRead(ctx, p.TenantID, p.UserID, id, isRead)
}

func (s *Service) ToggleNotificationStar(ctx context.Context, id string) (bool, error) {
	p, ok := auth.PrincipalFromRequest(ctx)
	if !ok {
		return false, gqlerror.Errorf("unauthorized")
	}
	if s.notifier == nil {
		return false, nil
	}
	return s.notifier.ToggleStar(ctx, p.TenantID, p.UserID, id)
}

func (s *Service) MarkAllNotificationsRead(ctx context.Context) (int, error) {
	p, ok := auth.PrincipalFromRequest(ctx)
	if !ok {
		return 0, gqlerror.Errorf("unauthorized")
	}
	if s.notifier == nil {
		return 0, nil
	}
	return s.notifier.MarkAllRead(ctx, p.TenantID, p.UserID)
}

func (s *Service) DeleteNotification(ctx context.Context, id string) (bool, error) {
	p, ok := auth.PrincipalFromRequest(ctx)
	if !ok {
		return false, gqlerror.Errorf("unauthorized")
	}
	if s.notifier == nil {
		return false, nil
	}
	return s.notifier.DeleteNotification(ctx, p.TenantID, p.UserID, id)
}

func (s *Service) ReleaseHistory(ctx context.Context, targetKind *string, targetID *string, limit *int) ([]*model.ReleaseRecordView, error) {
	if _, err := requireAnyPerm(ctx, "system.updates.read"); err != nil {
		return nil, err
	}
	if s.updater == nil {
		return []*model.ReleaseRecordView{}, nil
	}
	kind := ""
	if targetKind != nil {
		kind = *targetKind
	}
	id := ""
	if targetID != nil {
		id = *targetID
	}
	lim := 50
	if limit != nil && *limit > 0 {
		lim = *limit
	}
	recs, err := s.updater.ListReleaseHistory(ctx, kind, id, lim)
	if err != nil {
		return nil, err
	}
	out := make([]*model.ReleaseRecordView, 0, len(recs))
	for _, r := range recs {
		out = append(out, toModelReleaseRecord(r))
	}
	return out, nil
}

func (s *Service) RecordRelease(ctx context.Context, input model.ReleaseRecordInput) (*model.ReleaseRecordView, error) {
	p, err := requireAnyPerm(ctx, "system.updates.manage")
	if err != nil {
		return nil, err
	}
	if s.updater == nil {
		return nil, gqlerror.Errorf("update manager not configured")
	}
	notes := ""
	if input.ReleaseNotes != nil {
		notes = *input.ReleaseNotes
	}
	rec, err := s.updater.RecordManualRelease(ctx, updates.ReleaseRecord{
		TargetKind:   input.TargetKind,
		TargetID:     input.TargetID,
		Version:      input.Version,
		ReleaseNotes: notes,
		InstalledBy:  p.UserID,
	})
	if err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.release_history", "INSERT", rec.ID, rec)
	if s.notifier != nil {
		_, _ = s.notifier.Notify(ctx, notify.NotificationInput{
			TenantID:  p.TenantID,
			Category:  "system",
			Severity:  "info",
			Title:     fmt.Sprintf("%s %s updated to %s", rec.TargetKind, rec.TargetID, rec.Version),
			Body:      rec.ReleaseNotes,
			ActionURL: "/settings/updates",
		})
	}
	return toModelReleaseRecord(rec), nil
}

func (s *Service) RollbackRelease(ctx context.Context, id string) (*model.ReleaseRecordView, error) {
	p, err := requireAnyPerm(ctx, "system.updates.manage")
	if err != nil {
		return nil, err
	}
	if s.updater == nil {
		return nil, gqlerror.Errorf("update manager not configured")
	}
	rec, err := s.updater.RollbackRelease(ctx, id, p.UserID)
	if err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.release_history", "ROLLBACK", rec.ID, rec)
	if s.notifier != nil {
		_, _ = s.notifier.Notify(ctx, notify.NotificationInput{
			TenantID:  p.TenantID,
			Category:  "system",
			Severity:  "warning",
			Title:     fmt.Sprintf("Rolled back %s %s to %s", rec.TargetKind, rec.TargetID, rec.Version),
			Body:      rec.ReleaseNotes,
			ActionURL: "/settings/updates",
		})
	}
	return toModelReleaseRecord(rec), nil
}

func toModelConnection(c connectors.ConnectionRecord) *model.ConnectionView {
	return &model.ConnectionView{
		ID:                   c.ID,
		ConnectorID:          c.ConnectorID,
		Capability:           c.Capability,
		Name:                 c.Name,
		Region:               c.Region,
		SettingsJSON:         c.SettingsJSON,
		IsDefault:            c.IsDefault,
		FallbackConnectionID: c.FallbackConnectionID,
		Enabled:              c.Enabled,
		CreatedAt:            c.CreatedAt.Format(time.RFC3339),
	}
}

func (s *Service) Connectors(ctx context.Context) ([]*model.ConnectorView, error) {
	if _, err := requireAnyPerm(ctx, "platform.connections.read"); err != nil {
		return nil, err
	}
	if s.connectors == nil {
		return []*model.ConnectorView{}, nil
	}
	list := s.connectors.ListConnectors()
	out := make([]*model.ConnectorView, 0, len(list))
	for _, d := range list {
		out = append(out, &model.ConnectorView{
			ID:                 d.ID,
			Name:               d.Name,
			Version:            d.Version,
			Source:             d.Source,
			Provides:           d.Provides,
			SettingsSchemaJSON: string(d.SettingsSchemaJSON),
		})
	}
	return out, nil
}

func (s *Service) Connections(ctx context.Context) ([]*model.ConnectionView, error) {
	p, err := requireAnyPerm(ctx, "platform.connections.read")
	if err != nil {
		return nil, err
	}
	if s.connectors == nil {
		return []*model.ConnectionView{}, nil
	}
	list, err := s.connectors.ListConnections(ctx, p.TenantID)
	if err != nil {
		return nil, err
	}
	out := make([]*model.ConnectionView, 0, len(list))
	for _, c := range list {
		out = append(out, toModelConnection(c))
	}
	return out, nil
}

func (s *Service) SaveConnection(ctx context.Context, input model.ConnectionInput) (*model.ConnectionView, error) {
	p, err := requireAnyPerm(ctx, "platform.connections.manage")
	if err != nil {
		return nil, err
	}
	if s.connectors == nil {
		return nil, gqlerror.Errorf("connector manager not configured")
	}
	var id, region, fb string
	if input.ID != nil {
		id = *input.ID
	}
	if input.Region != nil {
		region = *input.Region
	}
	if input.FallbackConnectionID != nil {
		fb = *input.FallbackConnectionID
	}
	rec, err := s.connectors.SaveConnection(ctx, p.TenantID, connectors.SaveConnectionInput{
		ID:                   id,
		ConnectorID:          input.ConnectorID,
		Capability:           input.Capability,
		Name:                 input.Name,
		Region:               region,
		SettingsJSON:         input.SettingsJSON,
		IsDefault:            input.IsDefault,
		FallbackConnectionID: fb,
		Enabled:              input.Enabled,
	})
	if err != nil {
		return nil, err
	}
	s.recordAudit(ctx, p.TenantID, p.UserID, "platform.connections", "UPSERT", rec.ID, map[string]any{
		"connectorId": rec.ConnectorID,
		"capability":  rec.Capability,
		"isDefault":   rec.IsDefault,
	})
	return toModelConnection(rec), nil
}

func (s *Service) DeleteConnection(ctx context.Context, id string) (bool, error) {
	p, err := requireAnyPerm(ctx, "platform.connections.manage")
	if err != nil {
		return false, err
	}
	if s.connectors == nil {
		return false, nil
	}
	ok, err := s.connectors.DeleteConnection(ctx, p.TenantID, id)
	if err != nil {
		return false, err
	}
	if ok {
		s.recordAudit(ctx, p.TenantID, p.UserID, "platform.connections", "DELETE", id, nil)
	}
	return ok, nil
}

func (s *Service) TestConnection(ctx context.Context, connectorID string, settingsJSON string) (*model.ConnectionTestResult, error) {
	if _, err := requireAnyPerm(ctx, "platform.connections.manage"); err != nil {
		return nil, err
	}
	if s.connectors == nil {
		return &model.ConnectionTestResult{Ok: false, Message: "connector manager not configured"}, nil
	}
	if err := s.connectors.TestConnector(ctx, connectorID, json.RawMessage(settingsJSON)); err != nil {
		return &model.ConnectionTestResult{Ok: false, Message: err.Error()}, nil
	}
	return &model.ConnectionTestResult{Ok: true, Message: "Connection verified"}, nil
}
