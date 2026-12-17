package jobs

import (
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"strings"

	"github.com/riverqueue/river"
)

// ImportJobArgs queues a bulk CSV ingestion job in River.
type ImportJobArgs struct {
	JobID    string            `json:"jobId"`
	TenantID string            `json:"tenantId"`
	Entity   string            `json:"entity"`
	FileKey  string            `json:"fileKey"`
	Mapping  map[string]string `json:"mapping"`
}

func (ImportJobArgs) Kind() string { return "platform.bulk_import" }

// ImportRowError records one validation failure during CSV ingestion.
type ImportRowError struct {
	Row     int               `json:"row"`
	Message string            `json:"message"`
	Values  map[string]string `json:"values"`
}

// ImportResult summarizes parsed CSV ingestion counts.
type ImportResult struct {
	TotalRows int                 `json:"totalRows"`
	ValidRows []map[string]string `json:"validRows"`
	Errors    []ImportRowError    `json:"errors"`
}

// ParseAndValidateCSV maps CSV columns to target fields and checks requiredFields.
func ParseAndValidateCSV(r io.Reader, mapping map[string]string, requiredFields []string) (ImportResult, error) {
	cr := csv.NewReader(r)
	cr.TrimLeadingSpace = true
	headers, err := cr.Read()
	if err != nil {
		return ImportResult{}, fmt.Errorf("read csv headers: %w", err)
	}
	colIdx := make(map[string]int, len(headers))
	for i, h := range headers {
		colIdx[strings.TrimSpace(h)] = i
	}

	var res ImportResult
	rowNum := 1
	for {
		rec, err := cr.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			res.Errors = append(res.Errors, ImportRowError{
				Row:     rowNum,
				Message: err.Error(),
			})
			res.TotalRows++
			rowNum++
			continue
		}
		res.TotalRows++
		mapped := make(map[string]string, len(mapping))
		for targetField, srcCol := range mapping {
			if idx, ok := colIdx[srcCol]; ok && idx < len(rec) {
				mapped[targetField] = strings.TrimSpace(rec[idx])
			} else {
				mapped[targetField] = ""
			}
		}

		var missing []string
		for _, req := range requiredFields {
			if strings.TrimSpace(mapped[req]) == "" {
				missing = append(missing, req)
			}
		}
		if len(missing) > 0 {
			res.Errors = append(res.Errors, ImportRowError{
				Row:     rowNum,
				Message: "missing required fields: " + strings.Join(missing, ", "),
				Values:  mapped,
			})
		} else {
			res.ValidRows = append(res.ValidRows, mapped)
		}
		rowNum++
	}
	return res, nil
}

// BuildErrorCSV formats row validation failures as a downloadable CSV report.
func BuildErrorCSV(errs []ImportRowError) []byte {
	var buf bytes.Buffer
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"row", "error", "raw_json"})
	for _, e := range errs {
		raw, _ := json.Marshal(e.Values)
		_ = w.Write([]string{fmt.Sprintf("%d", e.Row), e.Message, string(raw)})
	}
	w.Flush()
	return buf.Bytes()
}

type bulkImportWorker struct {
	river.WorkerDefaults[ImportJobArgs]
}

func (w *bulkImportWorker) Work(_ context.Context, _ *river.Job[ImportJobArgs]) error {
	return nil
}
