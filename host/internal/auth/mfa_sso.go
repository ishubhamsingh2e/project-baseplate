package auth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"fmt"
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

// SSOProviderPublic describes an enabled external login provider shown on the login screen.
type SSOProviderPublic struct {
	ID   string `json:"id"`
	Kind string `json:"kind"`
	Name string `json:"name"`
}

type ssoProviderRecord struct {
	ID           string
	TenantID     string
	Kind         string
	Name         string
	IssuerURL    string
	ClientID     string
	ClientSecret string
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
		"enabled": u.TOTPEnabled,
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

func (s *Service) handleListSSOProviders(w http.ResponseWriter, r *http.Request) {
	if s.pool == nil {
		writeJSON(w, http.StatusOK, []SSOProviderPublic{})
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		SELECT id::text, kind, name
		FROM platform.auth_providers
		WHERE enabled = TRUE AND deleted_at IS NULL
		ORDER BY created_at ASC`)
	if err != nil {
		writeJSON(w, http.StatusOK, []SSOProviderPublic{})
		return
	}
	defer rows.Close()
	out := []SSOProviderPublic{}
	for rows.Next() {
		var p SSOProviderPublic
		if scanErr := rows.Scan(&p.ID, &p.Kind, &p.Name); scanErr == nil {
			out = append(out, p)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Service) lookupSSOProvider(ctx context.Context, id string) (ssoProviderRecord, error) {
	if s.pool == nil {
		return ssoProviderRecord{}, fmt.Errorf("sso requires database")
	}
	var rec ssoProviderRecord
	err := s.pool.QueryRow(ctx, `
		SELECT id::text, tenant_id::text, kind, name, COALESCE(issuer_url, ''), COALESCE(client_id, ''), COALESCE(client_secret_enc, '')
		FROM platform.auth_providers
		WHERE id = $1::uuid AND enabled = TRUE AND deleted_at IS NULL`,
		id,
	).Scan(&rec.ID, &rec.TenantID, &rec.Kind, &rec.Name, &rec.IssuerURL, &rec.ClientID, &rec.ClientSecret)
	if err != nil {
		return ssoProviderRecord{}, err
	}
	if strings.HasPrefix(rec.ClientSecret, "enc:") && s.masterKey != "" {
		if dec, decErr := config.DecryptSecret(rec.ClientSecret, s.masterKey); decErr == nil {
			rec.ClientSecret = dec
		}
	}
	return rec, nil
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

func (s *Service) handleSSOLogin(w http.ResponseWriter, r *http.Request) {
	providerID := chi.URLParam(r, "providerId")
	rec, err := s.lookupSSOProvider(r.Context(), providerID)
	if err != nil || rec.IssuerURL == "" || rec.ClientID == "" {
		http.Error(w, "sso provider not found or incomplete", http.StatusNotFound)
		return
	}
	disc, err := fetchOIDCDiscovery(r.Context(), rec.IssuerURL)
	if err != nil || disc.AuthorizationEndpoint == "" {
		http.Error(w, "failed oidc discovery", http.StatusBadGateway)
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
	q := u.Query()
	q.Set("response_type", "code")
	q.Set("client_id", rec.ClientID)
	q.Set("redirect_uri", ssoCallbackURL(r, rec.ID))
	q.Set("scope", "openid email profile")
	q.Set("state", state)
	q.Set("nonce", nonce)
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
	providerID := chi.URLParam(r, "providerId")
	state := r.URL.Query().Get("state")
	code := r.URL.Query().Get("code")
	if state == "" || code == "" {
		http.Error(w, "missing code or state", http.StatusBadRequest)
		return
	}

	var storedProviderID, tenantID, verifier, redirectTo string
	err := s.pool.QueryRow(r.Context(), `
		DELETE FROM platform.sso_states
		WHERE state = $1 AND expires_at > now()
		RETURNING provider_id::text, tenant_id::text, code_verifier, redirect_to`,
		state,
	).Scan(&storedProviderID, &tenantID, &verifier, &redirectTo)
	if err != nil || storedProviderID != providerID {
		http.Error(w, "invalid or expired sso state", http.StatusBadRequest)
		return
	}

	rec, err := s.lookupSSOProvider(r.Context(), providerID)
	if err != nil {
		http.Error(w, "sso provider not found", http.StatusNotFound)
		return
	}
	disc, err := fetchOIDCDiscovery(r.Context(), rec.IssuerURL)
	if err != nil || disc.TokenEndpoint == "" {
		http.Error(w, "failed oidc discovery", http.StatusBadGateway)
		return
	}

	form := url.Values{}
	form.Set("grant_type", "authorization_code")
	form.Set("code", code)
	form.Set("redirect_uri", ssoCallbackURL(r, rec.ID))
	form.Set("client_id", rec.ClientID)
	if rec.ClientSecret != "" {
		form.Set("client_secret", rec.ClientSecret)
	}
	form.Set("code_verifier", verifier)

	client := &http.Client{Timeout: 10 * time.Second}
	tokenReq, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, disc.TokenEndpoint, strings.NewReader(form.Encode()))
	tokenReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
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

	email := ""
	if disc.UserinfoEndpoint != "" && tokBody.AccessToken != "" {
		uiReq, _ := http.NewRequestWithContext(r.Context(), http.MethodGet, disc.UserinfoEndpoint, nil)
		uiReq.Header.Set("Authorization", "Bearer "+tokBody.AccessToken)
		if uiResp, uiErr := client.Do(uiReq); uiErr == nil {
			defer uiResp.Body.Close()
			var claims struct {
				Email string `json:"email"`
			}
			if json.NewDecoder(uiResp.Body).Decode(&claims) == nil {
				email = claims.Email
			}
		}
	}
	if email == "" && tokBody.IDToken != "" {
		email = extractEmailFromJWT(tokBody.IDToken)
	}
	if email == "" {
		http.Error(w, "oidc identity missing email claim", http.StatusUnauthorized)
		return
	}

	u, err := s.Store.FindByEmail(r.Context(), strings.ToLower(strings.TrimSpace(email)))
	if err != nil || !u.IsActive || u.TenantID.String() != tenantID {
		http.Error(w, "user not provisioned for workspace", http.StatusForbidden)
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

func extractEmailFromJWT(jwt string) string {
	parts := strings.Split(jwt, ".")
	if len(parts) < 2 {
		return ""
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return ""
	}
	var claims struct {
		Email string `json:"email"`
	}
	if json.Unmarshal(raw, &claims) != nil {
		return ""
	}
	return claims.Email
}
