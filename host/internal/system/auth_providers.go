package system

import (
	"context"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/project-baseplate/baseplate/host/internal/auth"
	"github.com/project-baseplate/baseplate/host/internal/system/graph/model"
)

func strOrEmpty(p *string) string {
	if p == nil {
		return ""
	}
	return strings.TrimSpace(*p)
}

func boolOrFalse(p *bool) bool {
	return p != nil && *p
}

func optNonEmptyString(s string) *string {
	trimmed := strings.TrimSpace(s)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func toModelAuthProvider(ap AuthProvider, preset auth.ProviderPreset, isPreset bool) *model.AuthProvider {
	slug := ap.Slug
	if slug == "" {
		slug = preset.Slug
	}
	if slug == "" {
		slug = ap.ID
	}
	protocol := auth.NormalizeProtocol(ap.Protocol)
	category := preset.Category
	if category == "" {
		category = "Custom"
	}
	configured := auth.IsProviderConfigured(
		protocol,
		ap.IssuerURL,
		ap.AuthorizationURL,
		ap.TokenURL,
		ap.UserinfoURL,
		ap.ClientID,
	)
	return &model.AuthProvider{
		ID:               ap.ID,
		Slug:             slug,
		Kind:             ap.Kind,
		Name:             ap.Name,
		Category:         category,
		Protocol:         protocol,
		IssuerURL:        ap.IssuerURL,
		AuthorizationURL: ap.AuthorizationURL,
		TokenURL:         ap.TokenURL,
		UserinfoURL:      ap.UserinfoURL,
		Scopes:           ap.Scopes,
		ClientID:         ap.ClientID,
		Enabled:          ap.Enabled,
		AutoProvision:    ap.AutoProvision,
		DefaultRoleID:    optNonEmptyString(ap.DefaultRoleID),
		Configured:       configured,
		IsPreset:         isPreset,
		SetupHint:        preset.SetupHint,
		CallbackPath:     "/api/auth/sso/" + slug + "/callback",
	}
}

func mergePresetsWithSaved(saved []AuthProvider) []*model.AuthProvider {
	presets := auth.BuiltinProviderPresets()
	bySlug := make(map[string]AuthProvider, len(saved))
	for _, item := range saved {
		key := strings.ToLower(strings.TrimSpace(item.Slug))
		if key == "" {
			key = strings.ToLower(strings.TrimSpace(item.Kind))
		}
		bySlug[key] = item
	}

	used := make(map[string]bool, len(presets))
	out := make([]*model.AuthProvider, 0, len(presets)+len(saved))
	for _, preset := range presets {
		if existing, ok := bySlug[preset.Slug]; ok {
			used[existing.ID] = true
			if existing.Protocol == "" {
				existing.Protocol = preset.Protocol
			}
			if existing.Scopes == "" {
				existing.Scopes = preset.Scopes
			}
			out = append(out, toModelAuthProvider(existing, preset, true))
			continue
		}
		out = append(out, &model.AuthProvider{
			ID:               "preset:" + preset.Slug,
			Slug:             preset.Slug,
			Kind:             preset.Kind,
			Name:             preset.Name,
			Category:         preset.Category,
			Protocol:         preset.Protocol,
			IssuerURL:        preset.IssuerURL,
			AuthorizationURL: preset.AuthorizationURL,
			TokenURL:         preset.TokenURL,
			UserinfoURL:      preset.UserinfoURL,
			Scopes:           preset.Scopes,
			ClientID:         "",
			Enabled:          false,
			AutoProvision:    false,
			DefaultRoleID:    nil,
			Configured:       false,
			IsPreset:         true,
			SetupHint:        preset.SetupHint,
			CallbackPath:     "/api/auth/sso/" + preset.Slug + "/callback",
		})
	}

	for _, item := range saved {
		if used[item.ID] {
			continue
		}
		out = append(out, toModelAuthProvider(item, auth.ProviderPreset{}, false))
	}
	return out
}

func resolveInputSlug(input model.AuthProviderInput) string {
	if s := auth.SanitizeProviderSlug(strOrEmpty(input.Slug)); s != "" {
		return s
	}
	if s := auth.SanitizeProviderSlug(input.Name); s != "" {
		return s
	}
	if s := auth.SanitizeProviderSlug(input.Kind); s != "" {
		return s + "-" + uuid.NewString()[:8]
	}
	return "provider-" + uuid.NewString()[:8]
}

func (s *Service) listSavedAuthProviders(ctx context.Context, tenantID string) ([]AuthProvider, error) {
	if s.pool == nil {
		s.mu.RLock()
		list := slices.Clone(s.memProviders[tenantID])
		s.mu.RUnlock()
		return list, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, slug, kind, name, protocol,
		       COALESCE(issuer_url, ''), COALESCE(authorization_url, ''),
		       COALESCE(token_url, ''), COALESCE(userinfo_url, ''),
		       COALESCE(scopes, ''), COALESCE(client_id, ''),
		       COALESCE(client_secret_enc, ''), enabled,
		       auto_provision, COALESCE(default_role_id::text, '')
		FROM platform.auth_providers
		WHERE tenant_id = $1 AND deleted_at IS NULL
		ORDER BY created_at ASC`, tenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []AuthProvider{}
	for rows.Next() {
		var ap AuthProvider
		if scanErr := rows.Scan(
			&ap.ID, &ap.Slug, &ap.Kind, &ap.Name, &ap.Protocol,
			&ap.IssuerURL, &ap.AuthorizationURL, &ap.TokenURL, &ap.UserinfoURL,
			&ap.Scopes, &ap.ClientID, &ap.ClientSecret, &ap.Enabled,
			&ap.AutoProvision, &ap.DefaultRoleID,
		); scanErr == nil {
			list = append(list, ap)
		}
	}
	return list, nil
}
