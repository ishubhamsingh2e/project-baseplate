package files

import (
	"bytes"
	"context"
	"io"
	"net/url"
	"strconv"
	"testing"
	"time"
)

func TestLocalBlobStorageAndSignedURL(t *testing.T) {
	ctx := context.Background()
	secret := []byte("test-signing-key")
	store, err := OpenLocal(ctx, t.TempDir(), secret)
	if err != nil {
		t.Fatalf("OpenLocal: %v", err)
	}
	defer func() { _ = store.Close() }()

	if err := store.Put(ctx, "reports/test.txt", bytes.NewBufferString("hello-baseplate"), Meta{ContentType: "text/plain"}); err != nil {
		t.Fatalf("Put: %v", err)
	}

	rc, err := store.Open(ctx, "reports/test.txt")
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	got, _ := io.ReadAll(rc)
	_ = rc.Close()
	if string(got) != "hello-baseplate" {
		t.Fatalf("expected hello-baseplate, got %q", string(got))
	}

	signed, err := store.SignedURL(ctx, "reports/test.txt", 5*time.Minute)
	if err != nil {
		t.Fatalf("SignedURL: %v", err)
	}
	u, err := url.Parse(signed)
	if err != nil {
		t.Fatalf("parse signed url: %v", err)
	}
	exp, _ := strconv.ParseInt(u.Query().Get("exp"), 10, 64)
	if !VerifyKey(secret, u.Query().Get("key"), exp, u.Query().Get("sig")) {
		t.Fatal("expected valid signed URL signature")
	}
	if VerifyKey(secret, "reports/other.txt", exp, u.Query().Get("sig")) {
		t.Fatal("expected tampered key to fail signature check")
	}
}
