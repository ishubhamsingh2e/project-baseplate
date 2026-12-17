package templates

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/render"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

// TemplateContent stores structured template source parts.
type TemplateContent struct {
	Subject string `json:"subject,omitempty"`
	HTML    string `json:"html,omitempty"`
	Text    string `json:"text,omitempty"`
	Body    string `json:"body,omitempty"` // typst or sms body
}

// Service manages module default templates, tenant published versions, and rendering.
type Service struct {
	pool     *pgxpool.Pool
	fontsDir string

	mu       sync.RWMutex
	defaults map[string]struct {
		kind    string
		content TemplateContent
	}
}

func NewService(pool *pgxpool.Pool, fontsDir string) *Service {
	return &Service{
		pool:     pool,
		fontsDir: fontsDir,
		defaults: make(map[string]struct {
			kind    string
			content TemplateContent
		}),
	}
}

// RegisterModuleDefaults registers default templates declared in a module's ManifestResponse.
func (s *Service) RegisterModuleDefaults(ctx context.Context, moduleID string, defs []*platformv1.TemplateDef) error {
	for _, d := range defs {
		var content TemplateContent
		if d.Kind == "email" {
			_ = json.Unmarshal(d.Body, &content)
		} else {
			content.Body = string(d.Body)
		}

		s.mu.Lock()
		s.defaults[d.Key] = struct {
			kind    string
			content TemplateContent
		}{kind: d.Kind, content: content}
		s.mu.Unlock()

		if s.pool != nil {
			rawContent, _ := json.Marshal(content)
			schemaBytes := d.SchemaJson
			if len(schemaBytes) == 0 {
				schemaBytes = []byte(`{}`)
			}
			var tmplID string
			if err := s.pool.QueryRow(ctx, `
				INSERT INTO platform.templates (tenant_id, module, key, kind)
				VALUES (NULL, $1, $2, $3)
				ON CONFLICT (tenant_id, key) DO UPDATE SET module = EXCLUDED.module, kind = EXCLUDED.kind
				RETURNING id::text`,
				moduleID, d.Key, d.Kind,
			).Scan(&tmplID); err != nil {
				return fmt.Errorf("upsert template %s: %w", d.Key, err)
			}
			_, _ = s.pool.Exec(ctx, `
				INSERT INTO platform.template_versions (template_id, version, content, schema, status)
				VALUES ($1::uuid, 1, $2, $3, 'published')
				ON CONFLICT (template_id, version) DO NOTHING`,
				tmplID, rawContent, schemaBytes,
			)
		}
	}
	return nil
}

// Render resolves the tenant's published template or module default and renders output.
func (s *Service) Render(ctx context.Context, tenantID, key string, dataJSON []byte) (contentType string, output []byte, err error) {
	kind, content, found := s.resolve(ctx, tenantID, key)
	if !found {
		return "", nil, fmt.Errorf("template %q not found", key)
	}

	switch kind {
	case "pdf":
		pdf, err := render.TypstPDF(ctx, content.Body, dataJSON, s.fontsDir)
		return "application/pdf", pdf, err
	case "email":
		out, err := render.RenderEmail(content.Subject, content.HTML, content.Text, dataJSON)
		if err != nil {
			return "", nil, err
		}
		raw, _ := json.Marshal(out)
		return "application/json", raw, nil
	case "sms":
		txt, err := render.RenderText(content.Body, dataJSON)
		return "text/plain", []byte(txt), err
	default:
		return "", nil, fmt.Errorf("unsupported template kind %q", kind)
	}
}

func (s *Service) resolve(ctx context.Context, tenantID, key string) (string, TemplateContent, bool) {
	if s.pool != nil && tenantID != "" {
		var kind string
		var raw []byte
		err := s.pool.QueryRow(ctx, `
			SELECT t.kind, tv.content
			FROM platform.templates t
			JOIN platform.template_versions tv ON tv.template_id = t.id
			WHERE t.key = $1 AND tv.status = 'published'
			  AND (t.tenant_id = $2::uuid OR t.tenant_id IS NULL)
			ORDER BY (t.tenant_id IS NOT NULL) DESC, tv.version DESC
			LIMIT 1`, key, tenantID).Scan(&kind, &raw)
		if err == nil {
			var c TemplateContent
			_ = json.Unmarshal(raw, &c)
			return kind, c, true
		}
	}

	s.mu.RLock()
	def, ok := s.defaults[key]
	s.mu.RUnlock()
	if !ok {
		return "", TemplateContent{}, false
	}
	return def.kind, def.content, true
}
