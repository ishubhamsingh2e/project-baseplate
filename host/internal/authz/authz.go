package authz

import (
	"context"
	"fmt"
	"slices"
	"sort"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/cache"
	"github.com/project-baseplate/baseplate/sdk/go"
)

// PermissionSpec defines a dot-separated permission declared by a module or platform.
type PermissionSpec struct {
	Key         string
	Module      string
	Description string
}

// Service manages permission syncing, effective permission/scope resolution, Redis caching, and Cedar checks.
type Service struct {
	cedar *sdk.Authorizer
	cache *cache.Client
	pool  *pgxpool.Pool

	mu        sync.RWMutex
	memPerms  map[string]PermissionSpec
	memGrants map[string]map[string]sdk.ScopeList // userID -> perm -> ScopeList
}

// NewService creates an authz Service backed by Postgres + Valkey (or in-memory when pool is nil).
func NewService(pool *pgxpool.Pool, c *cache.Client) (*Service, error) {
	az, err := sdk.NewAuthorizer(nil)
	if err != nil {
		return nil, err
	}
	return &Service{
		cedar:     az,
		cache:     c,
		pool:      pool,
		memPerms:  make(map[string]PermissionSpec),
		memGrants: make(map[string]map[string]sdk.ScopeList),
	}, nil
}

// SyncPermissions upserts module permissions and retires removed ones for that module.
func (s *Service) SyncPermissions(ctx context.Context, moduleID string, perms []PermissionSpec) error {
	if s.pool == nil {
		s.mu.Lock()
		for _, p := range perms {
			p.Module = moduleID
			s.memPerms[p.Key] = p
		}
		s.mu.Unlock()
		return nil
	}

	keys := make([]string, 0, len(perms))
	for _, p := range perms {
		keys = append(keys, p.Key)
		if _, err := s.pool.Exec(ctx, `
			INSERT INTO platform.permissions (key, module, description, retired_at)
			VALUES ($1, $2, $3, NULL)
			ON CONFLICT (key) DO UPDATE SET
				module = EXCLUDED.module,
				description = EXCLUDED.description,
				retired_at = NULL`,
			p.Key, moduleID, p.Description,
		); err != nil {
			return fmt.Errorf("upsert permission %s: %w", p.Key, err)
		}
	}

	if len(keys) > 0 {
		_, err := s.pool.Exec(ctx, `
			UPDATE platform.permissions
			SET retired_at = now()
			WHERE module = $1 AND NOT (key = ANY($2)) AND retired_at IS NULL`,
			moduleID, keys,
		)
		if err != nil {
			return fmt.Errorf("retire stale permissions for %s: %w", moduleID, err)
		}
	}
	return nil
}

// GrantInMemory grants permissions to a user in memory (for unit tests / non-DB dev mode).
func (s *Service) GrantInMemory(userID string, perms map[string]sdk.ScopeList) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.memGrants[userID] = perms
}

// ResolveEffective returns the sorted permission keys and scope map for (tenantID, userID).
func (s *Service) ResolveEffective(ctx context.Context, tenantID, userID string) ([]string, map[string]sdk.ScopeList, error) {
	if s.pool != nil {
		uid, err := uuid.Parse(userID)
		if err != nil {
			return nil, nil, err
		}
		tid, err := uuid.Parse(tenantID)
		if err != nil {
			return nil, nil, err
		}

		var isSuperAdmin bool
		if err := s.pool.QueryRow(ctx, `
			SELECT is_super_admin
			FROM platform.users
			WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
			uid, tid,
		).Scan(&isSuperAdmin); err == nil && isSuperAdmin {
			rows, err := s.pool.Query(ctx, `
				SELECT key
				FROM platform.permissions
				WHERE retired_at IS NULL`)
			if err != nil {
				return nil, nil, fmt.Errorf("query superadmin permissions: %w", err)
			}
			defer rows.Close()

			scopes := make(map[string]sdk.ScopeList)
			var perms []string
			for rows.Next() {
				var key string
				if err := rows.Scan(&key); err != nil {
					return nil, nil, err
				}
				scopes[key] = sdk.ScopeList{Global: true}
				perms = append(perms, key)
			}
			if err := rows.Err(); err != nil {
				return nil, nil, err
			}
			sort.Strings(perms)
			return perms, scopes, nil
		}
	}

	cacheKey := fmt.Sprintf("perms:%s:%s", tenantID, userID)
	type cachedPayload struct {
		Perms  []string                 `json:"perms"`
		Scopes map[string]sdk.ScopeList `json:"scopes"`
	}

	if s.cache != nil {
		var hit cachedPayload
		if ok, err := s.cache.GetJSON(ctx, cacheKey, &hit); err == nil && ok {
			return hit.Perms, hit.Scopes, nil
		}
	}

	scopes := make(map[string]sdk.ScopeList)
	if s.pool == nil {
		s.mu.RLock()
		for k, v := range s.memGrants[userID] {
			scopes[k] = sdk.ScopeList{Global: v.Global, ScopeIDs: slices.Clone(v.ScopeIDs)}
		}
		s.mu.RUnlock()
	} else {
		uid, err := uuid.Parse(userID)
		if err != nil {
			return nil, nil, err
		}
		tid, err := uuid.Parse(tenantID)
		if err != nil {
			return nil, nil, err
		}
		rows, err := s.pool.Query(ctx, `
			SELECT rp.permission, ur.scope_id
			FROM platform.user_roles ur
			JOIN platform.roles r ON r.id = ur.role_id
			JOIN platform.role_permissions rp ON rp.role_id = r.id
			JOIN platform.permissions p ON p.key = rp.permission
			WHERE ur.user_id = $1 AND r.tenant_id = $2 AND p.retired_at IS NULL`,
			uid, tid,
		)
		if err != nil {
			return nil, nil, fmt.Errorf("query effective permissions: %w", err)
		}
		defer rows.Close()

		for rows.Next() {
			var perm string
			var scopeID *uuid.UUID
			if err := rows.Scan(&perm, &scopeID); err != nil {
				return nil, nil, err
			}
			sl := scopes[perm]
			if scopeID == nil {
				sl.Global = true
			} else if !slices.Contains(sl.ScopeIDs, scopeID.String()) {
				sl.ScopeIDs = append(sl.ScopeIDs, scopeID.String())
			}
			scopes[perm] = sl
		}
		if err := rows.Err(); err != nil {
			return nil, nil, err
		}
	}

	perms := make([]string, 0, len(scopes))
	for k := range scopes {
		perms = append(perms, k)
	}
	sort.Strings(perms)

	if s.cache != nil {
		_ = s.cache.SetJSON(ctx, cacheKey, cachedPayload{Perms: perms, Scopes: scopes}, 5*time.Minute)
	}
	return perms, scopes, nil
}

// InvalidateUser removes a user's cached permissions from Valkey/Redis.
func (s *Service) InvalidateUser(ctx context.Context, tenantID, userID string) error {
	if s.cache == nil {
		return nil
	}
	return s.cache.Delete(ctx, fmt.Sprintf("perms:%s:%s", tenantID, userID))
}

// AllowOperation checks whether principal holds every permission in requiredPerms using Cedar.
func (s *Service) AllowOperation(ctx context.Context, p sdk.Principal, requiredPerms []string) bool {
	for _, perm := range requiredPerms {
		if !s.cedar.AllowOperation(ctx, p, perm) {
			return false
		}
	}
	return true
}
