package assets

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/go-chi/chi/v5"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

var reservedModuleIDs = map[string]bool{
	"api":     true,
	"graphql": true,
	"modules": true,
	"assets":  true,
	"login":   true,
}

// IsReservedID returns true if id collides with a reserved host route prefix.
func IsReservedID(id string) bool {
	return reservedModuleIDs[strings.ToLower(id)]
}

// UnpackFromStream writes a module's streamed AssetsResponse files to baseDir/<moduleID>/.
func UnpackFromStream(ctx context.Context, baseDir, moduleID string, stream platformv1.ModuleService_AssetsClient) error {
	if IsReservedID(moduleID) {
		return fmt.Errorf("reserved module id %q", moduleID)
	}
	targetDir := filepath.Join(baseDir, moduleID)
	if err := os.RemoveAll(targetDir); err != nil {
		return err
	}
	if err := os.MkdirAll(targetDir, 0o755); err != nil {
		return err
	}

	openFiles := make(map[string]*os.File)
	defer func() {
		for _, f := range openFiles {
			_ = f.Close()
		}
	}()

	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		chunk, err := stream.Recv()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		cleanRel := filepath.Clean(strings.TrimPrefix(chunk.Path, "/"))
		if cleanRel == "." || strings.HasPrefix(cleanRel, "..") {
			continue
		}
		dest := filepath.Join(targetDir, cleanRel)
		f, ok := openFiles[cleanRel]
		if !ok {
			if err := os.MkdirAll(filepath.Dir(dest), 0o755); err != nil {
				return err
			}
			f, err = os.Create(dest)
			if err != nil {
				return err
			}
			openFiles[cleanRel] = f
		}
		if len(chunk.Chunk) > 0 {
			if _, err := f.Write(chunk.Chunk); err != nil {
				return err
			}
		}
		if chunk.Eof {
			_ = f.Close()
			delete(openFiles, cleanRel)
		}
	}
	return nil
}

// Handler serves /modules/{module}/* from baseDir with no-cache on remoteEntry.js
// and immutable caching on hashed chunks.
func Handler(baseDir string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		modID := chi.URLParam(r, "module")
		if modID == "" || IsReservedID(modID) {
			http.NotFound(w, r)
			return
		}
		rel := strings.TrimPrefix(chi.URLParam(r, "*"), "/")
		if rel == "" {
			rel = "remoteEntry.js"
		}
		cleanRel := filepath.Clean(rel)
		if strings.HasPrefix(cleanRel, "..") {
			http.NotFound(w, r)
			return
		}
		fullPath := filepath.Join(baseDir, modID, cleanRel)
		if filepath.Base(cleanRel) == "remoteEntry.js" {
			w.Header().Set("Cache-Control", "no-cache")
		} else {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		http.ServeFile(w, r, fullPath)
	}
}
