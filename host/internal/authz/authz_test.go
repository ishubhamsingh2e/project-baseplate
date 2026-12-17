package authz

import (
	"context"
	"testing"

	"github.com/project-baseplate/baseplate/sdk/go"
)

func TestAuthzInMemorySyncAndResolve(t *testing.T) {
	svc, err := NewService(nil, nil)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}

	if err := svc.SyncPermissions(context.Background(), "reporting", []PermissionSpec{
		{Key: "reporting.view", Description: "View reports"},
		{Key: "reporting.export", Description: "Export reports"},
	}); err != nil {
		t.Fatalf("SyncPermissions: %v", err)
	}

	svc.GrantInMemory("user-1", map[string]sdk.ScopeList{
		"reporting.view":   {Global: true},
		"reporting.export": {ScopeIDs: []string{"branch-1"}},
	})

	perms, scopes, err := svc.ResolveEffective(context.Background(), "tenant-1", "user-1")
	if err != nil {
		t.Fatalf("ResolveEffective: %v", err)
	}
	if len(perms) != 2 || perms[0] != "reporting.export" || perms[1] != "reporting.view" {
		t.Fatalf("unexpected sorted perms: %v", perms)
	}
	if !scopes["reporting.view"].Global {
		t.Fatal("expected reporting.view to have Global=true")
	}
	if len(scopes["reporting.export"].ScopeIDs) != 1 || scopes["reporting.export"].ScopeIDs[0] != "branch-1" {
		t.Fatalf("unexpected scope list: %+v", scopes["reporting.export"])
	}
}
