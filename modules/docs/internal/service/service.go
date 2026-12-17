package service

import (
	"context"
	"errors"
	"slices"

	"github.com/cedar-policy/cedar-go"
	"github.com/project-baseplate/baseplate/sdk/go"
)

var ErrForbidden = errors.New("forbidden by module authorization policy")

// DocNodeEntity represents a loaded DocNode record for policy evaluation.
type DocNodeEntity struct {
	ID       string
	TenantID string
	ScopeID  string
	Name     string
	Cluster  string
	Status   string
	CPUPct   int32
	RAMPct   int32
	Verified bool
	Locked   bool
}

// Service encapsulates docs business rules and record-level Cedar authorization.
type Service struct {
	authz *sdk.Authorizer
}

func New(authz *sdk.Authorizer) *Service {
	return &Service{authz: authz}
}

// CanWriteNode enforces both branch-scope membership and module Cedar forbid policies.
func (s *Service) CanWriteNode(ctx context.Context, p sdk.Principal, node DocNodeEntity) error {
	global, allowedScopes, ok := p.AllowedScopes("docs.node.write")
	if !ok {
		return ErrForbidden
	}
	if !global && node.ScopeID != "" && !slices.Contains(allowedScopes, node.ScopeID) {
		return ErrForbidden
	}
	allowed := s.authz.AuthorizeRecord(
		ctx,
		p,
		"docs.node.write",
		"docs.node.write",
		"DocNode",
		node.ID,
		map[string]cedar.Value{
			"verified": cedar.Boolean(node.Verified),
			"locked":   cedar.Boolean(node.Locked),
		},
		nil,
	)
	if !allowed {
		return ErrForbidden
	}
	return nil
}
