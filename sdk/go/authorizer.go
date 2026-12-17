package sdk

import (
	"context"
	"fmt"
	"io/fs"
	"sort"
	"strings"

	"github.com/cedar-policy/cedar-go"
)

const basePermitPolicy = `
permit (principal, action, resource)
when { principal.permissions.contains(context.permission) };
`

// Authorizer evaluates RBAC permissions (fixed permit) and module Cedar forbid policies.
type Authorizer struct {
	policies *cedar.PolicySet
}

// NewAuthorizer builds an Authorizer with the fixed permit rule plus any .cedar files
// found in policiesFS (e.g. embedded policies/*.cedar). Pass nil for host-only operation checks.
func NewAuthorizer(policiesFS fs.FS) (*Authorizer, error) {
	ps := cedar.NewPolicySet()

	baseSet, err := cedar.NewPolicySetFromBytes("base-permit.cedar", []byte(basePermitPolicy))
	if err != nil {
		return nil, fmt.Errorf("parse base permit policy: %w", err)
	}
	for id, pol := range baseSet.Map() {
		ps.Add("base:"+id, pol)
	}

	if policiesFS != nil {
		var files []string
		err := fs.WalkDir(policiesFS, ".", func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if !d.IsDir() && strings.HasSuffix(d.Name(), ".cedar") {
				files = append(files, path)
			}
			return nil
		})
		if err != nil {
			return nil, fmt.Errorf("walk cedar policies: %w", err)
		}
		sort.Strings(files)
		for _, f := range files {
			raw, err := fs.ReadFile(policiesFS, f)
			if err != nil {
				return nil, fmt.Errorf("read cedar policy %s: %w", f, err)
			}
			subSet, err := cedar.NewPolicySetFromBytes(f, raw)
			if err != nil {
				return nil, fmt.Errorf("parse cedar policy %s: %w", f, err)
			}
			for id, pol := range subSet.Map() {
				ps.Add(cedar.PolicyID(f+":"+string(id)), pol)
			}
		}
	}

	return &Authorizer{policies: ps}, nil
}

// AllowOperation checks whether principal holds permission via Cedar's fixed permit rule
// (plus any loaded forbid rules that do not require record attributes).
func (a *Authorizer) AllowOperation(_ context.Context, p Principal, perm string) bool {
	if a == nil || a.policies == nil || perm == "" {
		return false
	}
	return a.eval(p, perm, "Operation", "Operation", "global", nil, nil)
}

// AuthorizeRecord evaluates Cedar permit + module forbid policies against a loaded record.
func (a *Authorizer) AuthorizeRecord(
	_ context.Context,
	p Principal,
	perm string,
	action string,
	resourceType string,
	resourceID string,
	resourceAttrs map[string]cedar.Value,
	extraContext map[string]cedar.Value,
) bool {
	if a == nil || a.policies == nil || perm == "" {
		return false
	}
	if action == "" {
		action = perm
	}
	if resourceType == "" {
		resourceType = "Record"
	}
	if resourceID == "" {
		resourceID = "unknown"
	}
	return a.eval(p, perm, action, resourceType, resourceID, resourceAttrs, extraContext)
}

func (a *Authorizer) eval(
	p Principal,
	perm string,
	action string,
	resourceType string,
	resourceID string,
	resourceAttrs map[string]cedar.Value,
	extraContext map[string]cedar.Value,
) bool {
	permVals := make([]cedar.Value, 0, len(p.Permissions))
	for _, s := range p.Permissions {
		permVals = append(permVals, cedar.String(s))
	}

	scopeMap := make(cedar.RecordMap, len(p.PermissionScopes))
	for k, sl := range p.PermissionScopes {
		ids := make([]cedar.Value, 0, len(sl.ScopeIDs))
		for _, id := range sl.ScopeIDs {
			ids = append(ids, cedar.String(id))
		}
		scopeMap[cedar.String(k)] = cedar.NewRecord(cedar.RecordMap{
			"global":    cedar.Boolean(sl.Global),
			"scope_ids": cedar.NewSet(ids...),
		})
	}

	principalUID := cedar.NewEntityUID("User", cedar.String(p.UserID))
	actionUID := cedar.NewEntityUID("Action", cedar.String(action))
	resourceUID := cedar.NewEntityUID(cedar.EntityType(resourceType), cedar.String(resourceID))

	entities := cedar.EntityMap{
		principalUID: {
			UID: principalUID,
			Attributes: cedar.NewRecord(cedar.RecordMap{
				"user_id":           cedar.String(p.UserID),
				"tenant_id":         cedar.String(p.TenantID),
				"user_type":         cedar.String(p.UserType),
				"permissions":       cedar.NewSet(permVals...),
				"permission_scopes": cedar.NewRecord(scopeMap),
			}),
		},
		resourceUID: {
			UID:        resourceUID,
			Attributes: cedar.NewRecord(cedar.RecordMap(convertAttrMap(resourceAttrs))),
		},
	}

	ctxMap := cedar.RecordMap{
		"permission": cedar.String(perm),
		"tenant_id":  cedar.String(p.TenantID),
	}
	for k, v := range extraContext {
		ctxMap[cedar.String(k)] = v
	}

	req := cedar.Request{
		Principal: principalUID,
		Action:    actionUID,
		Resource:  resourceUID,
		Context:   cedar.NewRecord(ctxMap),
	}

	decision, _ := cedar.Authorize(a.policies, entities, req)
	return decision == cedar.Allow
}

func convertAttrMap(in map[string]cedar.Value) map[cedar.String]cedar.Value {
	if len(in) == 0 {
		return nil
	}
	out := make(map[cedar.String]cedar.Value, len(in))
	for k, v := range in {
		out[cedar.String(k)] = v
	}
	return out
}
