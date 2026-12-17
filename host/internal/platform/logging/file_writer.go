package logging

import (
	"compress/gzip"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

type categoryFile struct {
	file      *os.File
	path      string
	size      int64
	bucketKey string
}

// FileWriter writes log lines to per-category files with automatic size & time division and gzip compression.
type FileWriter struct {
	mu      sync.Mutex
	streams map[string]*categoryFile
}

func newFileWriter() *FileWriter {
	return &FileWriter{
		streams: make(map[string]*categoryFile),
	}
}

func rotationBucket(now time.Time, interval string) string {
	now = now.UTC()
	switch interval {
	case "hourly":
		return now.Format("2006-01-02-15")
	case "weekly":
		year, week := now.ISOWeek()
		return fmt.Sprintf("%04d-W%02d", year, week)
	default:
		return now.Format("2006-01-02")
	}
}

func (fw *FileWriter) Write(rec Record, line []byte, cfg Config) error {
	fw.mu.Lock()
	defer fw.mu.Unlock()

	cat := rec.Category
	if cat == "" {
		cat = "app"
	}
	bucket := rotationBucket(rec.Timestamp, cfg.RotationInterval)
	maxBytes := int64(cfg.MaxFileSizeMB) * 1024 * 1024

	cf := fw.streams[cat]
	if cf != nil && (cf.bucketKey != bucket || (maxBytes > 0 && cf.size+int64(len(line)) > maxBytes)) {
		if err := fw.rotateLocked(cat, cf, cfg); err != nil {
			return err
		}
		cf = nil
	}

	if cf == nil {
		dir := filepath.Join(cfg.LocalDir, cat)
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return err
		}
		activePath := filepath.Join(dir, "current.jsonl")
		if cfg.Format == "logfmt" {
			activePath = filepath.Join(dir, "current.log")
		}
		f, err := os.OpenFile(activePath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
		if err != nil {
			return err
		}
		info, _ := f.Stat()
		var sz int64
		if info != nil {
			sz = info.Size()
		}
		cf = &categoryFile{
			file:      f,
			path:      activePath,
			size:      sz,
			bucketKey: bucket,
		}
		fw.streams[cat] = cf
	}

	n, err := cf.file.Write(line)
	cf.size += int64(n)
	return err
}

func (fw *FileWriter) rotateLocked(cat string, cf *categoryFile, cfg Config) error {
	if cf.file != nil {
		_ = cf.file.Close()
		cf.file = nil
	}
	delete(fw.streams, cat)

	ext := filepath.Ext(cf.path)
	dir := filepath.Dir(cf.path)
	rotatedName := fmt.Sprintf("%s-%s%s", cat, time.Now().UTC().Format("20060102T150405.000Z"), ext)
	rotatedPath := filepath.Join(dir, rotatedName)
	if err := os.Rename(cf.path, rotatedPath); err != nil {
		if !os.IsNotExist(err) {
			return err
		}
		return nil
	}

	if cfg.Compression == "gzip" && cfg.CompressAfterHours == 0 {
		go func(p string) {
			_, _ = compressGzipFile(p)
		}(rotatedPath)
	}
	enforceMaxHotFiles(dir, cfg.MaxHotFiles)
	return nil
}

func (fw *FileWriter) Close() error {
	fw.mu.Lock()
	defer fw.mu.Unlock()
	for cat, cf := range fw.streams {
		if cf.file != nil {
			_ = cf.file.Close()
		}
		delete(fw.streams, cat)
	}
	return nil
}

func compressGzipFile(srcPath string) (string, error) {
	if strings.HasSuffix(srcPath, ".gz") {
		return srcPath, nil
	}
	in, err := os.Open(srcPath)
	if err != nil {
		return "", err
	}
	srcInfo, _ := in.Stat()
	defer in.Close()

	dstPath := srcPath + ".gz"
	tmpPath := dstPath + ".tmp"
	out, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return "", err
	}
	gw := gzip.NewWriter(out)
	if _, err := io.Copy(gw, in); err != nil {
		_ = gw.Close()
		_ = out.Close()
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := gw.Close(); err != nil {
		_ = out.Close()
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := os.Rename(tmpPath, dstPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	if srcInfo != nil {
		_ = os.Chtimes(dstPath, srcInfo.ModTime(), srcInfo.ModTime())
	}
	_ = os.Remove(srcPath)
	return dstPath, nil
}

func enforceMaxHotFiles(dir string, maxFiles int) {
	if maxFiles <= 0 {
		return
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	type item struct {
		path string
		mod  time.Time
	}
	var rotated []item
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		name := e.Name()
		if strings.HasPrefix(name, "current.") || strings.HasSuffix(name, ".tmp") {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		rotated = append(rotated, item{path: filepath.Join(dir, name), mod: info.ModTime()})
	}
	if len(rotated) <= maxFiles {
		return
	}
	sort.Slice(rotated, func(i, j int) bool { return rotated[i].mod.Before(rotated[j].mod) })
	for i := 0; i < len(rotated)-maxFiles; i++ {
		_ = os.Remove(rotated[i].path)
	}
}
