package sdk

import (
	"context"
	"testing"
	"testing/fstest"

	"github.com/cedar-policy/cedar-go"
)

func TestAuthorizerPermitAndForbid(t *testing.T) {
	fsys := fstest.MapFS{
		"policies/docs.cedar": &fstest.MapFile{
			Data: []byte(`
forbid (principal, action, resource)
when {
  context.permission == "docs.node.write" &&
  resource.verified == true &&
  resource.locked == true
};
`),
		},
	}

	authz, err := NewAuthorizer(fsys)
	if err != nil {
		t.Fatalf("NewAuthorizer: %v", err)
	}

	principal := Principal{
		UserID:      "u-1",
		TenantID:    "t-1",
		UserType:    "staff",
		Permissions: []string{"docs.showcase.view", "docs.node.write"},
		PermissionScopes: map[string]ScopeList{
			"docs.node.write": {Global: false, ScopeIDs: []string{"branch-a"}},
		},
	}

	ctx := context.Background()

	if !authz.AllowOperation(ctx, principal, "docs.showcase.view") {
		t.Fatal("expected docs.showcase.view operation to be allowed")
	}
	if authz.AllowOperation(ctx, principal, "clinic.patient.write") {
		t.Fatal("expected clinic.patient.write operation to be denied")
	}

	// Unlocked record -> permitted
	if !authz.AuthorizeRecord(ctx, principal, "docs.node.write", "docs.node.write", "DocNode", "n-1", map[string]cedar.Value{
		"verified": cedar.Boolean(true),
		"locked":   cedar.Boolean(false),
	}, nil) {
		t.Fatal("expected unlocked record to be allowed")
	}

	// Verified & locked record -> forbidden by module cedar policy
	if authz.AuthorizeRecord(ctx, principal, "docs.node.write", "docs.node.write", "DocNode", "n-1", map[string]cedar.Value{
		"verified": cedar.Boolean(true),
		"locked":   cedar.Boolean(true),
	}, nil) {
		t.Fatal("expected verified+locked record to be forbidden")
	}

	global, scopes, ok := principal.AllowedScopes("docs.node.write")
	if !ok || global || len(scopes) != 1 || scopes[0] != "branch-a" {
		t.Fatalf("unexpected AllowedScopes: global=%v scopes=%v ok=%v", global, scopes, ok)
	}
}
