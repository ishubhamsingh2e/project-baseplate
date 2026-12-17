package connectors

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"testing"
	"time"
)

type failingStorageAdapter struct {
	baseUnsupported
	id string
}

func (f *failingStorageAdapter) Descriptor() ConnectorDescriptor {
	return ConnectorDescriptor{ID: f.id, Name: f.id, Version: "1.0.0", Source: "builtin", Provides: []string{"storage"}}
}
func (f *failingStorageAdapter) Test(context.Context, json.RawMessage) error {
	return errors.New("primary down")
}
func (f *failingStorageAdapter) PutObject(context.Context, json.RawMessage, string, string, io.Reader) (int64, error) {
	return 0, errors.New("primary down")
}

func TestConnectionMaskingAndFallbackRouting(t *testing.T) {
	ctx := context.Background()
	mgr := NewManager(nil, "test-master-key")
	mgr.Register(&failingStorageAdapter{id: "failing_primary"})

	tmpDir := t.TempDir()
	fb, err := mgr.SaveConnection(ctx, "tenant-1", SaveConnectionInput{
		ConnectorID:  "local_disk",
		Capability:   "storage",
		Name:         "Fallback Local",
		SettingsJSON: `{"rootDir":"` + tmpDir + `","apiKey":"super-secret-value"}`,
		IsDefault:    false,
		Enabled:      true,
	})
	if err != nil {
		t.Fatalf("save fallback: %v", err)
	}
	if !bytes.Contains([]byte(fb.SettingsJSON), []byte("********")) {
		t.Fatalf("expected secret masking, got %s", fb.SettingsJSON)
	}

	_, err = mgr.SaveConnection(ctx, "tenant-1", SaveConnectionInput{
		ConnectorID:          "failing_primary",
		Capability:           "storage",
		Name:                 "Primary Failing",
		SettingsJSON:         `{}`,
		IsDefault:            true,
		FallbackConnectionID: fb.ID,
		Enabled:              true,
	})
	if err != nil {
		t.Fatalf("save primary: %v", err)
	}

	err = mgr.ResolveAndExecute(ctx, "tenant-1", "storage", func(a Adapter, s json.RawMessage) error {
		n, putErr := a.PutObject(ctx, s, "hello.txt", "text/plain", bytes.NewBufferString("world"))
		if putErr != nil {
			return putErr
		}
		if n != 5 {
			t.Fatalf("expected 5 bytes, got %d", n)
		}
		u, urlErr := a.SignedURL(ctx, s, "hello.txt", time.Minute)
		if urlErr != nil || u == "" {
			t.Fatalf("unexpected SignedURL: %v %q", urlErr, u)
		}
		return nil
	})
	if err != nil {
		t.Fatalf("ResolveAndExecute fallback failed: %v", err)
	}
}
