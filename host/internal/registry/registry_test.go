package registry

import (
	"crypto/ed25519"
	"crypto/rand"
	"os"
	"path/filepath"
	"testing"
)

func TestDiscoverBinariesAndVerifyEd25519(t *testing.T) {
	tmp := t.TempDir()

	// Non-executable file, .tmp file, .sha256 file, and hidden file should be skipped.
	for _, name := range []string{".hidden", "mod.tmp", "mod.sha256", "nonexec"} {
		if err := os.WriteFile(filepath.Join(tmp, name), []byte("skip"), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	binPath := filepath.Join(tmp, "reporting")
	content := []byte("fake-binary-payload")
	if err := os.WriteFile(binPath, content, 0o755); err != nil {
		t.Fatal(err)
	}

	entries, err := DiscoverBinaries(tmp)
	if err != nil {
		t.Fatalf("DiscoverBinaries: %v", err)
	}
	if len(entries) != 1 || entries[0].ID != "reporting" {
		t.Fatalf("unexpected entries: %+v", entries)
	}
	if len(entries[0].HexSum) != 64 {
		t.Fatalf("unexpected sha256 hex length: %d", len(entries[0].HexSum))
	}

	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	sig := ed25519.Sign(priv, entries[0].Checksum)
	if !VerifyEd25519(pub, entries[0].Checksum, sig) {
		t.Fatal("expected valid Ed25519 signature")
	}
	if VerifyEd25519(pub, entries[0].Checksum, []byte("short")) {
		t.Fatal("expected invalid short signature to fail")
	}
}
