package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/alexedwards/argon2id"
	"github.com/alexedwards/scs/v2"
	"github.com/alexedwards/scs/v2/memstore"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/pquerna/otp/totp"
	"github.com/project-baseplate/baseplate/host/internal/platform/files"
	"github.com/project-baseplate/baseplate/sdk/go"
)

const (
	sessionKeyUserID    = "user_id"
	sessionKeyTenantID  = "tenant_id"
	sessionKeyUserType  = "user_type"
	sessionKeyEmail     = "email"
	sessionKeyCSRF      = "csrf_token"
	sessionKeyPendingID = "pending_mfa_user_id"
	CSRFCookieName      = "bp_csrf"
	CSRFHeaderName      = "X-CSRF-Token"
)

type principalKey struct{}

// LoginMethod represents a pluggable authentication provider (password, oidc, passkey, ldap).
type LoginMethod interface {
	Key() string
	Routes(r chi.Router)
}

// Factor represents a second-factor verification mechanism (totp, webauthn, recovery).
type Factor interface {
	Key() string
	Enrolled(ctx context.Context, userID uuid.UUID) (bool, error)
	Verify(ctx context.Context, userID uuid.UUID, input json.RawMessage) error
}

// UserRecord represents an authenticated user account.
type UserRecord struct {
	ID             uuid.UUID
	TenantID       uuid.UUID
	UserType       string
	Email          string
	DisplayName    string
	AvatarURL      string
	PresenceStatus string
	PasswordHash   string
	TOTPSecret     string
	TOTPEnabled    bool
	IsSuperAdmin   bool
	IsActive       bool
}

// ProfileStore is an optional extension of UserStore for self-service profile updates.
type ProfileStore interface {
	UpdateProfile(ctx context.Context, userID uuid.UUID, displayName, presenceStatus string) error
	UpdateAvatar(ctx context.Context, userID uuid.UUID, avatarURL string) error
	UpdateEmail(ctx context.Context, userID, tenantID uuid.UUID, newEmail string) error
	UpdatePassword(ctx context.Context, userID uuid.UUID, passwordHash string) error
}

// NormalizePresenceStatus validates and normalizes user presence status.
func NormalizePresenceStatus(raw string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", "online":
		return "online", true
	case "busy":
		return "busy", true
	case "away":
		return "away", true
	case "offline":
		return "offline", true
	case "dnd", "do_not_disturb", "do-not-disturb":
		return "dnd", true
	default:
		return "", false
	}
}

// UserStore abstracts user lookup & credential persistence (Postgres or in-memory for tests).
type UserStore interface {
	FindByEmail(ctx context.Context, email string) (UserRecord, error)
	FindByID(ctx context.Context, id uuid.UUID) (UserRecord, error)
	CreateUser(ctx context.Context, u UserRecord) error
	LookupAPIKey(ctx context.Context, rawKeyHash string) (UserRecord, []string, error)
}

var (
	ErrUserNotFound = errors.New("user not found")
	ErrUnauthorized = errors.New("unauthorized")
	ErrEmailInUse   = errors.New("email is already in use")
)

// HashPassword hashes a plaintext password with Argon2id.
func HashPassword(plain string) (string, error) {
	return argon2id.CreateHash(plain, argon2id.DefaultParams)
}

// VerifyPassword verifies a plaintext password against an Argon2id hash.
func VerifyPassword(plain, hash string) (bool, error) {
	return argon2id.ComparePasswordAndHash(plain, hash)
}

// PermissionResolver resolves effective permissions and scope map for a user.
type PermissionResolver func(ctx context.Context, tenantID, userID string) ([]string, map[string]sdk.ScopeList, error)

// Service coordinates scs cookie sessions, CSRF protection, LoginMethods, Factors, and API keys.
type Service struct {
	Sessions  *scs.SessionManager
	Store     UserStore
	Resolve   PermissionResolver
	pool      *pgxpool.Pool
	files     files.Storage
	masterKey string
	methods   map[string]LoginMethod
	factors   map[string]Factor
	enabledMM map[string]bool
}

// NewService constructs an auth Service with scs session management.
func NewService(store UserStore, scsStore scs.Store, resolve PermissionResolver) *Service {
	sm := scs.New()
	if scsStore != nil {
		sm.Store = scsStore
	} else {
		sm.Store = memstore.New()
	}
	sm.Lifetime = 12 * time.Hour
	sm.IdleTimeout = 30 * time.Minute
	sm.Cookie.Name = "bp_session"
	sm.Cookie.HttpOnly = true
	sm.Cookie.SameSite = http.SameSiteLaxMode
	sm.Cookie.Path = "/"

	svc := &Service{
		Sessions:  sm,
		Store:     store,
		Resolve:   resolve,
		methods:   make(map[string]LoginMethod),
		factors:   make(map[string]Factor),
		enabledMM: map[string]bool{"password": true},
	}
	svc.RegisterLoginMethod(&passwordMethod{svc: svc})
	svc.RegisterFactor(&totpFactor{store: store})
	return svc
}

func (s *Service) RegisterLoginMethod(m LoginMethod) { s.methods[m.Key()] = m }
func (s *Service) RegisterFactor(f Factor)           { s.factors[f.Key()] = f }
func (s *Service) SetMethodEnabled(key string, ok bool) {
	s.enabledMM[key] = ok
}

func (s *Service) SetFiles(store files.Storage) {
	s.files = store
}

// Routes mounts /api/auth/* routes on r.
func (s *Service) Routes(r chi.Router) {
	r.Post("/logout", s.handleLogout)
	r.Get("/me", s.handleMe)
	r.Post("/refresh", s.handleRefresh)
	r.Post("/mfa/verify", s.handleMFAVerify)
	s.registerMFASSORoutes(r)
	s.registerProfileRoutes(r)
	for key, m := range s.methods {
		k := key
		method := m
		r.Route("/"+k, func(sub chi.Router) {
			sub.Use(func(next http.Handler) http.Handler {
				return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
					if !s.enabledMM[k] {
						http.Error(w, "login method disabled", http.StatusForbidden)
						return
					}
					next.ServeHTTP(w, req)
				})
			})
			method.Routes(sub)
		})
	}
}

// SessionMiddleware wraps scs LoadAndSave.
func (s *Service) SessionMiddleware(next http.Handler) http.Handler {
	return s.Sessions.LoadAndSave(next)
}

// RequireAuth authenticates requests via scs cookie session (+ CSRF check on unsafe methods)
// or Bearer API key, attaching sdk.Principal to the request context.
func (s *Service) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if authz := r.Header.Get("Authorization"); strings.HasPrefix(authz, "Bearer ") {
			token := strings.TrimSpace(strings.TrimPrefix(authz, "Bearer "))
			sum := sha256.Sum256([]byte(token))
			u, scopes, err := s.Store.LookupAPIKey(r.Context(), hex.EncodeToString(sum[:]))
			if err != nil || !u.IsActive {
				http.Error(w, "invalid api key", http.StatusUnauthorized)
				return
			}
			p := s.buildPrincipal(r.Context(), u, scopes)
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), principalKey{}, p)))
			return
		}

		userID := s.Sessions.GetString(r.Context(), sessionKeyUserID)
		if userID == "" {
			http.Error(w, "authentication required", http.StatusUnauthorized)
			return
		}

		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodOptions {
			expected := s.Sessions.GetString(r.Context(), sessionKeyCSRF)
			got := r.Header.Get(CSRFHeaderName)
			if expected == "" || subtle.ConstantTimeCompare([]byte(expected), []byte(got)) != 1 {
				http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
				return
			}
		}

		uid, err := uuid.Parse(userID)
		if err != nil {
			http.Error(w, "invalid session", http.StatusUnauthorized)
			return
		}
		u, err := s.Store.FindByID(r.Context(), uid)
		if err != nil || !u.IsActive {
			http.Error(w, "account inactive", http.StatusUnauthorized)
			return
		}
		p := s.buildPrincipal(r.Context(), u, nil)
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), principalKey{}, p)))
	})
}

func (s *Service) buildPrincipal(ctx context.Context, u UserRecord, keyScopes []string) sdk.Principal {
	var perms []string
	var scopeMap map[string]sdk.ScopeList
	if s.Resolve != nil {
		var err error
		perms, scopeMap, err = s.Resolve(ctx, u.TenantID.String(), u.ID.String())
		if err != nil {
			slog.ErrorContext(ctx, "auth: failed to resolve permissions", "tenant_id", u.TenantID, "user_id", u.ID, "err", err)
		}
	}
	if len(keyScopes) > 0 {
		allowed := make(map[string]bool, len(keyScopes))
		for _, k := range keyScopes {
			allowed[k] = true
		}
		var filtered []string
		for _, p := range perms {
			if allowed[p] {
				filtered = append(filtered, p)
			}
		}
		perms = filtered
	}
	return sdk.Principal{
		UserID:           u.ID.String(),
		TenantID:         u.TenantID.String(),
		UserType:         u.UserType,
		Permissions:      perms,
		PermissionScopes: scopeMap,
	}
}

// PrincipalFromRequest extracts the authenticated sdk.Principal from ctx.
func PrincipalFromRequest(ctx context.Context) (sdk.Principal, bool) {
	p, ok := ctx.Value(principalKey{}).(sdk.Principal)
	return p, ok
}

func setCSRFCookie(w http.ResponseWriter, csrf string) {
	http.SetCookie(w, &http.Cookie{
		Name:     CSRFCookieName,
		Value:    csrf,
		Path:     "/",
		HttpOnly: false,
		SameSite: http.SameSiteLaxMode,
	})
}

func clearCSRFCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     CSRFCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: false,
		SameSite: http.SameSiteLaxMode,
	})
}

func (s *Service) completeLogin(w http.ResponseWriter, r *http.Request, u UserRecord) {
	if err := s.Sessions.RenewToken(r.Context()); err != nil {
		http.Error(w, "session error", http.StatusInternalServerError)
		return
	}
	csrf := randomHex(32)
	s.Sessions.Remove(r.Context(), sessionKeyPendingID)
	s.Sessions.Put(r.Context(), sessionKeyUserID, u.ID.String())
	s.Sessions.Put(r.Context(), sessionKeyTenantID, u.TenantID.String())
	s.Sessions.Put(r.Context(), sessionKeyUserType, u.UserType)
	s.Sessions.Put(r.Context(), sessionKeyEmail, u.Email)
	s.Sessions.Put(r.Context(), sessionKeyCSRF, csrf)

	setCSRFCookie(w, csrf)

	p := s.buildPrincipal(r.Context(), u, nil)
	status := u.PresenceStatus
	if status == "" {
		status = "online"
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"authenticated": true,
		"csrfToken":     csrf,
		"user": map[string]any{
			"id":             u.ID.String(),
			"tenantId":       u.TenantID.String(),
			"email":          u.Email,
			"displayName":    u.DisplayName,
			"avatarUrl":      u.AvatarURL,
			"presenceStatus": status,
			"totpEnabled":    u.TOTPEnabled,
			"requireMfa":     s.isMFARequired(r.Context(), u.TenantID),
			"userType":       u.UserType,
			"permissions":    p.Permissions,
		},
	})
}

func (s *Service) handleLogout(w http.ResponseWriter, r *http.Request) {
	_ = s.Sessions.Destroy(r.Context())
	clearCSRFCookie(w)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Service) handleMe(w http.ResponseWriter, r *http.Request) {
	uidStr := s.Sessions.GetString(r.Context(), sessionKeyUserID)
	if uidStr == "" {
		writeJSON(w, http.StatusOK, map[string]any{"authenticated": false})
		return
	}
	uid, err := uuid.Parse(uidStr)
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"authenticated": false})
		return
	}
	u, err := s.Store.FindByID(r.Context(), uid)
	if err != nil || !u.IsActive {
		_ = s.Sessions.Destroy(r.Context())
		clearCSRFCookie(w)
		writeJSON(w, http.StatusOK, map[string]any{"authenticated": false})
		return
	}
	csrf := s.Sessions.GetString(r.Context(), sessionKeyCSRF)
	if csrf != "" {
		if c, err := r.Cookie(CSRFCookieName); err != nil || c.Value != csrf {
			setCSRFCookie(w, csrf)
		}
	}
	p := s.buildPrincipal(r.Context(), u, nil)
	status := u.PresenceStatus
	if status == "" {
		status = "online"
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"authenticated": true,
		"csrfToken":     csrf,
		"user": map[string]any{
			"id":             u.ID.String(),
			"tenantId":       u.TenantID.String(),
			"email":          u.Email,
			"displayName":    u.DisplayName,
			"avatarUrl":      u.AvatarURL,
			"presenceStatus": status,
			"totpEnabled":    u.TOTPEnabled,
			"requireMfa":     s.isMFARequired(r.Context(), u.TenantID),
			"userType":       u.UserType,
			"permissions":    p.Permissions,
		},
	})
}

func (s *Service) handleRefresh(w http.ResponseWriter, r *http.Request) {
	uidStr := s.Sessions.GetString(r.Context(), sessionKeyUserID)
	if uidStr == "" {
		clearCSRFCookie(w)
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	expectedCSRF := s.Sessions.GetString(r.Context(), sessionKeyCSRF)
	gotCSRF := r.Header.Get(CSRFHeaderName)
	if expectedCSRF == "" || subtle.ConstantTimeCompare([]byte(expectedCSRF), []byte(gotCSRF)) != 1 {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	uid, err := uuid.Parse(uidStr)
	if err != nil {
		_ = s.Sessions.Destroy(r.Context())
		clearCSRFCookie(w)
		http.Error(w, "invalid session", http.StatusUnauthorized)
		return
	}
	u, err := s.Store.FindByID(r.Context(), uid)
	if err != nil || !u.IsActive {
		_ = s.Sessions.Destroy(r.Context())
		clearCSRFCookie(w)
		http.Error(w, "account inactive", http.StatusUnauthorized)
		return
	}

	// Touch the session so scs persists the extended idle deadline and renews the cookie.
	s.Sessions.Put(r.Context(), "last_refreshed_at", time.Now().Unix())
	setCSRFCookie(w, expectedCSRF)

	p := s.buildPrincipal(r.Context(), u, nil)
	writeJSON(w, http.StatusOK, map[string]any{
		"authenticated": true,
		"csrfToken":     expectedCSRF,
		"user": map[string]any{
			"id":          u.ID.String(),
			"tenantId":    u.TenantID.String(),
			"email":       u.Email,
			"userType":    u.UserType,
			"permissions": p.Permissions,
		},
	})
}

func (s *Service) handleMFAVerify(w http.ResponseWriter, r *http.Request) {
	pending := s.Sessions.GetString(r.Context(), sessionKeyPendingID)
	if pending == "" {
		http.Error(w, "no pending mfa challenge", http.StatusBadRequest)
		return
	}
	var body struct {
		Factor string          `json:"factor"`
		Input  json.RawMessage `json:"input"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}
	f, ok := s.factors[body.Factor]
	if !ok {
		http.Error(w, "unknown factor", http.StatusBadRequest)
		return
	}
	uid, err := uuid.Parse(pending)
	if err != nil {
		http.Error(w, "invalid pending user", http.StatusBadRequest)
		return
	}
	if err := f.Verify(r.Context(), uid, body.Input); err != nil {
		http.Error(w, "invalid second factor", http.StatusUnauthorized)
		return
	}
	u, err := s.Store.FindByID(r.Context(), uid)
	if err != nil {
		http.Error(w, "user not found", http.StatusUnauthorized)
		return
	}
	s.completeLogin(w, r, u)
}

type passwordMethod struct{ svc *Service }

func (m *passwordMethod) Key() string { return "password" }
func (m *passwordMethod) Routes(r chi.Router) {
	r.Post("/login", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Email    string `json:"email"`
			Password string `json:"password"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, "invalid payload", http.StatusBadRequest)
			return
		}
		u, err := m.svc.Store.FindByEmail(r.Context(), strings.TrimSpace(strings.ToLower(body.Email)))
		if err != nil || !u.IsActive {
			http.Error(w, "invalid credentials", http.StatusUnauthorized)
			return
		}
		ok, err := VerifyPassword(body.Password, u.PasswordHash)
		if err != nil || !ok {
			http.Error(w, "invalid credentials", http.StatusUnauthorized)
			return
		}
		if u.TOTPEnabled {
			_ = m.svc.Sessions.RenewToken(r.Context())
			m.svc.Sessions.Put(r.Context(), sessionKeyPendingID, u.ID.String())
			writeJSON(w, http.StatusOK, map[string]any{
				"authenticated": false,
				"mfaRequired":   true,
				"factors":       []string{"totp"},
			})
			return
		}
		m.svc.completeLogin(w, r, u)
	})
}

type totpFactor struct{ store UserStore }

func (t *totpFactor) Key() string { return "totp" }
func (t *totpFactor) Enrolled(ctx context.Context, userID uuid.UUID) (bool, error) {
	u, err := t.store.FindByID(ctx, userID)
	if err != nil {
		return false, err
	}
	return u.TOTPEnabled && u.TOTPSecret != "", nil
}
func (t *totpFactor) Verify(ctx context.Context, userID uuid.UUID, input json.RawMessage) error {
	var body struct {
		Code string `json:"code"`
	}
	if err := json.Unmarshal(input, &body); err != nil {
		return err
	}
	u, err := t.store.FindByID(ctx, userID)
	if err != nil {
		return err
	}
	if !totp.Validate(strings.TrimSpace(body.Code), u.TOTPSecret) {
		return ErrUnauthorized
	}
	return nil
}

// InMemoryUserStore provides a thread-safe UserStore for tests and dev mode without Postgres.
type InMemoryUserStore struct {
	mu      sync.RWMutex
	users   map[uuid.UUID]UserRecord
	byEmail map[string]uuid.UUID
	apiKeys map[string]struct {
		userID uuid.UUID
		scopes []string
	}
}

func NewInMemoryUserStore() *InMemoryUserStore {
	return &InMemoryUserStore{
		users:   make(map[uuid.UUID]UserRecord),
		byEmail: make(map[string]uuid.UUID),
		apiKeys: make(map[string]struct {
			userID uuid.UUID
			scopes []string
		}),
	}
}

func (s *InMemoryUserStore) CreateUser(_ context.Context, u UserRecord) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	email := strings.ToLower(strings.TrimSpace(u.Email))
	u.Email = email
	s.users[u.ID] = u
	s.byEmail[email] = u.ID
	return nil
}

func (s *InMemoryUserStore) FindByEmail(_ context.Context, email string) (UserRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	id, ok := s.byEmail[strings.ToLower(strings.TrimSpace(email))]
	if !ok {
		return UserRecord{}, ErrUserNotFound
	}
	return s.users[id], nil
}

func (s *InMemoryUserStore) FindByID(_ context.Context, id uuid.UUID) (UserRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	u, ok := s.users[id]
	if !ok {
		return UserRecord{}, ErrUserNotFound
	}
	return u, nil
}

func (s *InMemoryUserStore) SetTOTP(_ context.Context, userID uuid.UUID, secret string, enabled bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.users[userID]
	if !ok {
		return ErrUserNotFound
	}
	u.TOTPSecret = secret
	u.TOTPEnabled = enabled
	s.users[userID] = u
	return nil
}

func (s *InMemoryUserStore) UpdateProfile(_ context.Context, userID uuid.UUID, displayName, presenceStatus string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.users[userID]
	if !ok {
		return ErrUserNotFound
	}
	if displayName != "" {
		u.DisplayName = displayName
	}
	if presenceStatus != "" {
		u.PresenceStatus = presenceStatus
	}
	s.users[userID] = u
	return nil
}

func (s *InMemoryUserStore) UpdateAvatar(_ context.Context, userID uuid.UUID, avatarURL string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.users[userID]
	if !ok {
		return ErrUserNotFound
	}
	u.AvatarURL = avatarURL
	s.users[userID] = u
	return nil
}

func (s *InMemoryUserStore) UpdateEmail(_ context.Context, userID, tenantID uuid.UUID, newEmail string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.users[userID]
	if !ok {
		return ErrUserNotFound
	}
	norm := strings.ToLower(strings.TrimSpace(newEmail))
	if existingID, exists := s.byEmail[norm]; exists && existingID != userID {
		return ErrEmailInUse
	}
	delete(s.byEmail, strings.ToLower(strings.TrimSpace(u.Email)))
	u.Email = norm
	s.users[userID] = u
	s.byEmail[norm] = userID
	return nil
}

func (s *InMemoryUserStore) UpdatePassword(_ context.Context, userID uuid.UUID, passwordHash string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.users[userID]
	if !ok {
		return ErrUserNotFound
	}
	u.PasswordHash = passwordHash
	s.users[userID] = u
	return nil
}

func (s *InMemoryUserStore) RegisterAPIKey(rawKey string, userID uuid.UUID, scopes []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	sum := sha256.Sum256([]byte(rawKey))
	s.apiKeys[hex.EncodeToString(sum[:])] = struct {
		userID uuid.UUID
		scopes []string
	}{userID: userID, scopes: scopes}
}

func (s *InMemoryUserStore) LookupAPIKey(_ context.Context, rawKeyHash string) (UserRecord, []string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	entry, ok := s.apiKeys[rawKeyHash]
	if !ok {
		return UserRecord{}, nil, ErrUnauthorized
	}
	u, ok := s.users[entry.userID]
	if !ok {
		return UserRecord{}, nil, ErrUserNotFound
	}
	return u, entry.scopes, nil
}

// PGUserStore implements UserStore backed by PostgreSQL platform.users and platform.api_keys.
type PGUserStore struct {
	pool *pgxpool.Pool
}

func NewPGUserStore(pool *pgxpool.Pool) *PGUserStore { return &PGUserStore{pool: pool} }

func (s *PGUserStore) FindByEmail(ctx context.Context, email string) (UserRecord, error) {
	var u UserRecord
	var totpSecret *string
	err := s.pool.QueryRow(ctx, `
		SELECT id, tenant_id, user_type, email, COALESCE(display_name, ''), COALESCE(avatar_url, ''), COALESCE(presence_status, 'online'),
		       password_hash, totp_secret_enc, totp_enabled, is_super_admin, is_active
		FROM platform.users
		WHERE lower(email) = lower($1) AND deleted_at IS NULL
		LIMIT 1`, email).Scan(
		&u.ID, &u.TenantID, &u.UserType, &u.Email, &u.DisplayName, &u.AvatarURL, &u.PresenceStatus,
		&u.PasswordHash, &totpSecret, &u.TOTPEnabled, &u.IsSuperAdmin, &u.IsActive,
	)
	if err != nil {
		return UserRecord{}, ErrUserNotFound
	}
	if totpSecret != nil {
		u.TOTPSecret = *totpSecret
	}
	return u, nil
}

func (s *PGUserStore) FindByID(ctx context.Context, id uuid.UUID) (UserRecord, error) {
	var u UserRecord
	var totpSecret *string
	err := s.pool.QueryRow(ctx, `
		SELECT id, tenant_id, user_type, email, COALESCE(display_name, ''), COALESCE(avatar_url, ''), COALESCE(presence_status, 'online'),
		       password_hash, totp_secret_enc, totp_enabled, is_super_admin, is_active
		FROM platform.users
		WHERE id = $1 AND deleted_at IS NULL`, id).Scan(
		&u.ID, &u.TenantID, &u.UserType, &u.Email, &u.DisplayName, &u.AvatarURL, &u.PresenceStatus,
		&u.PasswordHash, &totpSecret, &u.TOTPEnabled, &u.IsSuperAdmin, &u.IsActive,
	)
	if err != nil {
		return UserRecord{}, ErrUserNotFound
	}
	if totpSecret != nil {
		u.TOTPSecret = *totpSecret
	}
	return u, nil
}

func (s *PGUserStore) CreateUser(ctx context.Context, u UserRecord) error {
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	if u.UserType == "" {
		u.UserType = "staff"
	}
	if u.PresenceStatus == "" {
		u.PresenceStatus = "online"
	}
	_, err := s.pool.Exec(ctx, `
		INSERT INTO platform.users (id, tenant_id, user_type, email, display_name, avatar_url, presence_status, password_hash, is_super_admin, is_active)
		VALUES ($1, $2, $3, lower($4), $5, $6, $7, $8, $9, $10)`,
		u.ID, u.TenantID, u.UserType, u.Email, u.DisplayName, u.AvatarURL, u.PresenceStatus, u.PasswordHash, u.IsSuperAdmin, u.IsActive,
	)
	return err
}

func (s *PGUserStore) SetTOTP(ctx context.Context, userID uuid.UUID, secret string, enabled bool) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE platform.users
		SET totp_secret_enc = $2, totp_enabled = $3, updated_at = now()
		WHERE id = $1 AND deleted_at IS NULL`,
		userID, secret, enabled,
	)
	return err
}

func (s *PGUserStore) UpdateProfile(ctx context.Context, userID uuid.UUID, displayName, presenceStatus string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE platform.users
		SET display_name = COALESCE(NULLIF($2, ''), display_name),
		    presence_status = COALESCE(NULLIF($3, ''), presence_status),
		    updated_at = now()
		WHERE id = $1 AND deleted_at IS NULL`,
		userID, displayName, presenceStatus,
	)
	return err
}

func (s *PGUserStore) UpdateAvatar(ctx context.Context, userID uuid.UUID, avatarURL string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE platform.users
		SET avatar_url = $2, updated_at = now()
		WHERE id = $1 AND deleted_at IS NULL`,
		userID, avatarURL,
	)
	return err
}

func (s *PGUserStore) UpdateEmail(ctx context.Context, userID, tenantID uuid.UUID, newEmail string) error {
	norm := strings.ToLower(strings.TrimSpace(newEmail))
	var count int
	if err := s.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM platform.users
		WHERE tenant_id = $1 AND lower(email) = $2 AND id <> $3 AND deleted_at IS NULL`,
		tenantID, norm, userID,
	).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return ErrEmailInUse
	}
	_, err := s.pool.Exec(ctx, `
		UPDATE platform.users
		SET email = $2, updated_at = now()
		WHERE id = $1 AND deleted_at IS NULL`,
		userID, norm,
	)
	return err
}

func (s *PGUserStore) UpdatePassword(ctx context.Context, userID uuid.UUID, passwordHash string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE platform.users
		SET password_hash = $2, updated_at = now()
		WHERE id = $1 AND deleted_at IS NULL`,
		userID, passwordHash,
	)
	return err
}

func (s *PGUserStore) LookupAPIKey(ctx context.Context, rawKeyHash string) (UserRecord, []string, error) {
	var uid uuid.UUID
	var scopes []string
	err := s.pool.QueryRow(ctx, `
		SELECT user_id, scopes
		FROM platform.api_keys
		WHERE key_hash = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`,
		rawKeyHash).Scan(&uid, &scopes)
	if err != nil {
		return UserRecord{}, nil, ErrUnauthorized
	}
	u, err := s.FindByID(ctx, uid)
	if err != nil {
		return UserRecord{}, nil, err
	}
	return u, scopes, nil
}

func randomHex(nBytes int) string {
	b := make([]byte, nBytes)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
