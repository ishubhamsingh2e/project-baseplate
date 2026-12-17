package plugins

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/project-baseplate/baseplate/host/internal/registry"
	"github.com/project-baseplate/baseplate/sdk/go"
	"gopkg.in/yaml.v3"
)

var (
	ErrUntrustedSignature = errors.New("plugin signature verification failed")
	ErrChecksumMismatch   = errors.New("plugin binary SHA-256 checksum mismatch")
)

// VerifiedPackage represents a signature- and checksum-verified unpacked .plugin archive.
type VerifiedPackage struct {
	Manifest   sdk.ModuleYAML
	BinaryPath string
	SHA256Hex  string
}

// VerifyAndUnpack validates SHA256SUMS.sig against trustedPubKeys, verifies the target
// OS/arch binary's SHA-256 checksum, and unpacks it into destDir.
func VerifyAndUnpack(archivePath, destDir string, trustedPubKeys []ed25519.PublicKey) (*VerifiedPackage, error) {
	f, err := os.Open(archivePath)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	gz, err := gzip.NewReader(f)
	if err != nil {
		return nil, fmt.Errorf("open gzip: %w", err)
	}
	defer gz.Close()

	tr := tar.NewReader(gz)
	files := make(map[string][]byte)
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("read tar: %w", err)
		}
		if hdr.Typeflag != tar.TypeReg {
			continue
		}
		clean := filepath.ToSlash(filepath.Clean(hdr.Name))
		if strings.HasPrefix(clean, "..") {
			continue
		}
		data, err := io.ReadAll(io.LimitReader(tr, 256<<20))
		if err != nil {
			return nil, err
		}
		files[clean] = data
	}

	sumsRaw, okSums := files["SHA256SUMS"]
	sigRaw, okSig := files["SHA256SUMS.sig"]
	manifestRaw, okMan := files["manifest.yaml"]
	if !okSums || !okSig || !okMan {
		return nil, fmt.Errorf("incomplete .plugin package (requires manifest.yaml, SHA256SUMS, SHA256SUMS.sig)")
	}

	sigBytes, err := hex.DecodeString(strings.TrimSpace(string(sigRaw)))
	if err != nil {
		return nil, fmt.Errorf("%w: invalid signature hex", ErrUntrustedSignature)
	}
	trusted := false
	for _, pub := range trustedPubKeys {
		if registry.VerifyEd25519(pub, sumsRaw, sigBytes) {
			trusted = true
			break
		}
	}
	if !trusted {
		return nil, ErrUntrustedSignature
	}

	var manifest sdk.ModuleYAML
	if err := yaml.Unmarshal(manifestRaw, &manifest); err != nil {
		return nil, fmt.Errorf("parse manifest.yaml: %w", err)
	}
	if manifest.ID == "" || strings.ContainsAny(manifest.ID, `/\`) || strings.Contains(manifest.ID, "..") {
		return nil, fmt.Errorf("invalid manifest id %q", manifest.ID)
	}

	binRel := fmt.Sprintf("bin/%s-%s/%s", runtime.GOOS, runtime.GOARCH, manifest.ID)
	binBytes, ok := files[binRel]
	if !ok {
		return nil, fmt.Errorf("plugin does not contain binary for %s/%s (%s)", runtime.GOOS, runtime.GOARCH, binRel)
	}

	expectedHex := parseSHA256Line(string(sumsRaw), binRel)
	actualSum := sha256.Sum256(binBytes)
	actualHex := hex.EncodeToString(actualSum[:])
	if expectedHex == "" || !bytes.Equal([]byte(expectedHex), []byte(actualHex)) {
		return nil, fmt.Errorf("%w: got %s want %s", ErrChecksumMismatch, actualHex, expectedHex)
	}

	ext := ""
	if runtime.GOOS == "windows" {
		ext = ".exe"
	}
	outBin := filepath.Join(destDir, manifest.ID+ext)
	tmpBin := outBin + ".tmp"
	if err := os.MkdirAll(filepath.Dir(outBin), 0o755); err != nil {
		return nil, err
	}
	if err := os.WriteFile(tmpBin, binBytes, 0o755); err != nil {
		return nil, err
	}
	if err := os.Rename(tmpBin, outBin); err != nil {
		_ = os.Remove(tmpBin)
		return nil, err
	}

	return &VerifiedPackage{
		Manifest:   manifest,
		BinaryPath: outBin,
		SHA256Hex:  actualHex,
	}, nil
}

func parseSHA256Line(sums, target string) string {
	for _, line := range strings.Split(sums, "\n") {
		fields := strings.Fields(line)
		if len(fields) == 2 && fields[1] == target {
			return fields[0]
		}
	}
	return ""
}
