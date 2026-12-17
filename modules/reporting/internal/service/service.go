package service

import (
	"context"
	"fmt"
	"slices"

	"github.com/project-baseplate/baseplate/sdk/go"
)

// Service enforces Cedar authorization for the reporting module.
type Service struct {
	authz *sdk.Authorizer
}

func New(authz *sdk.Authorizer) *Service {
	return &Service{authz: authz}
}

func (s *Service) Authorize(ctx context.Context, permission, _ string) (sdk.Principal, error) {
	p, ok := sdk.PrincipalFromContext(ctx)
	if !ok {
		return sdk.Principal{}, fmt.Errorf("unauthorized: missing principal")
	}
	if !slices.Contains(p.Permissions, permission) {
		return sdk.Principal{}, fmt.Errorf("forbidden: missing permission %s", permission)
	}
	if s.authz != nil && !s.authz.AllowOperation(ctx, p, permission) {
		return sdk.Principal{}, fmt.Errorf("forbidden: denied by policy for %s", permission)
	}
	return p, nil
}
