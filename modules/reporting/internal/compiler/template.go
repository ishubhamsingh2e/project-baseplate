package compiler

import (
	"archive/zip"
	"bytes"
	"fmt"
	"io"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"unicode/utf8"
)

// TemplateInspection holds the inferred template format, validation status,
// extracted placeholder keys, and Typst source (when format == "typst").
type TemplateInspection struct {
	Format       string
	Valid        bool
	ErrorMessage string
	Placeholders []string
	TypstSource  string
}

var (
	xmlTagRe          = regexp.MustCompile(`<[^>]+>`)
	mustacheTokenRe   = regexp.MustCompile(`\{\{\s*([^}]+?)\s*\}\}`)
	typstRowAtRe      = regexp.MustCompile(`\.at\(\s*"([^"]+)"`)
	typstMetadataRe   = regexp.MustCompile(`data\.metadata\.([a-zA-Z_][a-zA-Z0-9_]*)`)
	typstSyntaxHintRe = regexp.MustCompile(`(?m)^#(let|set|show|import|include|table|page|text|grid)\b|json\("data\.json"\)`)
)

// InspectTemplate infers a template's format ("docx", "odt", or "typst") from
// its filename extension and binary/text contents, and extracts expected
// placeholder names.
func InspectTemplate(fileName string, raw []byte) TemplateInspection {
	if len(raw) == 0 {
		return TemplateInspection{Valid: false, ErrorMessage: "Uploaded file is empty"}
	}
	ext := strings.ToLower(strings.TrimSpace(filepath.Ext(fileName)))

	// Check ZIP-based office documents (DOCX / ODT) first via magic bytes PK\x03\x04
	if len(raw) >= 4 && raw[0] == 'P' && raw[1] == 'K' {
		zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
		if err != nil {
			return TemplateInspection{Valid: false, ErrorMessage: fmt.Sprintf("Corrupt archive: %v", err)}
		}
		files := make(map[string]*zip.File, len(zr.File))
		for _, f := range zr.File {
			files[f.Name] = f
		}
		if _, hasWordDoc := files["word/document.xml"]; hasWordDoc {
			if ext != "" && ext != ".docx" {
				return TemplateInspection{
					Format:       "docx",
					Valid:        false,
					ErrorMessage: fmt.Sprintf("File content is a DOCX document, but extension is %s", ext),
				}
			}
			placeholders := extractZipXMLPlaceholders(zr.File, func(name string) bool {
				return name == "word/document.xml" ||
					strings.HasPrefix(name, "word/header") ||
					strings.HasPrefix(name, "word/footer")
			})
			return TemplateInspection{
				Format:       "docx",
				Valid:        true,
				Placeholders: placeholders,
			}
		}
		if _, hasContent := files["content.xml"]; hasContent {
			isODT := false
			if mf, ok := files["mimetype"]; ok {
				if data, err := readZipEntry(mf, 256); err == nil && strings.Contains(string(data), "opendocument") {
					isODT = true
				}
			}
			if _, hasManifest := files["META-INF/manifest.xml"]; hasManifest {
				isODT = true
			}
			if isODT {
				if ext != "" && ext != ".odt" {
					return TemplateInspection{
						Format:       "odt",
						Valid:        false,
						ErrorMessage: fmt.Sprintf("File content is an ODT document, but extension is %s", ext),
					}
				}
				placeholders := extractZipXMLPlaceholders(zr.File, func(name string) bool {
					return name == "content.xml" || name == "styles.xml"
				})
				return TemplateInspection{
					Format:       "odt",
					Valid:        true,
					Placeholders: placeholders,
				}
			}
		}
		return TemplateInspection{
			Valid:        false,
			ErrorMessage: "Unsupported ZIP archive: expected a .docx or .odt template",
		}
	}

	// Check UTF-8 text Typst templates (.typ / .typst)
	if utf8.Valid(raw) && !bytes.ContainsRune(raw, 0) {
		src := string(raw)
		if ext == ".typ" || ext == ".typst" || typstSyntaxHintRe.MatchString(src) {
			return TemplateInspection{
				Format:       "typst",
				Valid:        true,
				Placeholders: extractTypstPlaceholders(src),
				TypstSource:  src,
			}
		}
	}

	return TemplateInspection{
		Valid:        false,
		ErrorMessage: "Unsupported template file: upload a .docx, .odt, or .typ/.typst file",
	}
}

func readZipEntry(f *zip.File, limit int64) ([]byte, error) {
	rc, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	return io.ReadAll(io.LimitReader(rc, limit))
}

func extractZipXMLPlaceholders(files []*zip.File, match func(string) bool) []string {
	seen := make(map[string]struct{})
	for _, f := range files {
		if !match(f.Name) {
			continue
		}
		data, err := readZipEntry(f, 4*1024*1024)
		if err != nil {
			continue
		}
		// Strip XML tags so split Word/ODT runs like {{<w:t>col</w:t>}} heal cleanly.
		plain := xmlTagRe.ReplaceAllString(string(data), "")
		for _, m := range mustacheTokenRe.FindAllStringSubmatch(plain, -1) {
			if len(m) < 2 {
				continue
			}
			tok := strings.TrimSpace(m[1])
			if tok == "" || strings.HasPrefix(tok, "#") || strings.HasPrefix(tok, "/") || tok == "else" {
				continue
			}
			if strings.HasPrefix(tok, "report.") {
				continue
			}
			seen[tok] = struct{}{}
		}
	}
	out := make([]string, 0, len(seen))
	for k := range seen {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

func extractTypstPlaceholders(src string) []string {
	seen := make(map[string]struct{})
	for _, m := range typstRowAtRe.FindAllStringSubmatch(src, -1) {
		if len(m) >= 2 && strings.TrimSpace(m[1]) != "" {
			seen[m[1]] = struct{}{}
		}
	}
	for _, m := range typstMetadataRe.FindAllStringSubmatch(src, -1) {
		if len(m) >= 2 && strings.TrimSpace(m[1]) != "" {
			seen["metadata."+m[1]] = struct{}{}
		}
	}
	out := make([]string, 0, len(seen))
	for k := range seen {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}
