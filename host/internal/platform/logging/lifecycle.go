package logging

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"gocloud.dev/blob"
	_ "gocloud.dev/blob/fileblob"
)

// MaintenanceSummary reports the result of a rotation/compression/stashing/pruning run.
type MaintenanceSummary struct {
	Compressed int `json:"compressed"`
	Stashed    int `json:"stashed"`
	PurgedDB   int `json:"purgedDb"`
	PurgedCold int `json:"purgedCold"`
}

// RunMaintenance executes delayed compression, cold stashing, DB partition retention, and cold purge.
func (m *Manager) RunMaintenance(ctx context.Context) (MaintenanceSummary, error) {
	cfg := m.Config()
	var sum MaintenanceSummary
	now := time.Now().UTC()

	// 1. Compress any rotated uncompressed files older than CompressAfterHours
	if cfg.Compression == "gzip" {
		compressBefore := now.Add(-time.Duration(cfg.CompressAfterHours) * time.Hour)
		_ = filepath.WalkDir(cfg.LocalDir, func(p string, d os.DirEntry, err error) error {
			if err != nil || d.IsDir() {
				return nil
			}
			if strings.Contains(filepath.ToSlash(p), "/archive/") {
				return nil
			}
			name := d.Name()
			if strings.HasPrefix(name, "current.") || strings.HasSuffix(name, ".gz") || strings.HasSuffix(name, ".tmp") {
				return nil
			}
			info, err := d.Info()
			if err != nil || info.ModTime().After(compressBefore) {
				return nil
			}
			if _, err := compressGzipFile(p); err == nil {
				sum.Compressed++
			}
			return nil
		})
	}

	// 2. Stash rotated/compressed files older than StashAfterDays to configured cold storage
	if cfg.StashEnabled {
		stashBefore := now.Add(-time.Duration(cfg.StashAfterDays) * 24 * time.Hour)
		_ = filepath.WalkDir(cfg.LocalDir, func(p string, d os.DirEntry, err error) error {
			if err != nil || d.IsDir() {
				return nil
			}
			if strings.Contains(filepath.ToSlash(p), "/archive/") {
				return nil
			}
			name := d.Name()
			if strings.HasPrefix(name, "current.") || strings.HasSuffix(name, ".tmp") {
				return nil
			}
			info, err := d.Info()
			if err != nil || info.ModTime().After(stashBefore) {
				return nil
			}
			if err := m.stashFile(ctx, p, info.ModTime(), cfg); err == nil {
				sum.Stashed++
			}
			return nil
		})
	}

	// 3. Prune expired DB logs older than DBRetentionDays
	if m.db.pool != nil && cfg.DBRetentionDays > 0 {
		cutoff := now.Add(-time.Duration(cfg.DBRetentionDays) * 24 * time.Hour)
		tag, err := m.db.pool.Exec(ctx, `DELETE FROM platform.system_logs WHERE ts < $1`, cutoff)
		if err == nil {
			sum.PurgedDB = int(tag.RowsAffected())
		}
	}

	// 4. Prune expired cold archives older than ColdRetentionDays
	if cfg.ColdRetentionDays > 0 {
		coldCutoff := now.Add(-time.Duration(cfg.ColdRetentionDays) * 24 * time.Hour)
		if m.db.pool != nil {
			tag, err := m.db.pool.Exec(ctx, `DELETE FROM platform.log_archives WHERE created_at < $1`, coldCutoff)
			if err == nil {
				sum.PurgedCold = int(tag.RowsAffected())
			}
		}
	}

	return sum, nil
}

func (m *Manager) stashFile(ctx context.Context, srcPath string, modTime time.Time, cfg Config) error {
	if cfg.Compression == "gzip" && !strings.HasSuffix(srcPath, ".gz") {
		compressed, err := compressGzipFile(srcPath)
		if err != nil {
			return err
		}
		srcPath = compressed
	}

	rel, err := filepath.Rel(cfg.LocalDir, srcPath)
	if err != nil {
		rel = filepath.Base(srcPath)
	}
	parts := strings.Split(filepath.ToSlash(rel), "/")
	category := "app"
	if len(parts) > 1 && parts[0] != "" {
		category = parts[0]
	}

	f, err := os.Open(srcPath)
	if err != nil {
		return err
	}
	defer f.Close()

	h := sha256.New()
	sizeBytes, err := io.Copy(h, f)
	if err != nil {
		return err
	}
	shaHex := hex.EncodeToString(h.Sum(nil))
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return err
	}

	key := fmt.Sprintf("%s/%s/%s", modTime.UTC().Format("2006/01/02"), category, filepath.Base(srcPath))
	storageURI, err := uploadToColdStore(ctx, cfg, key, f)
	if err != nil {
		return err
	}

	comp := "none"
	if strings.HasSuffix(srcPath, ".gz") {
		comp = "gzip"
	}
	entry := ArchiveEntry{
		ID:          uuid.NewString(),
		Category:    category,
		Source:      "file",
		StartTS:     modTime.UTC(),
		EndTS:       modTime.UTC(),
		RecordCount: 0,
		SizeBytes:   sizeBytes,
		Compression: comp,
		SHA256:      shaHex,
		StorageURI:  storageURI,
		CreatedAt:   time.Now().UTC(),
	}
	if err := m.db.recordArchive(ctx, entry); err != nil {
		return err
	}

	if cfg.DeleteLocalAfterStash {
		_ = os.Remove(srcPath)
	}
	return nil
}

func uploadToColdStore(ctx context.Context, cfg Config, key string, r io.Reader) (string, error) {
	if cfg.StashDestination == "" || cfg.StashDestination == "local_archive" {
		absDir, err := filepath.Abs(cfg.StashURI)
		if err != nil {
			return "", err
		}
		if err := os.MkdirAll(absDir, 0o755); err != nil {
			return "", err
		}
		u := url.URL{Scheme: "file", Path: filepath.ToSlash(absDir), RawQuery: "no_tmp_dir=true"}
		b, err := blob.OpenBucket(ctx, u.String())
		if err != nil {
			return "", err
		}
		defer b.Close()
		w, err := b.NewWriter(ctx, key, nil)
		if err != nil {
			return "", err
		}
		if _, err := io.Copy(w, r); err != nil {
			_ = w.Close()
			return "", err
		}
		if err := w.Close(); err != nil {
			return "", err
		}
		return filepath.ToSlash(filepath.Join(cfg.StashURI, key)), nil
	}

	b, err := blob.OpenBucket(ctx, cfg.StashURI)
	if err != nil {
		return "", err
	}
	defer b.Close()
	w, err := b.NewWriter(ctx, key, nil)
	if err != nil {
		return "", err
	}
	if _, err := io.Copy(w, r); err != nil {
		_ = w.Close()
		return "", err
	}
	if err := w.Close(); err != nil {
		return "", err
	}
	return strings.TrimRight(cfg.StashURI, "/") + "/" + key, nil
}
