package sdk

import (
	"context"
	"slices"

	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

type principalCtxKey struct{}

// ScopeList describes the scopes granted for a single permission key.
type ScopeList struct {
	Global   bool
	ScopeIDs []string
}

// Principal represents the authenticated caller passed from host to module.
type Principal struct {
	UserID           string
	TenantID         string
	UserType         string
	Permissions      []string
	PermissionScopes map[string]ScopeList
}

// PrincipalFromProto converts a protobuf Principal into an SDK Principal.
func PrincipalFromProto(p *platformv1.Principal) Principal {
	if p == nil {
		return Principal{}
	}
	scopes := make(map[string]ScopeList, len(p.PermissionScopes))
	for k, v := range p.PermissionScopes {
		if v == nil {
			continue
		}
		scopes[k] = ScopeList{
			Global:   v.Global,
			ScopeIDs: slices.Clone(v.ScopeIds),
		}
	}
	return Principal{
		UserID:           p.UserId,
		TenantID:         p.TenantId,
		UserType:         p.UserType,
		Permissions:      slices.Clone(p.Permissions),
		PermissionScopes: scopes,
	}
}

// ToProto converts an SDK Principal into a protobuf Principal.
func (p Principal) ToProto() *platformv1.Principal {
	scopes := make(map[string]*platformv1.ScopeList, len(p.PermissionScopes))
	for k, v := range p.PermissionScopes {
		scopes[k] = &platformv1.ScopeList{
			Global:   v.Global,
			ScopeIds: slices.Clone(v.ScopeIDs),
		}
	}
	return &platformv1.Principal{
		UserId:           p.UserID,
		TenantId:         p.TenantID,
		UserType:         p.UserType,
		Permissions:      slices.Clone(p.Permissions),
		PermissionScopes: scopes,
	}
}

// HasPermission returns true if the principal holds perm.
func (p Principal) HasPermission(perm string) bool {
	return slices.Contains(p.Permissions, perm)
}

// AllowedScopes returns whether perm is granted globally or for specific scope IDs.
func (p Principal) AllowedScopes(perm string) (global bool, scopeIDs []string, ok bool) {
	if !p.HasPermission(perm) {
		return false, nil, false
	}
	sl, exists := p.PermissionScopes[perm]
	if !exists {
		return true, nil, true
	}
	return sl.Global, slices.Clone(sl.ScopeIDs), true
}

// WithPrincipal attaches Principal to ctx.
func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return context.WithValue(ctx, principalCtxKey{}, p)
}

// PrincipalFromContext retrieves Principal from ctx.
func PrincipalFromContext(ctx context.Context) (Principal, bool) {
	p, ok := ctx.Value(principalCtxKey{}).(Principal)
	return p, ok
}
