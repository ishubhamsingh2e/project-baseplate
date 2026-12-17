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
	"github.com/project-baseplate/baseplate/sdk/go"
)

func postGQL(t *testing.T, r http.Handler, path string, query string, vars map[string]any, cookies []*http.Cookie, csrf string) *httptest.ResponseRecorder {
	t.Helper()
	body, _ := json.Marshal(map[string]any{
		"query":     query,
		"variables": vars,
	})
	req := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if csrf != "" {
		req.Header.Set(CSRFHeaderName, csrf)
	}
	for _, c := range cookies {
		req.AddCookie(c)
	}
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

func TestPasswordLoginCSRFAndProtectedRoute(t *testing.T) {
	store := NewInMemoryUserStore()
	hash, err := HashPassword("correct-horse-battery-staple")
	if err != nil {
		t.Fatalf("HashPassword: %v", err)
	}
	uid := uuid.New()
	tid := uuid.New()
	_ = store.CreateUser(context.Background(), UserRecord{
		ID:           uid,
		TenantID:     tid,
		UserType:     "staff",
		Email:        "admin@example.com",
		PasswordHash: hash,
		IsActive:     true,
	})

	svc := NewService(store, nil, func(_ context.Context, _, _ string) ([]string, map[string]sdk.ScopeList, error) {
		return []string{"*"}, nil, nil
	})

	r := chi.NewRouter()
	r.Use(svc.SessionMiddleware)
	r.Post("/graphql/auth", svc.GraphQLHandler().ServeHTTP)
	r.With(svc.RequireAuth).Post("/protected", func(w http.ResponseWriter, req *http.Request) {
		p, ok := PrincipalFromRequest(req.Context())
		if !ok {
			http.Error(w, "missing principal", http.StatusInternalServerError)
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"userId": p.UserID})
	})

	// 1. Unauthenticated protected route -> 401
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/protected", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 unauthenticated, got %d", rec.Code)
	}

	// 2. Login via GraphQL -> 200 + session cookie + csrfToken
	loginRec := postGQL(t, r, "/graphql/auth",
		`mutation($input: LoginInput!) { login(input: $input) { authenticated csrfToken } }`,
		map[string]any{"input": map[string]string{"email": "admin@example.com", "password": "correct-horse-battery-staple"}},
		nil, "")
	if loginRec.Code != http.StatusOK {
		t.Fatalf("expected 200 login, got %d: %s", loginRec.Code, loginRec.Body.String())
	}
	var loginResp struct {
		Data struct {
			Login struct {
				Authenticated bool   `json:"authenticated"`
				CSRFToken     string `json:"csrfToken"`
			} `json:"login"`
		} `json:"data"`
	}
	_ = json.Unmarshal(loginRec.Body.Bytes(), &loginResp)
	if !loginResp.Data.Login.Authenticated || loginResp.Data.Login.CSRFToken == "" {
		t.Fatalf("expected authenticated + csrfToken, got %s", loginRec.Body.String())
	}
	cookies := loginRec.Result().Cookies()

	// 3. Protected POST without CSRF header -> 403
	noCSRFReq := httptest.NewRequest(http.MethodPost, "/protected", nil)
	for _, c := range cookies {
		noCSRFReq.AddCookie(c)
	}
	noCSRFRec := httptest.NewRecorder()
	r.ServeHTTP(noCSRFRec, noCSRFReq)
	if noCSRFRec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 without CSRF, got %d", noCSRFRec.Code)
	}

	// 4. Protected POST with valid session cookie + CSRF header -> 200
	okReq := httptest.NewRequest(http.MethodPost, "/protected", nil)
	for _, c := range cookies {
		okReq.AddCookie(c)
	}
	okReq.Header.Set(CSRFHeaderName, loginResp.Data.Login.CSRFToken)
	okRec := httptest.NewRecorder()
	r.ServeHTTP(okRec, okReq)
	if okRec.Code != http.StatusOK {
		t.Fatalf("expected 200 with valid session + CSRF, got %d", okRec.Code)
	}
}

func TestMFATOTPChallengeAndAPIKey(t *testing.T) {
	store := NewInMemoryUserStore()
	hash, _ := HashPassword("strong-secret-password")
	key, err := totp.Generate(totp.GenerateOpts{Issuer: "Baseplate", AccountName: "mfa@example.com"})
	if err != nil {
		t.Fatalf("totp.Generate: %v", err)
	}
	uid := uuid.New()
	_ = store.CreateUser(context.Background(), UserRecord{
		ID:           uid,
		TenantID:     uuid.New(),
		UserType:     "staff",
		Email:        "mfa@example.com",
		PasswordHash: hash,
		TOTPSecret:   key.Secret(),
		TOTPEnabled:  true,
		IsActive:     true,
	})
	store.RegisterAPIKey("bp_test_key_123", uid, []string{"docs.showcase.view"})

	svc := NewService(store, nil, func(_ context.Context, _, _ string) ([]string, map[string]sdk.ScopeList, error) {
		return []string{"docs.showcase.view", "system.config.write"}, nil, nil
	})
	r := chi.NewRouter()
	r.Use(svc.SessionMiddleware)
	r.Post("/graphql/auth", svc.GraphQLHandler().ServeHTTP)
	r.With(svc.RequireAuth).Get("/check", func(w http.ResponseWriter, req *http.Request) {
		p, _ := PrincipalFromRequest(req.Context())
		writeJSON(w, http.StatusOK, p.Permissions)
	})

	// 1. Login triggers MFA challenge
	rec := postGQL(t, r, "/graphql/auth",
		`mutation($input: LoginInput!) { login(input: $input) { authenticated mfaRequired factors } }`,
		map[string]any{"input": map[string]string{"email": "mfa@example.com", "password": "strong-secret-password"}},
		nil, "")
	var chall struct {
		Data struct {
			Login struct {
				MFARequired bool `json:"mfaRequired"`
			} `json:"login"`
		} `json:"data"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &chall)
	if !chall.Data.Login.MFARequired {
		t.Fatalf("expected mfaRequired=true, got %s", rec.Body.String())
	}

	// 2. Complete MFA with TOTP code
	code, _ := totp.GenerateCode(key.Secret(), time.Now())
	mfaRec := postGQL(t, r, "/graphql/auth",
		`mutation($input: VerifyMfaInput!) { verifyMfa(input: $input) { authenticated csrfToken } }`,
		map[string]any{"input": map[string]string{"factor": "totp", "code": code}},
		rec.Result().Cookies(), "")
	if mfaRec.Code != http.StatusOK {
		t.Fatalf("expected 200 after MFA, got %d: %s", mfaRec.Code, mfaRec.Body.String())
	}
	var mfaResp struct {
		Data struct {
			VerifyMfa struct {
				Authenticated bool `json:"authenticated"`
			} `json:"verifyMfa"`
		} `json:"data"`
	}
	_ = json.Unmarshal(mfaRec.Body.Bytes(), &mfaResp)
	if !mfaResp.Data.VerifyMfa.Authenticated {
		t.Fatalf("expected authenticated after MFA, got %s", mfaRec.Body.String())
	}

	// 3. API Key authentication scopes permissions
	apiReq := httptest.NewRequest(http.MethodGet, "/check", nil)
	apiReq.Header.Set("Authorization", "Bearer bp_test_key_123")
	apiRec := httptest.NewRecorder()
	r.ServeHTTP(apiRec, apiReq)
	if apiRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for API key, got %d", apiRec.Code)
	}
	var perms []string
	_ = json.Unmarshal(apiRec.Body.Bytes(), &perms)
	if len(perms) != 1 || perms[0] != "docs.showcase.view" {
		t.Fatalf("expected scoped API key perms [docs.showcase.view], got %v", perms)
	}
}

func TestSessionRefresh(t *testing.T) {
	store := NewInMemoryUserStore()
	hash, err := HashPassword("correct-horse-battery-staple")
	if err != nil {
		t.Fatalf("HashPassword: %v", err)
	}
	_ = store.CreateUser(context.Background(), UserRecord{
		ID:           uuid.New(),
		TenantID:     uuid.New(),
		UserType:     "staff",
		Email:        "refresh@example.com",
		PasswordHash: hash,
		IsActive:     true,
	})
	svc := NewService(store, nil, func(_ context.Context, _, _ string) ([]string, map[string]sdk.ScopeList, error) {
		return []string{"docs.showcase.view"}, nil, nil
	})
	r := chi.NewRouter()
	r.Use(svc.SessionMiddleware)
	r.Post("/graphql/auth", svc.GraphQLHandler().ServeHTTP)

	// 1. Refresh without session -> UNAUTHENTICATED
	unauthRec := postGQL(t, r, "/graphql/auth", `mutation { refreshSession { authenticated } }`, nil, nil, "")
	var unauthResp struct {
		Errors []struct {
			Extensions map[string]any `json:"extensions"`
		} `json:"errors"`
	}
	_ = json.Unmarshal(unauthRec.Body.Bytes(), &unauthResp)
	if len(unauthResp.Errors) == 0 || unauthResp.Errors[0].Extensions["code"] != "UNAUTHENTICATED" {
		t.Fatalf("expected UNAUTHENTICATED without session, got %s", unauthRec.Body.String())
	}

	// 2. Login
	loginRec := postGQL(t, r, "/graphql/auth",
		`mutation($input: LoginInput!) { login(input: $input) { authenticated csrfToken } }`,
		map[string]any{"input": map[string]string{"email": "refresh@example.com", "password": "correct-horse-battery-staple"}},
		nil, "")
	var loginResp struct {
		Data struct {
			Login struct {
				CSRFToken string `json:"csrfToken"`
			} `json:"login"`
		} `json:"data"`
	}
	_ = json.Unmarshal(loginRec.Body.Bytes(), &loginResp)
	cookies := loginRec.Result().Cookies()

	// 3. Refresh without CSRF -> FORBIDDEN
	noCSRFRec := postGQL(t, r, "/graphql/auth", `mutation { refreshSession { authenticated } }`, nil, cookies, "")
	var noCSRFResp struct {
		Errors []struct {
			Extensions map[string]any `json:"extensions"`
		} `json:"errors"`
	}
	_ = json.Unmarshal(noCSRFRec.Body.Bytes(), &noCSRFResp)
	if len(noCSRFResp.Errors) == 0 || noCSRFResp.Errors[0].Extensions["code"] != "FORBIDDEN" {
		t.Fatalf("expected FORBIDDEN without CSRF, got %s", noCSRFRec.Body.String())
	}

	// 4. Refresh with valid session + CSRF -> authenticated: true
	okRec := postGQL(t, r, "/graphql/auth", `mutation { refreshSession { authenticated } }`, nil, cookies, loginResp.Data.Login.CSRFToken)
	var okResp struct {
		Data struct {
			RefreshSession struct {
				Authenticated bool `json:"authenticated"`
			} `json:"refreshSession"`
		} `json:"data"`
	}
	_ = json.Unmarshal(okRec.Body.Bytes(), &okResp)
	if !okResp.Data.RefreshSession.Authenticated {
		t.Fatalf("expected authenticated refresh, got %s", okRec.Body.String())
	}

	// 5. Logout invalidates session; subsequent refresh -> UNAUTHENTICATED
	logoutRec := postGQL(t, r, "/graphql/auth", `mutation { logout { ok } }`, nil, okRec.Result().Cookies(), loginResp.Data.Login.CSRFToken)
	if logoutRec.Code != http.StatusOK {
		t.Fatalf("expected 200 logout, got %d", logoutRec.Code)
	}
	afterLogoutRec := postGQL(t, r, "/graphql/auth", `mutation { refreshSession { authenticated } }`, nil, okRec.Result().Cookies(), loginResp.Data.Login.CSRFToken)
	var afterResp struct {
		Errors []struct {
			Extensions map[string]any `json:"extensions"`
		} `json:"errors"`
	}
	_ = json.Unmarshal(afterLogoutRec.Body.Bytes(), &afterResp)
	if len(afterResp.Errors) == 0 || afterResp.Errors[0].Extensions["code"] != "UNAUTHENTICATED" {
		t.Fatalf("expected UNAUTHENTICATED after logout, got %s", afterLogoutRec.Body.String())
	}
}
