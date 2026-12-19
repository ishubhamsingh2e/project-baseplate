package auth

import (
	"context"
	"crypto/subtle"
	_ "embed"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/handler/transport"
	"github.com/google/uuid"
	authgraph "github.com/project-baseplate/baseplate/host/internal/auth/graph"
	"github.com/project-baseplate/baseplate/host/internal/auth/graph/generated"
	"github.com/project-baseplate/baseplate/host/internal/auth/graph/model"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

//go:embed graph/schema.graphqls
var authSchemaSDL string

type httpContextKey struct{}

type httpPair struct {
	w http.ResponseWriter
	r *http.Request
}

// SchemaSDL returns the GraphQL SDL for the auth endpoint.
func SchemaSDL() string {
	return authSchemaSDL
}

// GraphQLHandler returns an HTTP handler serving POST /graphql/auth.
// Caller must wrap with SessionMiddleware; RequireAuth must NOT wrap this handler
// because login, verifyMfa, and me must be callable before authentication.
func (s *Service) GraphQLHandler() http.Handler {
	srv := handler.New(generated.NewExecutableSchema(generated.Config{
		Resolvers: &authgraph.Resolver{Backend: s},
	}))
	srv.AddTransport(transport.POST{})

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := context.WithValue(r.Context(), httpContextKey{}, httpPair{w: w, r: r})
		srv.ServeHTTP(w, r.WithContext(ctx))
	})
}

func httpFromContext(ctx context.Context) (http.ResponseWriter, *http.Request) {
	if p, ok := ctx.Value(httpContextKey{}).(httpPair); ok {
		return p.w, p.r
	}
	return nil, nil
}

func (s *Service) toGraphUser(ctx context.Context, u UserRecord) *model.AuthUser {
	p := s.buildPrincipal(ctx, u, nil)
	perms := p.Permissions
	if perms == nil {
		perms = []string{}
	}
	status := u.PresenceStatus
	if status == "" {
		status = "online"
	}
	return &model.AuthUser{
		ID:             u.ID.String(),
		TenantID:       u.TenantID.String(),
		Email:          u.Email,
		DisplayName:    u.DisplayName,
		AvatarURL:      u.AvatarURL,
		PresenceStatus: status,
		TotpEnabled:    u.TOTPEnabled,
		RequireMfa:     s.isMFARequired(ctx, u.TenantID),
		UserType:       u.UserType,
		Permissions:    perms,
	}
}

func (s *Service) completeLoginPayload(ctx context.Context, w http.ResponseWriter, u UserRecord) (*model.AuthSessionPayload, error) {
	if err := s.Sessions.RenewToken(ctx); err != nil {
		return nil, gqlerror.Errorf("session error")
	}
	csrf := randomHex(32)
	s.Sessions.Remove(ctx, sessionKeyPendingID)
	s.Sessions.Put(ctx, sessionKeyUserID, u.ID.String())
	s.Sessions.Put(ctx, sessionKeyTenantID, u.TenantID.String())
	s.Sessions.Put(ctx, sessionKeyUserType, u.UserType)
	s.Sessions.Put(ctx, sessionKeyEmail, u.Email)
	s.Sessions.Put(ctx, sessionKeyCSRF, csrf)
	if w != nil {
		setCSRFCookie(w, csrf)
	}
	return &model.AuthSessionPayload{
		Authenticated: true,
		MfaRequired:   false,
		Factors:       []string{},
		CsrfToken:     &csrf,
		User:          s.toGraphUser(ctx, u),
	}, nil
}

// Me implements authgraph.Backend.
func (s *Service) Me(ctx context.Context) (*model.AuthSessionPayload, error) {
	w, r := httpFromContext(ctx)
	uidStr := s.Sessions.GetString(ctx, sessionKeyUserID)
	if uidStr == "" {
		return &model.AuthSessionPayload{Authenticated: false, Factors: []string{}}, nil
	}
	uid, err := uuid.Parse(uidStr)
	if err != nil {
		return &model.AuthSessionPayload{Authenticated: false, Factors: []string{}}, nil
	}
	u, err := s.Store.FindByID(ctx, uid)
	if err != nil || !u.IsActive {
		_ = s.Sessions.Destroy(ctx)
		if w != nil {
			clearCSRFCookie(w)
		}
		return &model.AuthSessionPayload{Authenticated: false, Factors: []string{}}, nil
	}
	csrf := s.Sessions.GetString(ctx, sessionKeyCSRF)
	if csrf != "" && w != nil && r != nil {
		if c, err := r.Cookie(CSRFCookieName); err != nil || c.Value != csrf {
			setCSRFCookie(w, csrf)
		}
	}
	return &model.AuthSessionPayload{
		Authenticated: true,
		MfaRequired:   false,
		Factors:       []string{},
		CsrfToken:     &csrf,
		User:          s.toGraphUser(ctx, u),
	}, nil
}

// Login implements authgraph.Backend.
func (s *Service) Login(ctx context.Context, email, password string) (*model.AuthSessionPayload, error) {
	if !s.enabledMM["password"] {
		return nil, gqlerror.Errorf("login method disabled")
	}
	w, _ := httpFromContext(ctx)
	u, err := s.Store.FindByEmail(ctx, strings.TrimSpace(strings.ToLower(email)))
	if err != nil || !u.IsActive {
		return nil, &gqlerror.Error{
			Message:    "invalid credentials",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	ok, err := VerifyPassword(password, u.PasswordHash)
	if err != nil || !ok {
		return nil, &gqlerror.Error{
			Message:    "invalid credentials",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	if u.TOTPEnabled {
		_ = s.Sessions.RenewToken(ctx)
		s.Sessions.Put(ctx, sessionKeyPendingID, u.ID.String())
		return &model.AuthSessionPayload{
			Authenticated: false,
			MfaRequired:   true,
			Factors:       []string{"totp"},
		}, nil
	}
	return s.completeLoginPayload(ctx, w, u)
}

// VerifyMFA implements authgraph.Backend.
func (s *Service) VerifyMFA(ctx context.Context, factor, code string) (*model.AuthSessionPayload, error) {
	w, _ := httpFromContext(ctx)
	pending := s.Sessions.GetString(ctx, sessionKeyPendingID)
	if pending == "" {
		return nil, gqlerror.Errorf("no pending mfa challenge")
	}
	f, ok := s.factors[factor]
	if !ok {
		return nil, gqlerror.Errorf("unknown factor")
	}
	uid, err := uuid.Parse(pending)
	if err != nil {
		return nil, gqlerror.Errorf("invalid pending user")
	}
	rawInput, _ := json.Marshal(map[string]string{"code": code})
	if err := f.Verify(ctx, uid, rawInput); err != nil {
		return nil, &gqlerror.Error{
			Message:    "invalid second factor",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	u, err := s.Store.FindByID(ctx, uid)
	if err != nil {
		return nil, &gqlerror.Error{
			Message:    "user not found",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	return s.completeLoginPayload(ctx, w, u)
}

// RefreshSession implements authgraph.Backend.
func (s *Service) RefreshSession(ctx context.Context) (*model.AuthSessionPayload, error) {
	w, r := httpFromContext(ctx)
	uidStr := s.Sessions.GetString(ctx, sessionKeyUserID)
	if uidStr == "" {
		if w != nil {
			clearCSRFCookie(w)
		}
		return nil, &gqlerror.Error{
			Message:    "authentication required",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	expectedCSRF := s.Sessions.GetString(ctx, sessionKeyCSRF)
	gotCSRF := ""
	if r != nil {
		gotCSRF = r.Header.Get(CSRFHeaderName)
	}
	if expectedCSRF == "" || subtle.ConstantTimeCompare([]byte(expectedCSRF), []byte(gotCSRF)) != 1 {
		return nil, &gqlerror.Error{
			Message:    "invalid or missing CSRF token",
			Extensions: map[string]any{"code": "FORBIDDEN"},
		}
	}
	uid, err := uuid.Parse(uidStr)
	if err != nil {
		_ = s.Sessions.Destroy(ctx)
		if w != nil {
			clearCSRFCookie(w)
		}
		return nil, &gqlerror.Error{
			Message:    "invalid session",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}
	u, err := s.Store.FindByID(ctx, uid)
	if err != nil || !u.IsActive {
		_ = s.Sessions.Destroy(ctx)
		if w != nil {
			clearCSRFCookie(w)
		}
		return nil, &gqlerror.Error{
			Message:    "account inactive",
			Extensions: map[string]any{"code": "UNAUTHENTICATED"},
		}
	}

	s.Sessions.Put(ctx, "last_refreshed_at", time.Now().Unix())
	if w != nil {
		setCSRFCookie(w, expectedCSRF)
	}
	return &model.AuthSessionPayload{
		Authenticated: true,
		MfaRequired:   false,
		Factors:       []string{},
		CsrfToken:     &expectedCSRF,
		User:          s.toGraphUser(ctx, u),
	}, nil
}

// Logout implements authgraph.Backend.
func (s *Service) Logout(ctx context.Context) (*model.LogoutPayload, error) {
	w, _ := httpFromContext(ctx)
	_ = s.Sessions.Destroy(ctx)
	if w != nil {
		clearCSRFCookie(w)
	}
	return &model.LogoutPayload{Ok: true}, nil
}
