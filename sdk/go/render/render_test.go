package render

import (
	"archive/zip"
	"bytes"
	"io"
	"strings"
	"testing"
)

func TestRenderODS(t *testing.T) {
	out, err := RenderODS("Sales", []string{"Item", "Amount"}, [][]string{
		{"Widget <A>", "100"},
		{"Gadget & B", "250"},
	})
	if err != nil {
		t.Fatalf("RenderODS failed: %v", err)
	}

	zr, err := zip.NewReader(bytes.NewReader(out), int64(len(out)))
	if err != nil {
		t.Fatalf("invalid zip: %v", err)
	}
	if len(zr.File) == 0 || zr.File[0].Name != "mimetype" {
		t.Fatalf("expected mimetype as first zip entry")
	}

	var content string
	for _, f := range zr.File {
		if f.Name == "content.xml" {
			rc, _ := f.Open()
			b, _ := io.ReadAll(rc)
			_ = rc.Close()
			content = string(b)
		}
	}
	if !strings.Contains(content, "Widget &lt;A&gt;") || !strings.Contains(content, "Gadget &amp; B") {
		t.Fatalf("expected escaped cell values in content.xml, got: %s", content)
	}
}

func TestRenderDOCXTemplate(t *testing.T) {
	var tmpl bytes.Buffer
	zw := zip.NewWriter(&tmpl)
	docXML := `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>{{report.title}}</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>{{#each rows}}{{name}}</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{total}}{{/each}}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>`
	w, _ := zw.Create("word/document.xml")
	_, _ = w.Write([]byte(docXML))
	_ = zw.Close()

	out, err := RenderDOCXTemplate(tmpl.Bytes(), TemplateData{
		Title:    "Q4 Summary & Review",
		RowCount: 2,
		Rows: []map[string]string{
			{"name": "Alpha", "total": "10"},
			{"name": "Beta", "total": "20"},
		},
	})
	if err != nil {
		t.Fatalf("RenderDOCXTemplate failed: %v", err)
	}

	zr, err := zip.NewReader(bytes.NewReader(out), int64(len(out)))
	if err != nil {
		t.Fatalf("invalid output zip: %v", err)
	}
	rc, _ := zr.File[0].Open()
	b, _ := io.ReadAll(rc)
	_ = rc.Close()
	got := string(b)

	if !strings.Contains(got, "Q4 Summary &amp; Review") {
		t.Fatalf("missing escaped title in output: %s", got)
	}
	if strings.Count(got, "<w:tr>") != 2 || !strings.Contains(got, "Alpha") || !strings.Contains(got, "Beta") {
		t.Fatalf("expected 2 expanded table rows, got: %s", got)
	}
}

func TestRenderODTTemplate(t *testing.T) {
	var tmpl bytes.Buffer
	zw := zip.NewWriter(&tmpl)
	mh := &zip.FileHeader{Name: "mimetype", Method: zip.Store}
	mw, _ := zw.CreateHeader(mh)
	_, _ = mw.Write([]byte("application/vnd.oasis.opendocument.text"))

	contentXML := `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
  <office:body><office:text>
    <text:p>{{title}}</text:p>
    <table:table>
      <table:table-row>
        <table:table-cell><text:p>{{#each rows}}{{col}}</text:p></table:table-cell>
        <table:table-cell><text:p>{{val}}{{/each}}</text:p></table:table-cell>
      </table:table-row>
    </table:table>
  </office:text></office:body>
</office:document-content>`
	cw, _ := zw.Create("content.xml")
	_, _ = cw.Write([]byte(contentXML))
	_ = zw.Close()

	out, err := RenderODTTemplate(tmpl.Bytes(), TemplateData{
		Title: "ODT Report",
		Rows: []map[string]string{
			{"col": "R1", "val": "100"},
			{"col": "R2", "val": "200"},
		},
	})
	if err != nil {
		t.Fatalf("RenderODTTemplate failed: %v", err)
	}
	zr, _ := zip.NewReader(bytes.NewReader(out), int64(len(out)))
	if zr.File[0].Name != "mimetype" {
		t.Fatalf("expected mimetype first")
	}
	var got string
	for _, f := range zr.File {
		if f.Name == "content.xml" {
			rc, _ := f.Open()
			b, _ := io.ReadAll(rc)
			_ = rc.Close()
			got = string(b)
		}
	}
	if strings.Count(got, "<table:table-row>") != 2 || !strings.Contains(got, "R1") || !strings.Contains(got, "200") {
		t.Fatalf("unexpected content.xml: %s", got)
	}
}
