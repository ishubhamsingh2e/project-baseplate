package main

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/project-baseplate/baseplate/modules/docs"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

func TestDocsGraphQLAndCedarForbid(t *testing.T) {
	authz, err := sdk.NewAuthorizer(docs.ModuleFS)
	if err != nil {
		t.Fatalf("NewAuthorizer: %v", err)
	}
	srv := newDocsServer(authz)

	tenantID := uuid.NewString()
	branchA := uuid.NewString()
	branchB := uuid.NewString()

	admin := sdk.Principal{
		UserID:      uuid.NewString(),
		TenantID:    tenantID,
		UserType:    "staff",
		Permissions: []string{"docs.showcase.view", "docs.node.write"},
		PermissionScopes: map[string]sdk.ScopeList{
			"docs.showcase.view": {Global: true},
			"docs.node.write":    {Global: true},
		},
	}

	ctx := context.Background()

	// 1. Create an unlocked node in branchA and a locked+verified node in branchB
	createQ := `mutation($in: CreateDocNodeInput!) { createDocNode(input: $in) { id scopeId verified locked status } }`

	varsA, _ := json.Marshal(map[string]any{
		"in": map[string]any{
			"scopeId":  branchA,
			"name":     "edge-a",
			"cluster":  "us-east",
			"status":   "healthy",
			"cpuPct":   20,
			"ramPct":   40,
			"verified": true,
			"locked":   false,
		},
	})
	respA, err := srv.Execute(ctx, &platformv1.ExecuteRequest{
		Query:         createQ,
		VariablesJson: varsA,
		Principal:     admin.ToProto(),
	})
	if err != nil {
		t.Fatalf("create branchA node: %v", err)
	}
	var resA struct {
		Data struct {
			CreateDocNode struct {
				ID string `json:"id"`
			} `json:"createDocNode"`
		} `json:"data"`
		Errors []any `json:"errors"`
	}
	_ = json.Unmarshal(respA.ResponseJson, &resA)
	if len(resA.Errors) > 0 || resA.Data.CreateDocNode.ID == "" {
		t.Fatalf("unexpected createA error: %s", string(respA.ResponseJson))
	}

	varsB, _ := json.Marshal(map[string]any{
		"in": map[string]any{
			"scopeId":  branchB,
			"name":     "locked-b",
			"cluster":  "eu-west",
			"status":   "healthy",
			"cpuPct":   30,
			"ramPct":   50,
			"verified": true,
			"locked":   true,
		},
	})
	respB, err := srv.Execute(ctx, &platformv1.ExecuteRequest{
		Query:         createQ,
		VariablesJson: varsB,
		Principal:     admin.ToProto(),
	})
	if err != nil {
		t.Fatalf("create branchB node: %v", err)
	}
	var resB struct {
		Data struct {
			CreateDocNode struct {
				ID string `json:"id"`
			} `json:"createDocNode"`
		} `json:"data"`
	}
	_ = json.Unmarshal(respB.ResponseJson, &resB)

	// 2. Branch-A-only user lists docsNodes -> sees only branchA node
	branchAUser := sdk.Principal{
		UserID:      uuid.NewString(),
		TenantID:    tenantID,
		UserType:    "staff",
		Permissions: []string{"docs.showcase.view", "docs.node.write"},
		PermissionScopes: map[string]sdk.ScopeList{
			"docs.showcase.view": {Global: false, ScopeIDs: []string{branchA}},
			"docs.node.write":    {Global: false, ScopeIDs: []string{branchA}},
		},
	}
	listResp, err := srv.Execute(ctx, &platformv1.ExecuteRequest{
		Query:     `{ docsNodes(limit: 10) { id name scopeId } }`,
		Principal: branchAUser.ToProto(),
	})
	if err != nil {
		t.Fatalf("list docsNodes: %v", err)
	}
	var listRes struct {
		Data struct {
			DocsNodes []struct {
				ID   string `json:"id"`
				Name string `json:"name"`
			} `json:"docsNodes"`
		} `json:"data"`
	}
	_ = json.Unmarshal(listResp.ResponseJson, &listRes)
	if len(listRes.Data.DocsNodes) != 1 || listRes.Data.DocsNodes[0].Name != "edge-a" {
		t.Fatalf("expected only branchA node [edge-a], got %s", string(listResp.ResponseJson))
	}

	// 3. Updating unlocked branchA node succeeds
	updVarsA, _ := json.Marshal(map[string]any{"id": resA.Data.CreateDocNode.ID, "status": "maintenance"})
	updRespA, _ := srv.Execute(ctx, &platformv1.ExecuteRequest{
		Query:         `mutation($id: ID!, $status: String!) { updateDocNodeStatus(id: $id, status: $status) { id status } }`,
		VariablesJson: updVarsA,
		Principal:     admin.ToProto(),
	})
	var updCheckA struct {
		Errors []any `json:"errors"`
	}
	_ = json.Unmarshal(updRespA.ResponseJson, &updCheckA)
	if len(updCheckA.Errors) > 0 {
		t.Fatalf("expected unlocked update to succeed, got: %s", string(updRespA.ResponseJson))
	}

	// 4. Updating verified+locked branchB node is blocked by Cedar forbid policy
	updVarsB, _ := json.Marshal(map[string]any{"id": resB.Data.CreateDocNode.ID, "status": "maintenance"})
	updRespB, _ := srv.Execute(ctx, &platformv1.ExecuteRequest{
		Query:         `mutation($id: ID!, $status: String!) { updateDocNodeStatus(id: $id, status: $status) { id status } }`,
		VariablesJson: updVarsB,
		Principal:     admin.ToProto(),
	})
	var updCheckB struct {
		Errors []any `json:"errors"`
	}
	_ = json.Unmarshal(updRespB.ResponseJson, &updCheckB)
	if len(updCheckB.Errors) == 0 {
		t.Fatalf("expected Cedar forbid error for verified+locked node, got: %s", string(updRespB.ResponseJson))
	}
}
