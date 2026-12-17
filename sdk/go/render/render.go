package render

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"
)

const (
	maxTypstConcurrent = 4
	typstTimeout       = 15 * time.Second
)

var typstSem = make(chan struct{}, maxTypstConcurrent)

// TemplateData holds structured report data passed to document templates (.docx, .odt, .typ).
type TemplateData struct {
	Title       string              `json:"title"`
	GeneratedAt string              `json:"generated_at"`
	Headers     []string            `json:"headers"`
	RowCount    int                 `json:"row_count"`
	Rows        []map[string]string `json:"rows"`
	Metadata    map[string]string   `json:"metadata,omitempty"`
}

// TypstPDF compiles source + dataJSON into a PDF using a sandboxed typst subprocess.
func TypstPDF(ctx context.Context, source string, dataJSON []byte, fontsDir string) ([]byte, error) {
	select {
	case typstSem <- struct{}{}:
		defer func() { <-typstSem }()
	case <-ctx.Done():
		return nil, ctx.Err()
	}

	tmpDir, err := os.MkdirTemp("", "baseplate-typst-*")
	if err != nil {
		return nil, err
	}
	defer func() { _ = os.RemoveAll(tmpDir) }()

	if err := os.WriteFile(filepath.Join(tmpDir, "main.typ"), []byte(source), 0o600); err != nil {
		return nil, err
	}
	if len(dataJSON) == 0 {
		dataJSON = []byte(`{}`)
	}
	if err := os.WriteFile(filepath.Join(tmpDir, "data.json"), dataJSON, 0o600); err != nil {
		return nil, err
	}

	tCtx, cancel := context.WithTimeout(ctx, typstTimeout)
	defer cancel()

	args := []string{"compile", "--root", tmpDir, "--ignore-system-fonts", "--format", "pdf"}
	if fontsDir != "" {
		args = append(args, "--font-path", fontsDir)
	}
	args = append(args, filepath.Join(tmpDir, "main.typ"), "-")

	bin, err := findTypstBinary()
	if err != nil {
		return nil, err
	}

	var out, errBuf bytes.Buffer
	cmd := exec.CommandContext(tCtx, bin, args...)
	cmd.Env = []string{} // empty env; no network/proxy/host secrets
	cmd.Stdout = &out
	cmd.Stderr = &errBuf
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("typst compile: %w: %s", err, errBuf.String())
	}
	return out.Bytes(), nil
}

func findTypstBinary() (string, error) {
	if env := os.Getenv("TYPST_BIN"); env != "" {
		if _, err := os.Stat(env); err == nil {
			return env, nil
		}
	}
	binName := "typst"
	if runtime.GOOS == "windows" {
		binName = "typst.exe"
	}
	if exe, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exe)
		for _, rel := range []string{
			filepath.Join(exeDir, binName),
			filepath.Join(exeDir, "..", binName),
		} {
			if _, err := os.Stat(rel); err == nil {
				return rel, nil
			}
		}
	}
	for _, local := range []string{
		filepath.Join(".", binName),
		filepath.Join(".", "dist", binName),
	} {
		if _, err := os.Stat(local); err == nil {
			return local, nil
		}
	}
	if p, err := exec.LookPath("typst"); err == nil {
		return p, nil
	}
	for _, candidate := range []string{"/opt/homebrew/bin/typst", "/usr/local/bin/typst"} {
		if _, err := os.Stat(candidate); err == nil {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("typst CLI is not installed (install with `brew install typst` or set TYPST_BIN)")
}

// EscapeCSVCell neutralizes spreadsheet formula injection (=, +, -, @).
func EscapeCSVCell(val string) string {
	if val == "" {
		return ""
	}
	switch val[0] {
	case '=', '+', '-', '@':
		return "'" + val
	default:
		return val
	}
}

// RenderCSV writes headers and rows with formula-injection escaping.
func RenderCSV(headers []string, rows [][]string) ([]byte, error) {
	var buf bytes.Buffer
	w := csv.NewWriter(&buf)

	escapedHdr := make([]string, len(headers))
	for i, h := range headers {
		escapedHdr[i] = EscapeCSVCell(h)
	}
	if err := w.Write(escapedHdr); err != nil {
		return nil, err
	}
	for _, r := range rows {
		esc := make([]string, len(r))
		for i, c := range r {
			esc[i] = EscapeCSVCell(c)
		}
		if err := w.Write(esc); err != nil {
			return nil, err
		}
	}
	w.Flush()
	return buf.Bytes(), w.Error()
}

// RenderExcel builds an .xlsx workbook from headers and rows.
func RenderExcel(sheetName string, headers []string, rows [][]string) ([]byte, error) {
	if strings.TrimSpace(sheetName) == "" {
		sheetName = "Report"
	}
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()

	idx, err := f.NewSheet(sheetName)
	if err != nil {
		return nil, err
	}
	f.SetActiveSheet(idx)
	if sheetName != "Sheet1" {
		_ = f.DeleteSheet("Sheet1")
	}

	for colIdx, h := range headers {
		cell, _ := excelize.CoordinatesToCellName(colIdx+1, 1)
		_ = f.SetCellValue(sheetName, cell, h)
	}
	for rowIdx, row := range rows {
		for colIdx, val := range row {
			cell, _ := excelize.CoordinatesToCellName(colIdx+1, rowIdx+2)
			_ = f.SetCellValue(sheetName, cell, val)
		}
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// RenderODS builds an OpenDocument Spreadsheet (.ods) from headers and rows.
func RenderODS(sheetName string, headers []string, rows [][]string) ([]byte, error) {
	if strings.TrimSpace(sheetName) == "" {
		sheetName = "Report"
	}

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)

	// Per ODF specification, mimetype must be the first entry and stored uncompressed.
	mimeHeader := &zip.FileHeader{
		Name:   "mimetype",
		Method: zip.Store,
	}
	mw, err := zw.CreateHeader(mimeHeader)
	if err != nil {
		return nil, err
	}
	if _, err := mw.Write([]byte("application/vnd.oasis.opendocument.spreadsheet")); err != nil {
		return nil, err
	}

	manifestXML := `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
	if err := writeZipFile(zw, "META-INF/manifest.xml", []byte(manifestXML)); err != nil {
		return nil, err
	}

	var content strings.Builder
	content.WriteString(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body>
    <office:spreadsheet>
      <table:table table:name="` + xmlEscape(sheetName) + `">
`)
	writeODSRow(&content, headers)
	for _, r := range rows {
		writeODSRow(&content, r)
	}
	content.WriteString(`      </table:table>
    </office:spreadsheet>
  </office:body>
</office:document-content>`)

	if err := writeZipFile(zw, "content.xml", []byte(content.String())); err != nil {
		return nil, err
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func writeODSRow(sb *strings.Builder, cells []string) {
	sb.WriteString("        <table:table-row>\n")
	for _, c := range cells {
		esc := xmlEscape(c)
		sb.WriteString(`          <table:table-cell office:value-type="string"><text:p>`)
		sb.WriteString(esc)
		sb.WriteString("</text:p></table:table-cell>\n")
	}
	sb.WriteString("        </table:table-row>\n")
}

// RenderDOCXTemplate renders a .docx template with {{field}} and {{#each rows}}...{{/each}} placeholders.
func RenderDOCXTemplate(templateBytes []byte, data TemplateData) ([]byte, error) {
	return renderZipXMLTemplate(templateBytes, data, "word/document.xml", []string{"word/header", "word/footer"}, "<w:tr", "</w:tr>")
}

// RenderODTTemplate renders an .odt template with {{field}} and {{#each rows}}...{{/each}} placeholders.
func RenderODTTemplate(templateBytes []byte, data TemplateData) ([]byte, error) {
	return renderZipXMLTemplate(templateBytes, data, "content.xml", []string{"styles.xml"}, "<table:table-row", "</table:table-row>")
}

func renderZipXMLTemplate(
	templateBytes []byte,
	data TemplateData,
	primaryXML string,
	extraPrefixes []string,
	rowStartTag string,
	rowEndTag string,
) ([]byte, error) {
	zr, err := zip.NewReader(bytes.NewReader(templateBytes), int64(len(templateBytes)))
	if err != nil {
		return nil, fmt.Errorf("open zip template: %w", err)
	}

	var out bytes.Buffer
	zw := zip.NewWriter(&out)

	// Write mimetype first uncompressed if present (required for ODT).
	for _, f := range zr.File {
		if f.Name == "mimetype" {
			if err := copyZipEntry(zw, f, true); err != nil {
				return nil, err
			}
		}
	}

	for _, f := range zr.File {
		if f.Name == "mimetype" {
			continue
		}
		shouldProcess := f.Name == primaryXML
		if !shouldProcess {
			for _, p := range extraPrefixes {
				if strings.HasPrefix(f.Name, p) && strings.HasSuffix(f.Name, ".xml") {
					shouldProcess = true
					break
				}
			}
		}
		if !shouldProcess {
			if err := copyZipEntry(zw, f, false); err != nil {
				return nil, err
			}
			continue
		}

		rc, err := f.Open()
		if err != nil {
			return nil, err
		}
		raw, err := io.ReadAll(rc)
		_ = rc.Close()
		if err != nil {
			return nil, err
		}

		rendered := applyXMLTemplate(string(raw), data, rowStartTag, rowEndTag)
		if err := writeZipFile(zw, f.Name, []byte(rendered)); err != nil {
			return nil, err
		}
	}

	if err := zw.Close(); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

// xmlTagBetweenBraces strips XML tags split inside {{ ... }} by word processors.
var splitPlaceholderRe = regexp.MustCompile(`\{\{(?:[^{}]|<[^>]+>)*\}\}`)
var xmlTagRe = regexp.MustCompile(`<[^>]+>`)
var eachBlockRe = regexp.MustCompile(`(?s)\{\{#each\s+rows\}\}(.*?)\{\{/each\}\}`)
var placeholderRe = regexp.MustCompile(`\{\{\s*([a-zA-Z0-9_.@-]+)\s*\}\}`)

func applyXMLTemplate(xmlContent string, data TemplateData, rowStartTag, rowEndTag string) string {
	// 1. Heal XML tags split inside {{...}} runs (common in Word/LibreOffice).
	healed := splitPlaceholderRe.ReplaceAllStringFunc(xmlContent, func(m string) string {
		return xmlTagRe.ReplaceAllString(m, "")
	})

	// 2. Expand {{#each rows}}...{{/each}} blocks.
	// If the tags sit inside a table row, replicate the whole table row cleanly.
	for {
		loc := eachBlockRe.FindStringSubmatchIndex(healed)
		if loc == nil {
			break
		}
		fullStart, fullEnd := loc[0], loc[1]
		innerStart, innerEnd := loc[2], loc[3]

		// Check if an enclosing table row wraps this each block.
		trStart := strings.LastIndex(healed[:fullStart], rowStartTag)
		trEndRel := strings.Index(healed[fullEnd:], rowEndTag)
		if trStart >= 0 && trEndRel >= 0 && !strings.Contains(healed[trStart:fullStart], rowEndTag) {
			trEnd := fullEnd + trEndRel + len(rowEndTag)
			rowTemplate := healed[trStart:trEnd]
			// Remove the {{#each rows}} and {{/each}} markers from the cloned row.
			cleanRow := strings.ReplaceAll(rowTemplate, "{{#each rows}}", "")
			cleanRow = strings.ReplaceAll(cleanRow, "{{/each}}", "")

			var expanded strings.Builder
			for idx, row := range data.Rows {
				expanded.WriteString(substituteRowPlaceholders(cleanRow, row, idx))
			}
			healed = healed[:trStart] + expanded.String() + healed[trEnd:]
		} else {
			innerTemplate := healed[innerStart:innerEnd]
			var expanded strings.Builder
			for idx, row := range data.Rows {
				expanded.WriteString(substituteRowPlaceholders(innerTemplate, row, idx))
			}
			healed = healed[:fullStart] + expanded.String() + healed[fullEnd:]
		}
	}

	// 3. Replace top-level report scalars and metadata.
	scalars := map[string]string{
		"report.title":        data.Title,
		"report.generated_at": data.GeneratedAt,
		"report.row_count":    strconv.Itoa(data.RowCount),
		"title":               data.Title,
		"generated_at":        data.GeneratedAt,
		"row_count":           strconv.Itoa(data.RowCount),
	}
	for k, v := range data.Metadata {
		scalars[k] = v
	}

	healed = placeholderRe.ReplaceAllStringFunc(healed, func(m string) string {
		sub := placeholderRe.FindStringSubmatch(m)
		if len(sub) < 2 {
			return m
		}
		if val, ok := scalars[sub[1]]; ok {
			return xmlEscape(val)
		}
		return ""
	})
	return healed
}

func substituteRowPlaceholders(tmpl string, row map[string]string, idx int) string {
	return placeholderRe.ReplaceAllStringFunc(tmpl, func(m string) string {
		sub := placeholderRe.FindStringSubmatch(m)
		if len(sub) < 2 {
			return m
		}
		key := sub[1]
		if key == "@index" {
			return strconv.Itoa(idx + 1)
		}
		if val, ok := row[key]; ok {
			return xmlEscape(val)
		}
		return ""
	})
}

func xmlEscape(s string) string {
	var buf bytes.Buffer
	_ = xml.EscapeText(&buf, []byte(s))
	return buf.String()
}

func writeZipFile(zw *zip.Writer, name string, data []byte) error {
	w, err := zw.Create(name)
	if err != nil {
		return err
	}
	_, err = w.Write(data)
	return err
}

func copyZipEntry(zw *zip.Writer, f *zip.File, store bool) error {
	rc, err := f.Open()
	if err != nil {
		return err
	}
	defer func() { _ = rc.Close() }()

	hdr := f.FileHeader
	if store {
		hdr.Method = zip.Store
	}
	w, err := zw.CreateHeader(&hdr)
	if err != nil {
		return err
	}
	_, err = io.Copy(w, rc)
	return err
}

// ToTemplateDataJSON marshals TemplateData to JSON for Typst templates.
func ToTemplateDataJSON(data TemplateData) ([]byte, error) {
	return json.Marshal(data)
}
