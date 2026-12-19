package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/pquerna/otp/totp"
)

func TestTOTPEnrollConfirmChallengeAndDisable(t *testing.T) {
	store := NewInMemoryUserStore()
	hash, err := HashPassword("secret123!")
	if err != nil {
		t.Fatal(err)
	}
	uid := uuid.New()
	if err := store.CreateUser(context.Background(), UserRecord{
		ID:           uid,
		TenantID:     uuid.New(),
		UserType:     "staff",
		Email:        "mfa@example.com",
		PasswordHash: hash,
		IsActive:     true,
	}); err != nil {
		t.Fatal(err)
	}

	svc := NewService(store, nil, nil)
	r := chi.NewRouter()
	r.Use(svc.SessionMiddleware)
	r.Route("/api/auth", svc.Routes)

	// 1. Password login establishes session + CSRF cookie
	loginBody, _ := json.Marshal(map[string]string{"email": "mfa@example.com", "password": "secret123!"})
	loginReq := httptest.NewRequest(http.MethodPost, "/api/auth/password/login", bytes.NewReader(loginBody))
	loginRec := httptest.NewRecorder()
	r.ServeHTTP(loginRec, loginReq)
	if loginRec.Code != http.StatusOK {
		t.Fatalf("login status=%d body=%s", loginRec.Code, loginRec.Body.String())
	}
	cookies := loginRec.Result().Cookies()
	var csrf string
	for _, c := range cookies {
		if c.Name == CSRFCookieName {
			csrf = c.Value
		}
	}
	if csrf == "" {
		t.Fatal("expected CSRF cookie on login")
	}

	// 2. Begin TOTP enrollment
	enrollReq := httptest.NewRequest(http.MethodPost, "/api/auth/mfa/totp/enroll", nil)
	for _, c := range cookies {
		enrollReq.AddCookie(c)
	}
	enrollReq.Header.Set(CSRFHeaderName, csrf)
	enrollRec := httptest.NewRecorder()
	r.ServeHTTP(enrollRec, enrollReq)
	if enrollRec.Code != http.StatusOK {
		t.Fatalf("enroll status=%d body=%s", enrollRec.Code, enrollRec.Body.String())
	}
	var enrollOut struct {
		Secret     string `json:"secret"`
		OTPAuthURL string `json:"otpauthUrl"`
	}
	if err := json.Unmarshal(enrollRec.Body.Bytes(), &enrollOut); err != nil || enrollOut.Secret == "" {
		t.Fatalf("invalid enroll response: %s (%v)", enrollRec.Body.String(), err)
	}

	// 3. Confirm enrollment with live TOTP code
	code, err := totp.GenerateCode(enrollOut.Secret, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	confBody, _ := json.Marshal(map[string]string{"code": code})
	confReq := httptest.NewRequest(http.MethodPost, "/api/auth/mfa/totp/confirm", bytes.NewReader(confBody))
	for _, c := range cookies {
		confReq.AddCookie(c)
	}
	confReq.Header.Set(CSRFHeaderName, csrf)
	confRec := httptest.NewRecorder()
	r.ServeHTTP(confRec, confReq)
	if confRec.Code != http.StatusOK {
		t.Fatalf("confirm status=%d body=%s", confRec.Code, confRec.Body.String())
	}

	// 4. Subsequent login now requires MFA challenge
	login2Req := httptest.NewRequest(http.MethodPost, "/api/auth/password/login", bytes.NewReader(loginBody))
	login2Rec := httptest.NewRecorder()
	r.ServeHTTP(login2Rec, login2Req)
	var challenge struct {
		Authenticated bool     `json:"authenticated"`
		MFARequired   bool     `json:"mfaRequired"`
		Factors       []string `json:"factors"`
	}
	if err := json.Unmarshal(login2Rec.Body.Bytes(), &challenge); err != nil || !challenge.MFARequired {
		t.Fatalf("expected mfaRequired=true, got %s (%v)", login2Rec.Body.String(), err)
	}

	// 5. Verify MFA completes login
	mfaInput, _ := json.Marshal(map[string]any{"factor": "totp", "input": map[string]string{"code": code}})
	mfaReq := httptest.NewRequest(http.MethodPost, "/api/auth/mfa/verify", bytes.NewReader(mfaInput))
	for _, c := range login2Rec.Result().Cookies() {
		mfaReq.AddCookie(c)
	}
	mfaRec := httptest.NewRecorder()
	r.ServeHTTP(mfaRec, mfaReq)
	if mfaRec.Code != http.StatusOK {
		t.Fatalf("mfa verify status=%d body=%s", mfaRec.Code, mfaRec.Body.String())
	}
}

func TestPKCEChallengeDeterministic(t *testing.T) {
	ch := pkceChallengeS256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
	if ch != "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM" {
		t.Fatalf("unexpected PKCE S256 challenge: %q", ch)
	}
}

func TestProviderCatalogAndConfigChecks(t *testing.T) {
	presets := BuiltinProviderPresets()
	if len(presets) < 8 {
		t.Fatalf("expected at least 8 builtin presets, got %d", len(presets))
	}
	gh, ok := FindProviderPreset("github")
	if !ok || gh.Protocol != ProtocolOAuth2 {
		t.Fatalf("expected github oauth2 preset, got %+v ok=%v", gh, ok)
	}
	if IsProviderConfigured(ProtocolOAuth2, "", gh.AuthorizationURL, gh.TokenURL, gh.UserinfoURL, "") {
		t.Fatal("expected provider without clientId to be unconfigured")
	}
	if !IsProviderConfigured(ProtocolOAuth2, "", gh.AuthorizationURL, gh.TokenURL, gh.UserinfoURL, "gh-client") {
		t.Fatal("expected complete oauth2 provider to be configured")
	}
	if IsProviderConfigured(ProtocolOIDC, "", "", "", "", "oidc-client") {
		t.Fatal("expected oidc provider without issuerUrl to be unconfigured")
	}
	if !IsProviderConfigured(ProtocolOIDC, "https://accounts.google.com", "", "", "", "google-client") {
		t.Fatal("expected complete oidc provider to be configured")
	}
}

func TestResolveOAuth2EndpointsAndJITProvisioning(t *testing.T) {
	rec := ssoProviderRecord{
		ID:               uuid.NewString(),
		Slug:             "github",
		TenantID:         uuid.NewString(),
		Kind:             "github",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://github.com/login/oauth/authorize",
		TokenURL:         "https://github.com/login/oauth/access_token",
		UserinfoURL:      "https://api.github.com/user",
		ClientID:         "cid",
		AutoProvision:    false,
	}
	doc, err := resolveProviderEndpoints(context.Background(), rec)
	if err != nil {
		t.Fatalf("unexpected error resolving oauth2 endpoints: %v", err)
	}
	if doc.AuthorizationEndpoint != rec.AuthorizationURL || doc.TokenEndpoint != rec.TokenURL {
		t.Fatalf("unexpected endpoints: %+v", doc)
	}

	store := NewInMemoryUserStore()
	svc := NewService(store, nil, nil)
	if _, status, _ := svc.resolveOrProvisionSSOUser(context.Background(), rec, rec.TenantID, "new@example.com"); status != http.StatusForbidden {
		t.Fatalf("expected 403 when auto_provision=false, got %d", status)
	}

	rec.AutoProvision = true
	u, status, errMsg := svc.resolveOrProvisionSSOUser(context.Background(), rec, rec.TenantID, "New@Example.com")
	if status != 0 || u.Email != "new@example.com" {
		t.Fatalf("expected JIT provisioned user, got status=%d msg=%q user=%+v", status, errMsg, u)
	}
}

func TestVerifyProviderConfig(t *testing.T) {
	origLookup := netLookupHost
	netLookupHost = func(_ context.Context, _ string) ([]string, error) {
		return []string{"127.0.0.1"}, nil
	}
	defer func() { netLookupHost = origLookup }()

	oidcSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/.well-known/openid-configuration" {
			_ = json.NewEncoder(w).Encode(map[string]string{
				"authorization_endpoint": "https://idp.example.com/auth",
				"token_endpoint":         "https://idp.example.com/token",
			})
			return
		}
		http.NotFound(w, r)
	}))
	defer oidcSrv.Close()

	if err := VerifyProviderConfig(context.Background(), ProtocolOIDC, oidcSrv.URL, "", "", "", "client-1"); err != nil {
		t.Fatalf("expected valid OIDC discovery to pass, got %v", err)
	}
	if err := VerifyProviderConfig(context.Background(), ProtocolOIDC, oidcSrv.URL+"/missing", "", "", "", "client-1"); err == nil {
		t.Fatal("expected broken OIDC discovery URL to fail")
	}
	if err := VerifyProviderConfig(context.Background(), ProtocolOAuth2, "", "http://evil.com/auth", "https://api.example.com/token", "https://api.example.com/me", "client-1"); err == nil {
		t.Fatal("expected non-https non-localhost OAuth2 URL to fail")
	}
	if err := VerifyProviderConfig(context.Background(), ProtocolOAuth2, "", "https://github.com/login/oauth/authorize", "https://github.com/login/oauth/access_token", "https://api.github.com/user", "client-1"); err != nil {
		t.Fatalf("expected valid OAuth2 config to pass, got %v", err)
	}
}
