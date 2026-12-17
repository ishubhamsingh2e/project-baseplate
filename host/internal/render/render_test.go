package render

import (
	"bytes"
	"strings"
	"testing"
)

func TestEscapeCSVCellAndRenderCSV(t *testing.T) {
	csvBytes, err := RenderCSV(
		[]string{"Name", "Formula"},
		[][]string{
			{"Alice", "=SUM(A1:A2)"},
			{"Bob", "+cmd|' /C calc'!A0"},
			{"Carol", "-1+1"},
			{"Dave", "@SUM(1)"},
			{"Eve", "normal"},
		},
	)
	if err != nil {
		t.Fatalf("RenderCSV: %v", err)
	}
	out := string(csvBytes)
	for _, needle := range []string{"'=SUM(A1:A2)", "'+cmd", "'-1+1", "'@SUM(1)", "normal"} {
		if !strings.Contains(out, needle) {
			t.Fatalf("expected %q in CSV output:\n%s", needle, out)
		}
	}
}

func TestRenderEmailAndExcel(t *testing.T) {
	email, err := RenderEmail(
		"Hello {{.Name}}",
		"<p>Hi <b>{{.Name}}</b></p>",
		"Hi {{.Name}}",
		[]byte(`{"Name":"<script>"}`),
	)
	if err != nil {
		t.Fatalf("RenderEmail: %v", err)
	}
	if email.Subject != "Hello <script>" {
		t.Fatalf("unexpected subject: %q", email.Subject)
	}
	if !strings.Contains(email.HTML, "&lt;script&gt;") {
		t.Fatalf("expected html/template escaping, got: %s", email.HTML)
	}

	xlsx, err := RenderExcel("Visits", []string{"Doctor", "Fee"}, [][]string{{"Dr. A", "500"}})
	if err != nil {
		t.Fatalf("RenderExcel: %v", err)
	}
	if !bytes.HasPrefix(xlsx, []byte("PK")) {
		t.Fatalf("expected valid zip/xlsx header")
	}
}
