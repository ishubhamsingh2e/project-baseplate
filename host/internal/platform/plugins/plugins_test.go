package plugins

import (
	"archive/tar"
	"compress/gzip"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestVerifyAndUnpackSignedPlugin(t *testing.T) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}

	tmp := t.TempDir()
	archivePath := filepath.Join(tmp, "demo-1.0.0.plugin")

	binData := []byte("#!/bin/sh\necho ok\n")
	binRel := fmt.Sprintf("bin/%s-%s/demo", runtime.GOOS, runtime.GOARCH)
	sum := sha256.Sum256(binData)
	sums := fmt.Sprintf("%s  %s\n", hex.EncodeToString(sum[:]), binRel)
	sig := hex.EncodeToString(ed25519.Sign(priv, []byte(sums)))

	writeTar := func(path string, sigData []byte) {
		f, _ := os.Create(path)
		gz := gzip.NewWriter(f)
		tw := tar.NewWriter(gz)
		add := func(name string, data []byte) {
			_ = tw.WriteHeader(&tar.Header{Name: name, Size: int64(len(data)), Mode: 0o644})
			_, _ = tw.Write(data)
		}
		add("manifest.yaml", []byte("id: demo\nname: Demo\nversion: 1.0.0\nsdk: 1\n"))
		add(binRel, binData)
		add("SHA256SUMS", []byte(sums))
		add("SHA256SUMS.sig", sigData)
		_ = tw.Close()
		_ = gz.Close()
		_ = f.Close()
	}

	writeTar(archivePath, []byte(sig))
	pkg, err := VerifyAndUnpack(archivePath, filepath.Join(tmp, "out"), []ed25519.PublicKey{pub})
	if err != nil {
		t.Fatalf("VerifyAndUnpack valid package: %v", err)
	}
	if pkg.Manifest.ID != "demo" || pkg.Manifest.Version != "1.0.0" {
		t.Fatalf("unexpected manifest: %+v", pkg.Manifest)
	}

	// Tampered signature must fail
	badArchive := filepath.Join(tmp, "bad.plugin")
	_, otherPriv, _ := ed25519.GenerateKey(rand.Reader)
	badSig := hex.EncodeToString(ed25519.Sign(otherPriv, []byte(sums)))
	writeTar(badArchive, []byte(badSig))
	if _, err := VerifyAndUnpack(badArchive, filepath.Join(tmp, "out2"), []ed25519.PublicKey{pub}); !errors.Is(err, ErrUntrustedSignature) {
		t.Fatalf("expected ErrUntrustedSignature, got: %v", err)
	}
}
