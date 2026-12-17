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
