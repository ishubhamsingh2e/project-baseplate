package files

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"gocloud.dev/blob"
	_ "gocloud.dev/blob/fileblob"
)

// Meta describes uploaded file attributes.
type Meta struct {
	ContentType string
}

// Storage abstracts object storage over local disk, S3, GCS, and Azure.
type Storage interface {
	Put(ctx context.Context, key string, r io.Reader, meta Meta) error
	Open(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
	SignedURL(ctx context.Context, key string, ttl time.Duration) (string, error)
}

// BlobStorage implements Storage using gocloud.dev/blob.
type BlobStorage struct {
	bucket    *blob.Bucket
	signing   []byte
	isLocal   bool
	baseRoute string
}

// OpenLocal opens a local directory-backed gocloud.dev/blob bucket with HMAC-signed download URLs.
func OpenLocal(ctx context.Context, dir string, signingKey []byte) (*BlobStorage, error) {
	absDir, err := filepath.Abs(dir)
	if err != nil {
		return nil, fmt.Errorf("resolve storage dir: %w", err)
	}
	if err := os.MkdirAll(absDir, 0o755); err != nil {
		return nil, fmt.Errorf("create storage dir: %w", err)
	}
	u := url.URL{Scheme: "file", Path: filepath.ToSlash(absDir), RawQuery: "no_tmp_dir=true"}
	b, err := blob.OpenBucket(ctx, u.String())
	if err != nil {
		return nil, fmt.Errorf("open fileblob bucket: %w", err)
	}
	return &BlobStorage{
		bucket:    b,
		signing:   signingKey,
		isLocal:   true,
		baseRoute: "/files/download",
	}, nil
}

func (s *BlobStorage) Close() error {
	if s != nil && s.bucket != nil {
		return s.bucket.Close()
	}
	return nil
}

func (s *BlobStorage) Put(ctx context.Context, key string, r io.Reader, meta Meta) error {
	w, err := s.bucket.NewWriter(ctx, key, &blob.WriterOptions{
		ContentType: meta.ContentType,
	})
	if err != nil {
		return err
	}
	if _, err := io.Copy(w, r); err != nil {
		_ = w.Close()
		return err
	}
	return w.Close()
}

func (s *BlobStorage) Open(ctx context.Context, key string) (io.ReadCloser, error) {
	return s.bucket.NewReader(ctx, key, nil)
}

func (s *BlobStorage) Delete(ctx context.Context, key string) error {
	return s.bucket.Delete(ctx, key)
}

func (s *BlobStorage) SignedURL(ctx context.Context, key string, ttl time.Duration) (string, error) {
	if !s.isLocal {
		return s.bucket.SignedURL(ctx, key, &blob.SignedURLOptions{Expiry: ttl})
	}
	exp := time.Now().Add(ttl).Unix()
	sig := SignKey(s.signing, key, exp)
	q := url.Values{}
	q.Set("key", key)
	q.Set("exp", strconv.FormatInt(exp, 10))
	q.Set("sig", sig)
	return s.baseRoute + "?" + q.Encode(), nil
}

// SignKey produces an HMAC-SHA256 signature for local signed file URLs.
func SignKey(secret []byte, key string, exp int64) string {
	mac := hmac.New(sha256.New, secret)
	_, _ = fmt.Fprintf(mac, "%s|%d", key, exp)
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyKey validates a local signed file URL signature and expiry.
func VerifyKey(secret []byte, key string, exp int64, sig string) bool {
	if time.Now().Unix() > exp {
		return false
	}
	expected := SignKey(secret, key, exp)
	return hmac.Equal([]byte(expected), []byte(sig))
}

// OpenFromURL opens local file storage when storageURL is empty/file://,
// or opens an external gocloud.dev/blob bucket URL when configured.
func OpenFromURL(ctx context.Context, storageURL, localDir string, signingKey []byte) (*BlobStorage, error) {
	uStr := strings.TrimSpace(storageURL)
	if uStr == "" || strings.HasPrefix(uStr, "file://") {
		dir := localDir
		if strings.HasPrefix(uStr, "file://") {
			if parsed, err := url.Parse(uStr); err == nil && parsed.Path != "" {
				dir = parsed.Path
			}
		}
		return OpenLocal(ctx, dir, signingKey)
	}
	b, err := blob.OpenBucket(ctx, uStr)
	if err != nil {
		return nil, fmt.Errorf("open storage bucket %q: %w", uStr, err)
	}
	return &BlobStorage{
		bucket:    b,
		signing:   signingKey,
		isLocal:   false,
		baseRoute: "/files/download",
	}, nil
}

// TenantStorage adapts a Storage implementation for tenant-scoped gRPC host operations.
type TenantStorage struct {
	Backend Storage
}

// NewTenantStorage wraps a Storage backend (defaulting to LocalStorage when opened via OpenLocal).
func NewTenantStorage(backend Storage) *TenantStorage {
	return &TenantStorage{Backend: backend}
}

func (ts *TenantStorage) PutForTenant(ctx context.Context, _ string, key, contentType string, r io.Reader) (int64, error) {
	if ts == nil || ts.Backend == nil {
		return 0, fmt.Errorf("no storage backend configured")
	}
	var cw countingReader
	cw.r = r
	if err := ts.Backend.Put(ctx, key, &cw, Meta{ContentType: contentType}); err != nil {
		return 0, err
	}
	return cw.n, nil
}

func (ts *TenantStorage) SignedURLForTenant(ctx context.Context, _ string, key string, ttl time.Duration) (string, error) {
	if ts == nil || ts.Backend == nil {
		return "", nil
	}
	return ts.Backend.SignedURL(ctx, key, ttl)
}

func (ts *TenantStorage) DeleteForTenant(ctx context.Context, _ string, key string) (bool, error) {
	if ts == nil || ts.Backend == nil {
		return false, nil
	}
	if err := ts.Backend.Delete(ctx, key); err != nil {
		return false, err
	}
	return true, nil
}

type countingReader struct {
	r io.Reader
	n int64
}

func (c *countingReader) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.n += int64(n)
	return n, err
}
