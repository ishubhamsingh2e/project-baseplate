package system

import (
	"fmt"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/project-baseplate/baseplate/host/internal/auth"
	"github.com/project-baseplate/baseplate/host/internal/platform/files"
)

// SetFiles attaches the shared object storage backend for file uploads and downloads.
func (s *Service) SetFiles(store files.Storage) {
	s.files = store
}

func sanitizeFilename(name string) string {
	base := filepath.Base(strings.TrimSpace(name))
	if base == "" || base == "." || base == "/" {
		return "upload.bin"
	}
	return strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '.' || r == '-' || r == '_' {
			return r
		}
		return '_'
	}, base)
}

func (s *Service) handleFileUpload(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromRequest(r.Context())
	if !ok {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	if s.files == nil {
		http.Error(w, "file storage not configured", http.StatusServiceUnavailable)
		return
	}
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		http.Error(w, "invalid multipart upload", http.StatusBadRequest)
		return
	}
	file, hdr, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "missing form file 'file'", http.StatusBadRequest)
		return
	}
	defer file.Close()

	ns := sanitizeFilename(r.URL.Query().Get("namespace"))
	if ns == "" || ns == "upload.bin" {
		ns = "uploads"
	}
	key := fmt.Sprintf("tenants/%s/%s/%s_%s", p.TenantID, ns, uuid.NewString(), sanitizeFilename(hdr.Filename))
	ct := hdr.Header.Get("Content-Type")
	if ct == "" {
		ct = "application/octet-stream"
	}
	if err := s.files.Put(r.Context(), key, file, files.Meta{ContentType: ct}); err != nil {
		http.Error(w, fmt.Sprintf("upload failed: %v", err), http.StatusInternalServerError)
		return
	}
	signedURL, _ := s.files.SignedURL(r.Context(), key, 24*time.Hour)
	writeJSON(w, http.StatusOK, map[string]any{
		"fileKey":     key,
		"fileName":    hdr.Filename,
		"size":        hdr.Size,
		"contentType": ct,
		"downloadUrl": signedURL,
	})
}
