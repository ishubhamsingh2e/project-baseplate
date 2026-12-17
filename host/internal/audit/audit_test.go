package audit

import (
	"context"
	"testing"
)

func TestAuditHashChainAndTamperDetection(t *testing.T) {
	svc := NewService(nil)
	ctx := context.Background()

	if err := svc.Record(ctx, "t-1", "u-1", "doc_nodes", "CREATE", "n-1", []byte(`{"name":"a"}`)); err != nil {
		t.Fatalf("Record 1: %v", err)
	}
	if err := svc.Record(ctx, "t-1", "u-1", "doc_nodes", "UPDATE", "n-1", []byte(`{"status":"ok"}`)); err != nil {
		t.Fatalf("Record 2: %v", err)
	}

	count, err := svc.VerifyChain(ctx)
	if err != nil || count != 2 {
		t.Fatalf("expected valid chain with 2 entries, got count=%d err=%v", count, err)
	}

	// Tamper with first entry's changed data
	svc.mem[0].ChangedData = []byte(`{"name":"tampered"}`)
	if _, err := svc.VerifyChain(ctx); err == nil {
		t.Fatal("expected VerifyChain to detect tampering")
	}
}
