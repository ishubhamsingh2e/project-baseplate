package action

import (
	"testing"
)

func TestResolveOutputTemplateID(t *testing.T) {
	explicit := "explicit-id"
	fallback := "fallback-id"
	outputsJSON := `[{"format":"csv","templateId":null},{"format":"pdf","templateId":"pdf-tmpl-1"},{"format":"docx","templateId":"docx-tmpl-2"}]`

	if got := resolveOutputTemplateID(&explicit, "pdf", outputsJSON, &fallback); got == nil || *got != "explicit-id" {
		t.Fatalf("expected explicit-id, got %v", got)
	}
	if got := resolveOutputTemplateID(nil, "pdf", outputsJSON, &fallback); got == nil || *got != "pdf-tmpl-1" {
		t.Fatalf("expected pdf-tmpl-1, got %v", got)
	}
	if got := resolveOutputTemplateID(nil, "docx", outputsJSON, &fallback); got == nil || *got != "docx-tmpl-2" {
		t.Fatalf("expected docx-tmpl-2, got %v", got)
	}
	if got := resolveOutputTemplateID(nil, "xlsx", outputsJSON, &fallback); got == nil || *got != "fallback-id" {
		t.Fatalf("expected fallback-id, got %v", got)
	}
}

func TestNormalizeTags(t *testing.T) {
	got := normalizeTags([]string{"  Finance ", "Ops", "finance", "", "   ", "OPS"})
	if len(got) != 2 || got[0] != "Finance" || got[1] != "Ops" {
		t.Fatalf("unexpected normalized tags: %+v", got)
	}
}
