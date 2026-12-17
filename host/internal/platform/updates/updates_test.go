package updates

import (
	"context"
	"testing"
)

func TestRecordAndRollbackReleaseInMemory(t *testing.T) {
	ctx := context.Background()
	mgr := NewManager(nil, t.TempDir(), nil, nil)

	v1, err := mgr.RecordManualRelease(ctx, ReleaseRecord{
		TargetKind:   "module",
		TargetID:     "docs",
		Version:      "0.1.0",
		ReleaseNotes: "Initial release",
		InstalledBy:  "admin@local",
	})
	if err != nil {
		t.Fatalf("RecordManualRelease v1: %v", err)
	}

	_, err = mgr.RecordManualRelease(ctx, ReleaseRecord{
		TargetKind:   "module",
		TargetID:     "docs",
		Version:      "0.2.0",
		ReleaseNotes: "Added GraphQL Explorer",
		InstalledBy:  "admin@local",
	})
	if err != nil {
		t.Fatalf("RecordManualRelease v2: %v", err)
	}

	restored, err := mgr.RollbackRelease(ctx, v1.ID, "admin@local")
	if err != nil {
		t.Fatalf("RollbackRelease: %v", err)
	}
	if restored.Version != "0.1.0" || restored.PreviousVersion != "0.2.0" {
		t.Fatalf("unexpected restored release: %+v", restored)
	}
}
