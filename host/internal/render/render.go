package render

import (
	"bytes"
	"context"
	"encoding/json"
	htmltmpl "html/template"
	texttmpl "text/template"

	sdkrender "github.com/project-baseplate/baseplate/sdk/go/render"
)

// TemplateData aliases sdk/go/render.TemplateData.
type TemplateData = sdkrender.TemplateData

// TypstPDF compiles source + dataJSON into a PDF using a sandboxed typst subprocess.
func TypstPDF(ctx context.Context, source string, dataJSON []byte, fontsDir string) ([]byte, error) {
	return sdkrender.TypstPDF(ctx, source, dataJSON, fontsDir)
}

// EmailOutput holds rendered email subject, HTML, and plain text bodies.
type EmailOutput struct {
	Subject string `json:"subject"`
	HTML    string `json:"html"`
	Text    string `json:"text"`
}

// RenderEmail renders subject, HTML, and text templates using decoded JSON data.
func RenderEmail(subjectSrc, htmlSrc, textSrc string, dataJSON []byte) (EmailOutput, error) {
	var data any
	if len(dataJSON) > 0 {
		if err := json.Unmarshal(dataJSON, &data); err != nil {
			return EmailOutput{}, err
		}
	}

	subjTmpl, err := texttmpl.New("subject").Parse(subjectSrc)
	if err != nil {
		return EmailOutput{}, err
	}
	var subjBuf bytes.Buffer
	if err := subjTmpl.Execute(&subjBuf, data); err != nil {
		return EmailOutput{}, err
	}

	htmlTmpl, err := htmltmpl.New("html").Parse(htmlSrc)
	if err != nil {
		return EmailOutput{}, err
	}
	var htmlBuf bytes.Buffer
	if err := htmlTmpl.Execute(&htmlBuf, data); err != nil {
		return EmailOutput{}, err
	}

	txtTmpl, err := texttmpl.New("text").Parse(textSrc)
	if err != nil {
		return EmailOutput{}, err
	}
	var txtBuf bytes.Buffer
	if err := txtTmpl.Execute(&txtBuf, data); err != nil {
		return EmailOutput{}, err
	}

	return EmailOutput{
		Subject: subjBuf.String(),
		HTML:    htmlBuf.String(),
		Text:    txtBuf.String(),
	}, nil
}

// RenderText renders a plain text/template (e.g., SMS).
func RenderText(src string, dataJSON []byte) (string, error) {
	var data any
	if len(dataJSON) > 0 {
		if err := json.Unmarshal(dataJSON, &data); err != nil {
			return "", err
		}
	}
	t, err := texttmpl.New("sms").Parse(src)
	if err != nil {
		return "", err
	}
	var buf bytes.Buffer
	if err := t.Execute(&buf, data); err != nil {
		return "", err
	}
	return buf.String(), nil
}

// EscapeCSVCell neutralizes spreadsheet formula injection (=, +, -, @).
func EscapeCSVCell(val string) string {
	return sdkrender.EscapeCSVCell(val)
}

// RenderCSV writes headers and rows with formula-injection escaping.
func RenderCSV(headers []string, rows [][]string) ([]byte, error) {
	return sdkrender.RenderCSV(headers, rows)
}

// RenderExcel builds an .xlsx workbook from headers and rows.
func RenderExcel(sheetName string, headers []string, rows [][]string) ([]byte, error) {
	return sdkrender.RenderExcel(sheetName, headers, rows)
}

// RenderODS builds an OpenDocument Spreadsheet (.ods) from headers and rows.
func RenderODS(sheetName string, headers []string, rows [][]string) ([]byte, error) {
	return sdkrender.RenderODS(sheetName, headers, rows)
}

// RenderDOCXTemplate renders a .docx template with {{field}} and {{#each rows}}...{{/each}} placeholders.
func RenderDOCXTemplate(templateBytes []byte, data TemplateData) ([]byte, error) {
	return sdkrender.RenderDOCXTemplate(templateBytes, data)
}

// RenderODTTemplate renders an .odt template with {{field}} and {{#each rows}}...{{/each}} placeholders.
func RenderODTTemplate(templateBytes []byte, data TemplateData) ([]byte, error) {
	return sdkrender.RenderODTTemplate(templateBytes, data)
}
