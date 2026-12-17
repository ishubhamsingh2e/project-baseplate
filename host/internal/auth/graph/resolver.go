package graph

import (
	"context"

	"github.com/project-baseplate/baseplate/host/internal/auth/graph/model"
)

type Backend interface {
	Me(ctx context.Context) (*model.AuthSessionPayload, error)
	Login(ctx context.Context, email, password string) (*model.AuthSessionPayload, error)
	VerifyMFA(ctx context.Context, factor, code string) (*model.AuthSessionPayload, error)
	RefreshSession(ctx context.Context) (*model.AuthSessionPayload, error)
	Logout(ctx context.Context) (*model.LogoutPayload, error)
}

type Resolver struct {
	Backend Backend
}
