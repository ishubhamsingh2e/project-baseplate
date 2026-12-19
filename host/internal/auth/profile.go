package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/project-baseplate/baseplate/host/internal/platform/files"
)

const maxAvatarBytes = 5 << 20 // 5 MB

var allowedAvatarTypes = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
	"image/gif":  ".gif",
}

func (s *Service) registerProfileRoutes(r chi.Router) {
	r.Put("/me/profile", s.handleUpdateProfile)
	r.Post("/me/avatar", s.handleUploadAvatar)
	r.Delete("/me/avatar", s.handleDeleteAvatar)
	r.Get("/avatars/{tenantId}/{fileName}", s.handleServeAvatar)
	r.Put("/me/email", s.handleUpdateEmail)
	r.Put("/me/password", s.handleUpdatePassword)
}

func (s *Service) isMFARequired(ctx context.Context, tenantID uuid.UUID) bool {
	if s.pool == nil {
		return false
	}
	var required bool
	if err := s.pool.QueryRow(ctx, `
		SELECT require_mfa
		FROM platform.auth_policies
		WHERE tenant_id = $1`, tenantID,
	).Scan(&required); err != nil {
		return false
	}
	return required
}

func (s *Service) minPasswordLengthForUser(ctx context.Context, u UserRecord) int {
	minLen := 8
	if s.pool == nil {
		return minLen
	}
	var noMFA, withMFA int
	if err := s.pool.QueryRow(ctx, `
		SELECT min_password_length, min_password_length_mfa
		FROM platform.auth_policies
		WHERE tenant_id = $1`, u.TenantID,
	).Scan(&noMFA, &withMFA); err == nil {
		if u.TOTPEnabled && withMFA > 0 {
			return withMFA
		}
		if noMFA > 0 {
			return noMFA
		}
	}
	return minLen
}

func (s *Service) handleUpdateProfile(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	updater, ok := s.Store.(ProfileStore)
	if !ok {
		http.Error(w, "profile store unsupported", http.StatusNotImplemented)
		return
	}
	var body struct {
		DisplayName    string `json:"displayName"`
		PresenceStatus string `json:"presenceStatus"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}
	displayName := strings.TrimSpace(body.DisplayName)
	var status string
	if body.PresenceStatus != "" {
		norm, valid := NormalizePresenceStatus(body.PresenceStatus)
		if !valid {
			http.Error(w, "invalid presence status", http.StatusBadRequest)
			return
		}
		status = norm
	}
	if err := updater.UpdateProfile(r.Context(), u.ID, displayName, status); err != nil {
		http.Error(w, "failed to update profile", http.StatusInternalServerError)
		return
	}
	updated, err := s.Store.FindByID(r.Context(), u.ID)
	if err != nil {
		http.Error(w, "failed to load updated profile", http.StatusInternalServerError)
		return
	}
	if updated.PresenceStatus == "" {
		updated.PresenceStatus = "online"
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"displayName":    updated.DisplayName,
		"presenceStatus": updated.PresenceStatus,
	})
}

func (s *Service) handleUploadAvatar(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	if s.files == nil {
		http.Error(w, "file storage not configured", http.StatusServiceUnavailable)
		return
	}
	updater, ok := s.Store.(ProfileStore)
	if !ok {
		http.Error(w, "profile store unsupported", http.StatusNotImplemented)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxAvatarBytes+4096)
	if err := r.ParseMultipartForm(maxAvatarBytes); err != nil {
		http.Error(w, "avatar file too large (max 5MB)", http.StatusBadRequest)
		return
	}
	file, hdr, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "missing form file 'file'", http.StatusBadRequest)
		return
	}
	defer file.Close()

	ct := strings.ToLower(strings.TrimSpace(hdr.Header.Get("Content-Type")))
	ext, allowed := allowedAvatarTypes[ct]
	if !allowed {
		http.Error(w, "unsupported image type (use JPEG, PNG, WebP, or GIF)", http.StatusBadRequest)
		return
	}
	if hdr.Size > maxAvatarBytes {
		http.Error(w, "avatar file too large (max 5MB)", http.StatusBadRequest)
		return
	}

	fileName := fmt.Sprintf("%s_%s%s", u.ID.String(), uuid.NewString(), ext)
	key := fmt.Sprintf("tenants/%s/avatars/%s", u.TenantID.String(), fileName)
	if err := s.files.Put(r.Context(), key, file, files.Meta{
		ContentType: ct,
	}); err != nil {
		http.Error(w, "failed to store avatar", http.StatusInternalServerError)
		return
	}
	avatarURL := fmt.Sprintf("/api/auth/avatars/%s/%s", u.TenantID.String(), fileName)
	if err := updater.UpdateAvatar(r.Context(), u.ID, avatarURL); err != nil {
		http.Error(w, "failed to save avatar", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"avatarUrl": avatarURL,
	})
}

func (s *Service) handleDeleteAvatar(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	updater, ok := s.Store.(ProfileStore)
	if !ok {
		http.Error(w, "profile store unsupported", http.StatusNotImplemented)
		return
	}
	if err := updater.UpdateAvatar(r.Context(), u.ID, ""); err != nil {
		http.Error(w, "failed to remove avatar", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"avatarUrl": "",
	})
}

func (s *Service) handleServeAvatar(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if s.files == nil {
		http.Error(w, "file storage not configured", http.StatusServiceUnavailable)
		return
	}
	tenantID := chi.URLParam(r, "tenantId")
	fileName := filepath.Base(chi.URLParam(r, "fileName"))
	if tenantID != u.TenantID.String() || fileName == "" || fileName == "." || fileName == "/" {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	key := fmt.Sprintf("tenants/%s/avatars/%s", tenantID, fileName)
	rc, err := s.files.Open(r.Context(), key)
	if err != nil {
		http.Error(w, "avatar not found", http.StatusNotFound)
		return
	}
	defer rc.Close()

	for ct, ext := range allowedAvatarTypes {
		if strings.EqualFold(filepath.Ext(fileName), ext) {
			w.Header().Set("Content-Type", ct)
			break
		}
	}
	w.Header().Set("Cache-Control", "private, max-age=86400")
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, rc)
}

func (s *Service) handleUpdateEmail(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	updater, ok := s.Store.(ProfileStore)
	if !ok {
		http.Error(w, "profile store unsupported", http.StatusNotImplemented)
		return
	}
	var body struct {
		CurrentPassword string `json:"currentPassword"`
		Email           string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}
	newEmail := strings.ToLower(strings.TrimSpace(body.Email))
	if newEmail == "" || !strings.Contains(newEmail, "@") {
		http.Error(w, "please enter a valid email address", http.StatusBadRequest)
		return
	}
	if u.PasswordHash != "" {
		match, err := VerifyPassword(body.CurrentPassword, u.PasswordHash)
		if err != nil || !match {
			http.Error(w, "current password is incorrect", http.StatusUnauthorized)
			return
		}
	}
	if err := updater.UpdateEmail(r.Context(), u.ID, u.TenantID, newEmail); err != nil {
		if errors.Is(err, ErrEmailInUse) {
			http.Error(w, "email is already in use", http.StatusConflict)
			return
		}
		http.Error(w, "failed to update email", http.StatusInternalServerError)
		return
	}
	s.Sessions.Put(r.Context(), sessionKeyEmail, newEmail)
	writeJSON(w, http.StatusOK, map[string]any{
		"email": newEmail,
	})
}

func (s *Service) handleUpdatePassword(w http.ResponseWriter, r *http.Request) {
	u, ok := s.currentSessionUser(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if !s.verifySessionCSRF(r) {
		http.Error(w, "invalid or missing CSRF token", http.StatusForbidden)
		return
	}
	updater, ok := s.Store.(ProfileStore)
	if !ok {
		http.Error(w, "profile store unsupported", http.StatusNotImplemented)
		return
	}
	var body struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid payload", http.StatusBadRequest)
		return
	}
	if u.PasswordHash != "" {
		match, err := VerifyPassword(body.CurrentPassword, u.PasswordHash)
		if err != nil || !match {
			http.Error(w, "current password is incorrect", http.StatusUnauthorized)
			return
		}
	}
	minLen := s.minPasswordLengthForUser(r.Context(), u)
	if len(body.NewPassword) < minLen {
		http.Error(w, fmt.Sprintf("new password must be at least %d characters", minLen), http.StatusBadRequest)
		return
	}
	hash, err := HashPassword(body.NewPassword)
	if err != nil {
		http.Error(w, "failed to hash password", http.StatusInternalServerError)
		return
	}
	if err := updater.UpdatePassword(r.Context(), u.ID, hash); err != nil {
		http.Error(w, "failed to update password", http.StatusInternalServerError)
		return
	}
	_ = s.Sessions.RenewToken(r.Context())
	_ = time.Now()
	writeJSON(w, http.StatusOK, map[string]any{
		"ok": true,
	})
}
