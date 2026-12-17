package sdk

import (
	"testing"
)

func TestDataScopePredicate(t *testing.T) {
	p := Principal{
		Permissions: []string{"orders.read", "orders.branch"},
		PermissionScopes: map[string]ScopeList{
			"orders.read":   {Global: true},
			"orders.branch": {ScopeIDs: []string{"branch-1", "branch-2"}},
		},
	}

	clause, args, ok := DataScopePredicate(p, "orders.read", "branch_id", 2)
	if !ok || clause != "TRUE" || len(args) != 0 {
		t.Fatalf("unexpected global predicate: clause=%q args=%v ok=%v", clause, args, ok)
	}

	clause, args, ok = DataScopePredicate(p, "orders.branch", "branch_id", 2)
	if !ok || clause != "branch_id = ANY($2)" || len(args) != 1 {
		t.Fatalf("unexpected scoped predicate: clause=%q args=%v ok=%v", clause, args, ok)
	}

	if _, _, ok := DataScopePredicate(p, "orders.delete", "branch_id", 2); ok {
		t.Fatal("expected ungranted permission to return ok=false")
	}
}

func TestCursorAndCompileFilterAST(t *testing.T) {
	tok := EncodeCursor("2026-12-16T00:00:00Z", "id-99")
	ts, id, err := DecodeCursor(tok)
	if err != nil || ts != "2026-12-16T00:00:00Z" || id != "id-99" {
		t.Fatalf("DecodeCursor: ts=%q id=%q err=%v", ts, id, err)
	}

	allowed := map[string]string{"name": "t.name", "createdAt": "t.created_at"}
	clauses, args, err := CompileFilterAST(`[{"field":"name","op":"contains","value":"acme"},{"field":"createdAt","op":"gte","value":"2026-01-01"}]`, allowed, 3)
	if err != nil {
		t.Fatalf("CompileFilterAST: %v", err)
	}
	if len(clauses) != 2 || clauses[0] != "t.name ILIKE $3" || clauses[1] != "t.created_at >= $4" {
		t.Fatalf("unexpected clauses: %v", clauses)
	}
	if len(args) != 2 || args[0] != "%acme%" || args[1] != "2026-01-01" {
		t.Fatalf("unexpected args: %v", args)
	}

	if _, _, err := CompileFilterAST(`[{"field":"password_hash","op":"eq","value":"x"}]`, allowed, 1); err == nil {
		t.Fatal("expected disallowed field to return error")
	}
}
