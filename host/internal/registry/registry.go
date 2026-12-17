package registry

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// BinaryEntry describes a discovered module binary on disk.
type BinaryEntry struct {
	ID       string
	Path     string
	Checksum []byte
	HexSum   string
}

// ComputeSHA256 computes the SHA-256 digest of filePath.
func ComputeSHA256(filePath string) ([]byte, error) {
	f, err := os.Open(filePath)
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", filePath, err)
	}
	defer f.Close()

	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return nil, fmt.Errorf("hash %s: %w", filePath, err)
	}
	return h.Sum(nil), nil
}

// VerifyEd25519 verifies sig over msg using pubKey.
func VerifyEd25519(pubKey ed25519.PublicKey, msg, sig []byte) bool {
	if len(pubKey) != ed25519.PublicKeySize || len(sig) != ed25519.SignatureSize {
		return false
	}
	return ed25519.Verify(pubKey, msg, sig)
}

// DiscoverBinaries scans dir for executable module binaries (excluding *.tmp and hidden files).
func DiscoverBinaries(dir string) ([]BinaryEntry, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("read modules dir %s: %w", dir, err)
	}

	var out []BinaryEntry
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		name := e.Name()
		if strings.HasPrefix(name, ".") || strings.HasSuffix(name, ".tmp") || strings.HasSuffix(name, ".sha256") {
			continue
		}
		fullPath := filepath.Join(dir, name)
		info, err := e.Info()
		if err != nil {
			continue
		}
		if info.Mode()&0o111 == 0 && !strings.HasSuffix(name, ".exe") {
			continue
		}
		sum, err := ComputeSHA256(fullPath)
		if err != nil {
			return nil, err
		}
		id := strings.TrimSuffix(name, ".exe")
		out = append(out, BinaryEntry{
			ID:       id,
			Path:     fullPath,
			Checksum: sum,
			HexSum:   hex.EncodeToString(sum),
		})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}
