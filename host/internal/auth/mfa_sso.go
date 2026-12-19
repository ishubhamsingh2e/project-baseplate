package auth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/pquerna/otp/totp"
	"github.com/project-baseplate/baseplate/host/internal/config"
)

// TOTPStore extends UserStore with TOTP enrollment persistence.
type TOTPStore interface {
	SetTOTP(ctx context.Context, userID uuid.UUID, secret string, enabled bool) error
}

// SSOProviderPublic describes an enabled, configured external login provider shown on the login screen.
type SSOProviderPublic struct {
	ID       string `json:"id"`
	Slug     string `json:"slug"`
	Kind     string `json:"kind"`
	Name     string `json:"name"`
	Protocol string `json:"protocol"`
}

type ssoProviderRecord struct {
	ID               string
	Slug             string
	TenantID         string
	Kind             string
	Name             string
	Protocol         string
	IssuerURL        string
	AuthorizationURL string
	TokenURL         string
	UserinfoURL      string
	Scopes           string
	ClientID         string
	ClientSecret     string
	AutoProvision    bool
	DefaultRoleID    string
}

// SetPool attaches the PostgreSQL pool and master key for SSO provider discovery & PKCE state storage.
func (s *Service) SetPool(pool *pgxpool.Pool, masterKey string) {
	s.pool = pool
	s.masterKey = masterKey
}

func (s *Service) registerMFASSORoutes(r chi.Router) {
	r.Get("/mfa/totp/status", s.handleTOTPStatus)
	r.Post("/mfa/totp/enroll", s.handleTOTPBeginEnroll)
	r.Post("/mfa/totp/confirm", s.handleTOTPConfirm)
	r.Post("/mfa/totp/disable", s.handleTOTPDisable)

	r.Get("/policy", s.handlePublicAuthPolicy)
	r.Get("/sso/providers", s.handleListSSOProviders)
	r.Get("/sso/{providerId}/login", s.handleSSOLogin)
	r.Get("/sso/{providerId}/callback", s.handleSSOCallback)
}

func (s *Service) currentSessionUser(r *http.Request) (UserRecord, bool) {
	uidStr := s.Sessions.GetString(r.Context(), sessionKeyUserID)
	uid, err := uuid.Parse(uidStr)
	if err != nil {
		return UserRecord{}, false
	}
	u, err := s.Store.FindByID(r.Context(), uid)
	if err != nil || !u.IsActive {
		return UserRecord{}, false
	}
	return u, true
}

func (s *Service) verifySessionCSRF(r *http.Request) bool {
	expected := s.Sessions.GetString(r.Context(), sessionKeyCSRF)
	got := r.Header.Get(CSRFHeaderName)
	return expected != "" && subtle.ConstantTimeCompare([]byte(expected), []byte(got)) == 1
}

func (s *Service) handleTOTPStatus(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"enabled":  u.TOTPEnabled,
		"required": s.isMFARequired(r.Context(), u.TenantID),
	})
}

func (s *Service) handleTOTPBeginEnroll(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	updater, ok := s.Store.(TOTPStore)
	if !ok {
		http.Error(w, "totp store unsupported", http.StatusNotImplemented)
		return
	}
	key, err := totp.Generate(totp.GenerateOpts{
		Issuer:      config.AppName,
		AccountName: u.Email,
	})
	if err != nil {
		http.Error(w, "failed to generate totp secret", http.StatusInternalServerError)
		return
	}
	if err := updater.SetTOTP(r.Context(), u.ID, key.Secret(), false); err != nil {
		http.Error(w, "failed to save totp secret", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"secret":     key.Secret(),
		"otpauthUrl": key.URL(),
	})
}

func (s *Service) handleTOTPConfirm(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	updater, ok := s.Store.(TOTPStore)
	if !ok {
		http.Error(w, "totp store unsupported", http.StatusNotImplemented)
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}
	if u.TOTPSecret == "" || !totp.Validate(strings.TrimSpace(body.Code), u.TOTPSecret) {
		http.Error(w, "invalid verification code", http.StatusBadRequest)
		return
	}
	if err := updater.SetTOTP(r.Context(), u.ID, u.TOTPSecret, true); err != nil {
		http.Error(w, "failed to enable totp", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"enabled": true})
}

func (s *Service) handleTOTPDisable(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	updater, ok := s.Store.(TOTPStore)
	if !ok {
		http.Error(w, "totp store unsupported", http.StatusNotImplemented)
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}
	if u.TOTPEnabled && !totp.Validate(strings.TrimSpace(body.Code), u.TOTPSecret) {
		http.Error(w, "invalid verification code", http.StatusBadRequest)
		return
	}
	if err := updater.SetTOTP(r.Context(), u.ID, "", false); err != nil {
		http.Error(w, "failed to disable totp", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"enabled": false})
}

func (s *Service) handlePublicAuthPolicy(w http.ResponseWriter, r *http.Request) {
	allowSelfSignup := false
	if s.pool != nil {
		var allowed bool
		if err := s.pool.QueryRow(r.Context(), `
			SELECT allow_self_signup
			FROM platform.auth_policies
			ORDER BY updated_at DESC
			LIMIT 1`).Scan(&allowed); err == nil {
			allowSelfSignup = allowed
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"allowSelfSignup": allowSelfSignup,
	})
}

func (s *Service) handleListSSOProviders(w http.ResponseWriter, r *http.Request) {
	if s.pool == nil {
		writeJSON(w, http.StatusOK, []SSOProviderPublic{})
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		SELECT id::text, slug, kind, name, protocol,
		       COALESCE(issuer_url, ''), COALESCE(authorization_url, ''),
		       COALESCE(token_url, ''), COALESCE(userinfo_url, ''), COALESCE(client_id, '')
		FROM platform.auth_providers
		WHERE enabled = TRUE
		  AND deleted_at IS NULL
		ORDER BY created_at ASC`)
	if err != nil {
		writeJSON(w, http.StatusOK, []SSOProviderPublic{})
		return
	}
	defer rows.Close()
	out := []SSOProviderPublic{}
	for rows.Next() {
		var p SSOProviderPublic
		var issuerURL, authURL, tokenURL, userinfoURL, clientID string
		if scanErr := rows.Scan(&p.ID, &p.Slug, &p.Kind, &p.Name, &p.Protocol, &issuerURL, &authURL, &tokenURL, &userinfoURL, &clientID); scanErr == nil {
			p.Protocol = NormalizeProtocol(p.Protocol)
			if IsProviderConfigured(p.Protocol, issuerURL, authURL, tokenURL, userinfoURL, clientID) {
				out = append(out, p)
			}
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Service) lookupSSOProvider(ctx context.Context, idOrSlug string) (ssoProviderRecord, error) {
	if s.pool == nil {
		return ssoProviderRecord{}, fmt.Errorf("sso requires database")
	}
	var rec ssoProviderRecord
	err := s.pool.QueryRow(ctx, `
		SELECT id::text, slug, tenant_id::text, kind, name, protocol,
		       COALESCE(issuer_url, ''), COALESCE(authorization_url, ''),
		       COALESCE(token_url, ''), COALESCE(userinfo_url, ''),
		       COALESCE(scopes, ''), COALESCE(client_id, ''),
		       COALESCE(client_secret_enc, ''), auto_provision,
		       COALESCE(default_role_id::text, '')
		FROM platform.auth_providers
		WHERE (slug = $1 OR id::text = $1)
		  AND enabled = TRUE
		  AND deleted_at IS NULL
		ORDER BY (slug = $1) DESC
		LIMIT 1`,
		idOrSlug,
	).Scan(
		&rec.ID, &rec.Slug, &rec.TenantID, &rec.Kind, &rec.Name, &rec.Protocol,
		&rec.IssuerURL, &rec.AuthorizationURL, &rec.TokenURL, &rec.UserinfoURL,
		&rec.Scopes, &rec.ClientID, &rec.ClientSecret, &rec.AutoProvision, &rec.DefaultRoleID,
	)
	if err != nil {
		return ssoProviderRecord{}, err
	}
	rec.Protocol = NormalizeProtocol(rec.Protocol)
	if strings.HasPrefix(rec.ClientSecret, "enc:") && s.masterKey != "" {
		if dec, decErr := config.DecryptSecret(rec.ClientSecret, s.masterKey); decErr == nil {
			rec.ClientSecret = dec
		}
	}
	return rec, nil
}

func resolveProviderEndpoints(ctx context.Context, rec ssoProviderRecord) (oidcDiscoveryDoc, error) {
	if NormalizeProtocol(rec.Protocol) == ProtocolOAuth2 {
		return oidcDiscoveryDoc{
			AuthorizationEndpoint: strings.TrimSpace(rec.AuthorizationURL),
			TokenEndpoint:         strings.TrimSpace(rec.TokenURL),
			UserinfoEndpoint:      strings.TrimSpace(rec.UserinfoURL),
		}, nil
	}
	doc, err := fetchOIDCDiscovery(ctx, rec.IssuerURL)
	if err != nil {
		return oidcDiscoveryDoc{}, err
	}
	if strings.TrimSpace(rec.AuthorizationURL) != "" {
		doc.AuthorizationEndpoint = strings.TrimSpace(rec.AuthorizationURL)
	}
	if strings.TrimSpace(rec.TokenURL) != "" {
		doc.TokenEndpoint = strings.TrimSpace(rec.TokenURL)
	}
	if strings.TrimSpace(rec.UserinfoURL) != "" {
		doc.UserinfoEndpoint = strings.TrimSpace(rec.UserinfoURL)
	}
	return doc, nil
}

type oidcDiscoveryDoc struct {
	AuthorizationEndpoint string `json:"authorization_endpoint"`
	TokenEndpoint         string `json:"token_endpoint"`
	UserinfoEndpoint      string `json:"userinfo_endpoint"`
}

func fetchOIDCDiscovery(ctx context.Context, issuer string) (oidcDiscoveryDoc, error) {
	discURL := strings.TrimRight(issuer, "/") + "/.well-known/openid-configuration"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, discURL, nil)
	if err != nil {
		return oidcDiscoveryDoc{}, err
	}
	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return oidcDiscoveryDoc{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return oidcDiscoveryDoc{}, fmt.Errorf("oidc discovery status %d", resp.StatusCode)
	}
	var doc oidcDiscoveryDoc
	if err := json.NewDecoder(resp.Body).Decode(&doc); err != nil {
		return oidcDiscoveryDoc{}, err
	}
	return doc, nil
}

// VerifyProviderConfig validates required fields, URL syntax, host reachability,
// and (for OIDC) live OpenID Connect discovery before enabling a provider.
func VerifyProviderConfig(ctx context.Context, protocol, issuerURL, authorizationURL, tokenURL, userinfoURL, clientID string) error {
	if strings.TrimSpace(clientID) == "" {
		return fmt.Errorf("clientId is required before enabling provider")
	}
	verifyCtx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()

	if NormalizeProtocol(protocol) == ProtocolOAuth2 {
		for _, item := range []struct {
			name string
			raw  string
		}{
			{"authorizationUrl", authorizationURL},
			{"tokenUrl", tokenURL},
			{"userinfoUrl", userinfoURL},
		} {
			u, err := validateProviderURL(item.name, item.raw)
			if err != nil {
				return err
			}
			if _, err := netLookupHost(verifyCtx, u.Hostname()); err != nil {
				return fmt.Errorf("%s host %q is unreachable: %w", item.name, u.Hostname(), err)
			}
		}
		return nil
	}

	u, err := validateProviderURL("issuerUrl", issuerURL)
	if err != nil {
		return err
	}
	if _, err := netLookupHost(verifyCtx, u.Hostname()); err != nil {
		return fmt.Errorf("issuerUrl host %q is unreachable: %w", u.Hostname(), err)
	}
	doc, err := fetchOIDCDiscovery(verifyCtx, strings.TrimSpace(issuerURL))
	if err != nil {
		return fmt.Errorf("OIDC discovery failed for %s: %w", issuerURL, err)
	}
	if strings.TrimSpace(doc.AuthorizationEndpoint) == "" || strings.TrimSpace(doc.TokenEndpoint) == "" {
		return fmt.Errorf("OIDC discovery document at %s is missing authorization_endpoint or token_endpoint", issuerURL)
	}
	return nil
}

func validateProviderURL(field, raw string) (*url.URL, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, fmt.Errorf("%s is required before enabling provider", field)
	}
	u, err := url.Parse(trimmed)
	if err != nil || u.Host == "" {
		return nil, fmt.Errorf("%s must be a valid URL", field)
	}
	scheme := strings.ToLower(u.Scheme)
	host := strings.ToLower(u.Hostname())
	isLocal := host == "localhost" || host == "127.0.0.1" || host == "::1"
	if scheme != "https" && !(scheme == "http" && isLocal) {
		return nil, fmt.Errorf("%s must use https (http is only allowed for localhost)", field)
	}
	return u, nil
}

var netLookupHost = func(ctx context.Context, host string) ([]string, error) {
	return net.DefaultResolver.LookupHost(ctx, host)
}

func pkceChallengeS256(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func ssoCallbackURL(r *http.Request, providerID string) string {
	scheme := "http"
	if r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https") {
		scheme = "https"
	}
	return fmt.Sprintf("%s://%s/api/auth/sso/%s/callback", scheme, r.Host, url.PathEscape(providerID))
}

func ssoCallbackKey(rec ssoProviderRecord) string {
	if strings.TrimSpace(rec.Slug) != "" {
		return rec.Slug
	}
	return rec.ID
}

func (s *Service) handleSSOLogin(w http.ResponseWriter, r *http.Request) {
	providerKey := chi.URLParam(r, "providerId")
	rec, err := s.lookupSSOProvider(r.Context(), providerKey)
	if err != nil || !IsProviderConfigured(rec.Protocol, rec.IssuerURL, rec.AuthorizationURL, rec.TokenURL, rec.UserinfoURL, rec.ClientID) {
		http.Error(w, "sso provider not found or incomplete", http.StatusNotFound)
		return
	}
	disc, err := resolveProviderEndpoints(r.Context(), rec)
	if err != nil || disc.AuthorizationEndpoint == "" {
		http.Error(w, "failed provider endpoint resolution", http.StatusBadGateway)
		return
	}
	state := randomHex(24)
	verifier := randomHex(32)
	nonce := randomHex(16)
	redirectTo := r.URL.Query().Get("redirect")
	if redirectTo == "" || !strings.HasPrefix(redirectTo, "/") {
		redirectTo = "/"
	}
	if _, err := s.pool.Exec(r.Context(), `
		INSERT INTO platform.sso_states (state, provider_id, tenant_id, code_verifier, nonce, redirect_to, expires_at)
		VALUES ($1, $2::uuid, $3::uuid, $4, $5, $6, now() + interval '10 minutes')`,
		state, rec.ID, rec.TenantID, verifier, nonce, redirectTo,
	); err != nil {
		http.Error(w, "failed to persist sso state", http.StatusInternalServerError)
		return
	}

	u, err := url.Parse(disc.AuthorizationEndpoint)
	if err != nil {
		http.Error(w, "invalid authorization endpoint", http.StatusBadGateway)
		return
	}
	scopes := strings.TrimSpace(rec.Scopes)
	if scopes == "" && NormalizeProtocol(rec.Protocol) == ProtocolOIDC {
		scopes = "openid email profile"
	}
	q := u.Query()
	q.Set("response_type", "code")
	q.Set("client_id", rec.ClientID)
	q.Set("redirect_uri", ssoCallbackURL(r, ssoCallbackKey(rec)))
	if scopes != "" {
		q.Set("scope", scopes)
	}
	q.Set("state", state)
	if NormalizeProtocol(rec.Protocol) == ProtocolOIDC {
		q.Set("nonce", nonce)
	}
	q.Set("code_challenge", pkceChallengeS256(verifier))
	q.Set("code_challenge_method", "S256")
	u.RawQuery = q.Encode()
	http.Redirect(w, r, u.String(), http.StatusFound)
}

func (s *Service) handleSSOCallback(w http.ResponseWriter, r *http.Request) {
	if s.pool == nil {
		http.Error(w, "sso unavailable", http.StatusServiceUnavailable)
		return
	}
	providerKey := chi.URLParam(r, "providerId")
	state := r.URL.Query().Get("state")
	code := r.URL.Query().Get("code")
	if state == "" || code == "" {
		http.Error(w, "missing code or state", http.StatusBadRequest)
		return
	}

	rec, err := s.lookupSSOProvider(r.Context(), providerKey)
	if err != nil {
		http.Error(w, "sso provider not found", http.StatusNotFound)
		return
	}

	var storedProviderID, tenantID, verifier, redirectTo string
	err = s.pool.QueryRow(r.Context(), `
		DELETE FROM platform.sso_states
		WHERE state = $1 AND expires_at > now()
		RETURNING provider_id::text, tenant_id::text, code_verifier, redirect_to`,
		state,
	).Scan(&storedProviderID, &tenantID, &verifier, &redirectTo)
	if err != nil || storedProviderID != rec.ID {
		http.Error(w, "invalid or expired sso state", http.StatusBadRequest)
		return
	}

	disc, err := resolveProviderEndpoints(r.Context(), rec)
	if err != nil || disc.TokenEndpoint == "" {
		http.Error(w, "failed provider endpoint resolution", http.StatusBadGateway)
		return
	}

	form := url.Values{}
	form.Set("grant_type", "authorization_code")
	form.Set("code", code)
	form.Set("redirect_uri", ssoCallbackURL(r, ssoCallbackKey(rec)))
	form.Set("client_id", rec.ClientID)
	if rec.ClientSecret != "" {
		form.Set("client_secret", rec.ClientSecret)
	}
	form.Set("code_verifier", verifier)

	client := &http.Client{Timeout: 10 * time.Second}
	tokenReq, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, disc.TokenEndpoint, strings.NewReader(form.Encode()))
	tokenReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	tokenReq.Header.Set("Accept", "application/json")
	tokenResp, err := client.Do(tokenReq)
	if err != nil {
		http.Error(w, "token exchange failed", http.StatusBadGateway)
		return
	}
	defer tokenResp.Body.Close()
	if tokenResp.StatusCode < 200 || tokenResp.StatusCode >= 300 {
		http.Error(w, "token exchange rejected", http.StatusUnauthorized)
		return
	}

	var tokBody struct {
		AccessToken string `json:"access_token"`
		IDToken     string `json:"id_token"`
	}
	if err := json.NewDecoder(tokenResp.Body).Decode(&tokBody); err != nil {
		http.Error(w, "invalid token response", http.StatusBadGateway)
		return
	}

	email, verified := extractVerifiedIdentity(r.Context(), client, rec, disc, tokBody.AccessToken, tokBody.IDToken)
	if email == "" || !verified {
		http.Error(w, "provider identity missing verified email", http.StatusUnauthorized)
		return
	}

	u, status, errMsg := s.resolveOrProvisionSSOUser(r.Context(), rec, tenantID, email)
	if status != 0 {
		http.Error(w, errMsg, status)
		return
	}
	if err := s.Sessions.RenewToken(r.Context()); err != nil {
		http.Error(w, "session error", http.StatusInternalServerError)
		return
	}
	csrf := randomHex(32)
	s.Sessions.Put(r.Context(), sessionKeyUserID, u.ID.String())
	s.Sessions.Put(r.Context(), sessionKeyTenantID, u.TenantID.String())
	s.Sessions.Put(r.Context(), sessionKeyUserType, u.UserType)
	s.Sessions.Put(r.Context(), sessionKeyEmail, u.Email)
	s.Sessions.Put(r.Context(), sessionKeyCSRF, csrf)
	setCSRFCookie(w, csrf)
	http.Redirect(w, r, redirectTo, http.StatusFound)
}

func (s *Service) resolveOrProvisionSSOUser(ctx context.Context, rec ssoProviderRecord, tenantID, email string) (UserRecord, int, string) {
	normalized := strings.ToLower(strings.TrimSpace(email))
	u, err := s.Store.FindByEmail(ctx, normalized)
	if err == nil {
		if !u.IsActive || u.TenantID.String() != tenantID {
			return UserRecord{}, http.StatusForbidden, "user not provisioned for workspace"
		}
		return u, 0, ""
	}
	if !errors.Is(err, ErrUserNotFound) || !rec.AutoProvision {
		return UserRecord{}, http.StatusForbidden, "user not provisioned for workspace"
	}
	tid, parseErr := uuid.Parse(tenantID)
	if parseErr != nil {
		return UserRecord{}, http.StatusInternalServerError, "invalid tenant"
	}
	newUser := UserRecord{
		ID:       uuid.New(),
		TenantID: tid,
		UserType: "staff",
		Email:    normalized,
		IsActive: true,
	}
	if createErr := s.Store.CreateUser(ctx, newUser); createErr != nil {
		return UserRecord{}, http.StatusInternalServerError, "failed to provision user"
	}
	if rec.DefaultRoleID != "" && s.pool != nil {
		_, _ = s.pool.Exec(ctx, `
			INSERT INTO platform.user_roles (user_id, role_id)
			SELECT $1, r.id FROM platform.roles r
			WHERE r.id = $2::uuid AND r.tenant_id = $3::uuid
			ON CONFLICT DO NOTHING`,
			newUser.ID, rec.DefaultRoleID, tid,
		)
	}
	return newUser, 0, ""
}

func extractVerifiedIdentity(ctx context.Context, client *http.Client, rec ssoProviderRecord, disc oidcDiscoveryDoc, accessToken, idToken string) (string, bool) {
	if strings.EqualFold(rec.Kind, "github") || strings.Contains(rec.UserinfoURL, "api.github.com") {
		return extractGitHubVerifiedEmail(ctx, client, accessToken)
	}

	var email string
	var verified bool
	if disc.UserinfoEndpoint != "" && accessToken != "" {
		uiReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, disc.UserinfoEndpoint, nil)
		uiReq.Header.Set("Authorization", "Bearer "+accessToken)
		uiReq.Header.Set("Accept", "application/json")
		if uiResp, uiErr := client.Do(uiReq); uiErr == nil {
			defer uiResp.Body.Close()
			var claims struct {
				Email         string `json:"email"`
				EmailVerified *bool  `json:"email_verified"`
				Verified      *bool  `json:"verified"`
			}
			if json.NewDecoder(uiResp.Body).Decode(&claims) == nil && claims.Email != "" {
				email = claims.Email
				if claims.EmailVerified != nil {
					verified = *claims.EmailVerified
				} else if claims.Verified != nil {
					verified = *claims.Verified
				}
			}
		}
	}
	if (email == "" || !verified) && idToken != "" {
		jwtEmail, jwtVerified := extractEmailFromJWT(idToken)
		if jwtEmail != "" {
			email = jwtEmail
			if jwtVerified {
				verified = true
			}
		}
	}
	return strings.TrimSpace(email), verified
}

func extractGitHubVerifiedEmail(ctx context.Context, client *http.Client, accessToken string) (string, bool) {
	if accessToken == "" {
		return "", false
	}
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/user/emails", nil)
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "Project-Baseplate")
	resp, err := client.Do(req)
	if err != nil {
		return "", false
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", false
	}
	var emails []struct {
		Email    string `json:"email"`
		Primary  bool   `json:"primary"`
		Verified bool   `json:"verified"`
	}
	if json.NewDecoder(resp.Body).Decode(&emails) != nil {
		return "", false
	}
	fallback := ""
	for _, e := range emails {
		if !e.Verified || strings.TrimSpace(e.Email) == "" {
			continue
		}
		if e.Primary {
			return strings.TrimSpace(e.Email), true
		}
		if fallback == "" {
			fallback = strings.TrimSpace(e.Email)
		}
	}
	return fallback, fallback != ""
}

func extractEmailFromJWT(jwt string) (string, bool) {
	parts := strings.Split(jwt, ".")
	if len(parts) < 2 {
		return "", false
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return "", false
	}
	var claims struct {
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
	}
	if json.Unmarshal(raw, &claims) != nil {
		return "", false
	}
	return claims.Email, claims.EmailVerified
}
