package gateway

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
	"github.com/project-baseplate/baseplate/host/internal/authz"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

const testSDL = `
directive @requires(perm: String!) on FIELD_DEFINITION

type Employee {
  id: ID!
  name: String!
  salary: Int! @requires(perm: "hr.salary.read")
}

type Query {
  employees: [Employee!]! @requires(perm: "hr.employee.read")
}
`

func TestSDLValidationRejectsMissingOrUndeclaredRequires(t *testing.T) {
	az, err := authz.NewService(nil, nil)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	gw := New(az)

	badMissing := `
directive @requires(perm: String!) on FIELD_DEFINITION
type Query { ping: String! }
`
	if err := gw.RegisterModule("bad1", badMissing, nil, nil); err == nil {
		t.Fatal("expected error for root field missing @requires")
	}

	badUndeclared := `
directive @requires(perm: String!) on FIELD_DEFINITION
type Query { ping: String! @requires(perm: "bad.undeclared") }
`
	if err := gw.RegisterModule("bad2", badUndeclared, []string{"bad.other"}, nil); err == nil {
		t.Fatal("expected error for undeclared permission")
	}

	if err := gw.RegisterModule("hr", testSDL, []string{"hr.employee.read", "hr.salary.read"}, func(_ context.Context, _ *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
		return &platformv1.ExecuteResponse{ResponseJson: []byte(`{"data":{"employees":[]}}`)}, nil
	}); err != nil {
		t.Fatalf("expected valid SDL registration, got: %v", err)
	}
}

func TestGatewayASTPermissionPreFlightAndExecution(t *testing.T) {
	az, err := authz.NewService(nil, nil)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	uid := uuid.New()
	az.GrantInMemory(uid.String(), map[string]sdk.ScopeList{
		"hr.employee.read": {Global: true},
	})

	gw := New(az)
	if err := gw.RegisterModule("hr", testSDL, []string{"hr.employee.read", "hr.salary.read"}, func(_ context.Context, _ *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
		return &platformv1.ExecuteResponse{ResponseJson: []byte(`{"data":{"employees":[{"id":"1","name":"Alice"}]}}`)}, nil
	}); err != nil {
		t.Fatalf("RegisterModule: %v", err)
	}

	userStore := auth.NewInMemoryUserStore()
	_ = userStore.CreateUser(context.Background(), auth.UserRecord{
		ID:       uid,
		TenantID: uuid.New(),
		UserType: "staff",
		Email:    "viewer@example.com",
		IsActive: true,
	})
	userStore.RegisterAPIKey("bp_viewer_key", uid, nil)
	authSvc := auth.NewService(userStore, nil, az.ResolveEffective)

	r := chi.NewRouter()
	r.With(authSvc.RequireAuth).Post("/graphql/{module}", gw.ServeHTTP)

	// 1. Selecting non-restricted field -> 200 OK
	q1, _ := json.Marshal(map[string]string{"query": `{ employees { id name } }`})
	req1 := httptest.NewRequest(http.MethodPost, "/graphql/hr", bytes.NewReader(q1))
	req1.Header.Set("Authorization", "Bearer bp_viewer_key")
	rec1 := httptest.NewRecorder()
	r.ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d: %s", rec1.Code, rec1.Body.String())
	}

	// 2. Selecting @requires("hr.salary.read") field via fragment without holding it -> 403 Forbidden
	q2, _ := json.Marshal(map[string]string{
		"query": `fragment Sal on Employee { salary } query { employees { id ...Sal } }`,
	})
	req2 := httptest.NewRequest(http.MethodPost, "/graphql/hr", bytes.NewReader(q2))
	req2.Header.Set("Authorization", "Bearer bp_viewer_key")
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden when selecting restricted field, got %d: %s", rec2.Code, rec2.Body.String())
	}
}
