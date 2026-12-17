package system

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/project-baseplate/baseplate/host/internal/auth"
	"github.com/project-baseplate/baseplate/host/internal/config"
	"github.com/project-baseplate/baseplate/host/internal/supervisor"
	"github.com/project-baseplate/baseplate/sdk/go"
)

type stubModules struct{}

func (stubModules) Statuses() []supervisor.ModuleStatus {
	return []supervisor.ModuleStatus{{ID: "docs", Version: "0.2.0", State: supervisor.StateReady, PID: 12345, Running: true}}
}

func (stubModules) SetModuleEnabled(_ context.Context, _ string, _ bool) error {
	return nil
}

func newAuthedRouter(t *testing.T, perms []string) (chi.Router, []*http.Cookie, string) {
	t.Helper()
	store := auth.NewInMemoryUserStore()
	hash, _ := auth.HashPassword("super-secret-password")
	_ = store.CreateUser(context.Background(), auth.UserRecord{
		ID:           uuid.MustParse("11111111-1111-1111-1111-111111111111"),
		TenantID:     uuid.MustParse("22222222-2222-2222-2222-222222222222"),
		UserType:     "staff",
		Email:        "admin@test.local",
		PasswordHash: hash,
		IsActive:     true,
	})
	authSvc := auth.NewService(store, nil, func(_ context.Context, _, _ string) ([]string, map[string]sdk.ScopeList, error) {
		return perms, nil, nil
	})

	cfg := config.Config{BindAddr: "0.0.0.0:8080", Environment: "test", LogLevel: "info", ModulesDir: "./dist/modules", DataDir: "./dist"}
	sysSvc := NewService(nil, cfg, nil, nil, stubModules{})

	r := chi.NewRouter()
	r.Use(authSvc.SessionMiddleware)
	r.Post("/graphql/auth", authSvc.GraphQLHandler().ServeHTTP)
	r.With(authSvc.RequireAuth).Post("/graphql/system", sysSvc.GraphQLHandler(nil).ServeHTTP)

	loginBody, _ := json.Marshal(map[string]any{
		"query": `mutation($input: LoginInput!) { login(input: $input) { authenticated csrfToken } }`,
		"variables": map[string]any{
			"input": map[string]string{
				"email":    "admin@test.local",
				"password": "super-secret-password",
			},
		},
	})
	loginReq := httptest.NewRequest(http.MethodPost, "/graphql/auth", bytes.NewReader(loginBody))
	loginReq.Header.Set("Content-Type", "application/json")
	loginRec := httptest.NewRecorder()
	r.ServeHTTP(loginRec, loginReq)
	if loginRec.Code != http.StatusOK {
		t.Fatalf("login failed: %d %s", loginRec.Code, loginRec.Body.String())
	}
	var resp struct {
		Data struct {
			Login struct {
				Authenticated bool   `json:"authenticated"`
				CSRFToken     string `json:"csrfToken"`
			} `json:"login"`
		} `json:"data"`
	}
	_ = json.Unmarshal(loginRec.Body.Bytes(), &resp)
	if !resp.Data.Login.Authenticated || resp.Data.Login.CSRFToken == "" {
		t.Fatalf("expected authenticated login, got %s", loginRec.Body.String())
	}
	return r, loginRec.Result().Cookies(), resp.Data.Login.CSRFToken
}

func TestPermissionEnforcementAndSettingsRoundTrip(t *testing.T) {
	// User with only system.config.read cannot write settings.
	r, cookies, csrf := newAuthedRouter(t, []string{"system.config.read"})

	getBody, _ := json.Marshal(map[string]any{
		"query": `query { settings(namespace: "system") }`,
	})
	getReq := httptest.NewRequest(http.MethodPost, "/graphql/system", bytes.NewReader(getBody))
	getReq.Header.Set("Content-Type", "application/json")
	getReq.Header.Set(auth.CSRFHeaderName, csrf)
	for _, c := range cookies {
		getReq.AddCookie(c)
	}
	getRec := httptest.NewRecorder()
	r.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on read, got %d", getRec.Code)
	}
	var getResp struct {
		Data   map[string]any `json:"data"`
		Errors []any          `json:"errors"`
	}
	_ = json.Unmarshal(getRec.Body.Bytes(), &getResp)
	if len(getResp.Errors) > 0 {
		t.Fatalf("unexpected GraphQL errors on read: %v", getResp.Errors)
	}

	putBody, _ := json.Marshal(map[string]any{
		"query": `mutation($ns: String!, $data: String!) { updateSettings(namespace: $ns, data: $data) }`,
		"variables": map[string]any{
			"ns":   "system",
			"data": `{"supportEmail":"ops@test.local"}`,
		},
	})
	putReq := httptest.NewRequest(http.MethodPost, "/graphql/system", bytes.NewReader(putBody))
	putReq.Header.Set("Content-Type", "application/json")
	putReq.Header.Set(auth.CSRFHeaderName, csrf)
	for _, c := range cookies {
		putReq.AddCookie(c)
	}
	putRec := httptest.NewRecorder()
	r.ServeHTTP(putRec, putReq)
	var putResp struct {
		Errors []struct {
			Extensions map[string]any `json:"extensions"`
		} `json:"errors"`
	}
	_ = json.Unmarshal(putRec.Body.Bytes(), &putResp)
	if len(putResp.Errors) == 0 || putResp.Errors[0].Extensions["code"] != "FORBIDDEN" {
		t.Fatalf("expected FORBIDDEN on write without system.config.write, got %s", putRec.Body.String())
	}
}

func TestDefaultSettingsMasking(t *testing.T) {
	cfg := config.Config{Environment: "test"}
	svc := NewService(nil, cfg, nil, nil, stubModules{})
	vals := svc.defaultSettings("notifications")
	vals["smtpPass"] = "hunter2"
	maskSettingSecrets("notifications", vals)
	if vals["smtpPass"] != "********" {
		t.Fatalf("expected masked smtpPass, got %v", vals["smtpPass"])
	}
	b, _ := json.Marshal(vals)
	if bytes.Contains(b, []byte("hunter2")) {
		t.Fatalf("secret leaked in marshaled JSON")
	}
}
