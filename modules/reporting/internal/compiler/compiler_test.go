package compiler

import (
	"archive/zip"
	"bytes"
	"strings"
	"testing"
)

func TestPreparePowerSQL(t *testing.T) {
	sql, args, err := PreparePowerSQL(
		"SELECT id, created_at::date FROM orders WHERE status = :status AND amount > {{min_amount}} AND note != ':literal'",
		map[string]any{"status": "open", "min_amount": 50},
	)
	if err != nil {
		t.Fatalf("PreparePowerSQL failed: %v", err)
	}
	if !strings.Contains(sql, "created_at::date") || !strings.Contains(sql, "$1") || !strings.Contains(sql, "$2") || !strings.Contains(sql, "':literal'") {
		t.Fatalf("unexpected SQL: %s", sql)
	}
	if len(args) != 2 || args[0] != "open" || args[1] != 50 {
		t.Fatalf("unexpected args: %v", args)
	}

	if _, _, err := PreparePowerSQL("DELETE FROM orders", nil); err == nil {
		t.Fatalf("expected DELETE to be rejected")
	}
	if _, _, err := PreparePowerSQL("SELECT 1; DROP TABLE orders", nil); err == nil {
		t.Fatalf("expected multi-statement to be rejected")
	}

	// Comments and semicolons inside literals/comments must be ignored.
	commentSQL, commentArgs, err := PreparePowerSQL(
		`-- leading :ignored comment;
		SELECT 'a;b' AS txt, $$c;d$$ AS dtxt /* block :also_ignored; */
		FROM orders WHERE status = :status`,
		map[string]any{"status": "paid"},
	)
	if err != nil {
		t.Fatalf("PreparePowerSQL with comments/literals failed: %v", err)
	}
	if len(commentArgs) != 1 || commentArgs[0] != "paid" {
		t.Fatalf("expected 1 arg [paid], got %v", commentArgs)
	}
	if !strings.Contains(commentSQL, ":ignored") || !strings.Contains(commentSQL, "$1") {
		t.Fatalf("unexpected commentSQL: %s", commentSQL)
	}
}

func makeZipBytes(t *testing.T, entries map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, content := range entries {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatalf("zip create %s: %v", name, err)
		}
		if _, err := w.Write([]byte(content)); err != nil {
			t.Fatalf("zip write %s: %v", name, err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	return buf.Bytes()
}

func TestInspectTemplate(t *testing.T) {
	docxBytes := makeZipBytes(t, map[string]string{
		"word/document.xml": `<w:document><w:body><w:p>{{#each rows}}{{customer_name}} - {{total}}{{/each}}</w:p></w:body></w:document>`,
	})
	res := InspectTemplate("invoice.docx", docxBytes)
	if !res.Valid || res.Format != "docx" {
		t.Fatalf("expected valid docx, got %+v", res)
	}
	if len(res.Placeholders) != 2 || res.Placeholders[0] != "customer_name" || res.Placeholders[1] != "total" {
		t.Fatalf("unexpected docx placeholders: %+v", res.Placeholders)
	}

	odtBytes := makeZipBytes(t, map[string]string{
		"mimetype":    "application/vnd.oasis.opendocument.text",
		"content.xml": `<office:document-content><text:p>{{order_no}}</text:p></office:document-content>`,
	})
	res = InspectTemplate("summary.odt", odtBytes)
	if !res.Valid || res.Format != "odt" {
		t.Fatalf("expected valid odt, got %+v", res)
	}

	typstSrc := `#let data = json("data.json")
= #data.title
#let c = data.metadata.customer
#data.rows.map(r => r.at("amount", default: ""))`
	res = InspectTemplate("report.typ", []byte(typstSrc))
	if !res.Valid || res.Format != "typst" || res.TypstSource != typstSrc {
		t.Fatalf("expected valid typst, got %+v", res)
	}
	if len(res.Placeholders) != 2 {
		t.Fatalf("unexpected typst placeholders: %+v", res.Placeholders)
	}

	bad := InspectTemplate("image.png", []byte{0x89, 0x50, 0x4e, 0x47, 0x00})
	if bad.Valid {
		t.Fatalf("expected invalid png template")
	}
}
