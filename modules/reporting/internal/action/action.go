package action

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/modules/reporting/graph/model"
	"github.com/project-baseplate/baseplate/modules/reporting/internal/compiler"
	"github.com/project-baseplate/baseplate/modules/reporting/internal/service"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"github.com/project-baseplate/baseplate/sdk/go/render"
)

const (
	previewRowLimit = 200
	exportRowLimit  = 50000
	defaultTypstDoc = `#let data = json("data.json")
#set page(margin: 18pt, flipped: true)
#set text(size: 9pt)

= #data.title
Generated: #data.generated_at | Rows: #data.row_count

#table(
  columns: data.headers.len(),
  inset: 5pt,
  ..data.headers.map(h => strong(h)),
  ..data.rows.map(r => data.headers.map(h => str(r.at(h, default: "")))).flatten()
)
`
)

type Actions struct {
	pool    *pgxpool.Pool
	svc     *service.Service
	hostSvc platformv1.HostServiceClient
}

func New(pool *pgxpool.Pool, svc *service.Service, hostSvc platformv1.HostServiceClient) *Actions {
	return &Actions{pool: pool, svc: svc, hostSvc: hostSvc}
}

func (a *Actions) ListDbCatalog(ctx context.Context) ([]*model.DbTable, error) {
	p, err := a.svc.Authorize(ctx, "reporting.view", "reporting.dbCatalog")
	if err != nil {
		return nil, err
	}
	tables, err := a.introspectCatalog(ctx, p.TenantID)
	if err != nil {
		return nil, err
	}
	out := make([]*model.DbTable, 0, len(tables))
	for _, t := range tables {
		cols := make([]*model.DbColumn, 0, len(t.Columns))
		for _, c := range t.Columns {
			cols = append(cols, &model.DbColumn{
				Name:     c.Name,
				DataType: c.DataType,
				Nullable: c.Nullable,
			})
		}
		fks := make([]*model.DbForeignKey, 0, len(t.ForeignKeys))
		for _, fk := range t.ForeignKeys {
			fks = append(fks, &model.DbForeignKey{
				ConstraintName: fk.ConstraintName,
				FromSchema:     fk.FromSchema,
				FromTable:      fk.FromTable,
				FromColumn:     fk.FromColumn,
				ToSchema:       fk.ToSchema,
				ToTable:        fk.ToTable,
				ToColumn:       fk.ToColumn,
			})
		}
		out = append(out, &model.DbTable{
			Schema:      t.Schema,
			Name:        t.Name,
			Columns:     cols,
			ForeignKeys: fks,
		})
	}
	return out, nil
}

func (a *Actions) introspectCatalog(ctx context.Context, tenantID string) ([]compiler.TableInfo, error) {
	if a.pool == nil {
		return nil, fmt.Errorf("database pool not initialized")
	}

	var result []compiler.TableInfo
	err := sdk.WithTenantTx(ctx, a.pool, tenantID, func(tx pgx.Tx) error {
		colRows, err := tx.Query(ctx, `
			SELECT c.table_schema, c.table_name, c.column_name, c.data_type, (c.is_nullable = 'YES')
			FROM information_schema.columns c
			JOIN information_schema.tables t
			  ON t.table_schema = c.table_schema AND t.table_name = c.table_name
			WHERE t.table_type = 'BASE TABLE'
			  AND c.table_schema NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'river')
			  AND c.table_name NOT LIKE 'goose_db_version%'
			  AND c.table_name NOT LIKE 'river_%'
			  AND NOT (c.table_schema = 'platform' AND c.table_name IN (
			      'users', 'sessions', 'refresh_tokens', 'api_keys', 'audit_logs',
			      'connectors', 'outbox', 'system_secrets', 'licenses'
			  ))
			ORDER BY c.table_schema, c.table_name, c.ordinal_position
		`)
		if err != nil {
			return err
		}
		defer colRows.Close()

		tableMap := make(map[string]*compiler.TableInfo)
		var order []string
		for colRows.Next() {
			var schema, table, col, dtype string
			var nullable bool
			if err := colRows.Scan(&schema, &table, &col, &dtype, &nullable); err != nil {
				return err
			}
			key := schema + "." + table
			ti, ok := tableMap[key]
			if !ok {
				ti = &compiler.TableInfo{Schema: schema, Name: table}
				tableMap[key] = ti
				order = append(order, key)
			}
			ti.Columns = append(ti.Columns, compiler.ColumnInfo{
				Name:     col,
				DataType: dtype,
				Nullable: nullable,
			})
		}
		if err := colRows.Err(); err != nil {
			return err
		}

		fkRows, err := tx.Query(ctx, `
			SELECT
				con.conname,
				ns_from.nspname,
				cl_from.relname,
				att_from.attname,
				ns_to.nspname,
				cl_to.relname,
				att_to.attname
			FROM pg_constraint con
			JOIN pg_class cl_from ON cl_from.oid = con.conrelid
			JOIN pg_namespace ns_from ON ns_from.oid = cl_from.relnamespace
			JOIN pg_attribute att_from ON att_from.attrelid = con.conrelid AND att_from.attnum = con.conkey[1]
			JOIN pg_class cl_to ON cl_to.oid = con.confrelid
			JOIN pg_namespace ns_to ON ns_to.oid = cl_to.relnamespace
			JOIN pg_attribute att_to ON att_to.attrelid = con.confrelid AND att_to.attnum = con.confkey[1]
			WHERE con.contype = 'f'
			  AND array_length(con.conkey, 1) = 1
			  AND ns_from.nspname NOT IN ('pg_catalog', 'information_schema', 'river')
		`)
		if err != nil {
			return err
		}
		defer fkRows.Close()

		for fkRows.Next() {
			var fk compiler.ForeignKeyInfo
			if err := fkRows.Scan(&fk.ConstraintName, &fk.FromSchema, &fk.FromTable, &fk.FromColumn, &fk.ToSchema, &fk.ToTable, &fk.ToColumn); err != nil {
				return err
			}
			fromKey := fk.FromSchema + "." + fk.FromTable
			if ti, ok := tableMap[fromKey]; ok {
				if _, targetOK := tableMap[fk.ToSchema+"."+fk.ToTable]; targetOK {
					ti.ForeignKeys = append(ti.ForeignKeys, fk)
				}
			}
		}
		if err := fkRows.Err(); err != nil {
			return err
		}

		for _, key := range order {
			result = append(result, *tableMap[key])
		}
		return nil
	})
	return result, err
}

func (a *Actions) PreviewSQL(ctx context.Context, sqlText string, paramsJSON *string) (*model.QueryPreviewResult, error) {
	p, err := a.svc.Authorize(ctx, "reporting.sql.execute", "reporting.previewSql")
	if err != nil {
		return nil, err
	}
	return a.runSQLPreview(ctx, p.TenantID, sqlText, paramsJSON)
}

func (a *Actions) RunSavedReportPreview(ctx context.Context, id string, paramsJSON *string, limit *int, offset *int) (*model.QueryPreviewResult, error) {
	p, err := a.svc.Authorize(ctx, "reporting.view", "reporting.runSavedReportPreview")
	if err != nil {
		return nil, err
	}
	var sqlText string
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, `
			SELECT sql_text
			FROM reporting.saved_reports
			WHERE id = $1::uuid AND deleted_at IS NULL
		`, id).Scan(&sqlText)
	})
	if err != nil {
		return nil, fmt.Errorf("saved report not found: %w", err)
	}
	lim := 50
	if limit != nil && *limit > 0 {
		lim = *limit
		if lim > previewRowLimit {
			lim = previewRowLimit
		}
	}
	off := 0
	if offset != nil && *offset > 0 {
		off = *offset
	}
	return a.runSQLPreviewPage(ctx, p.TenantID, sqlText, paramsJSON, lim, off)
}

func (a *Actions) runSQLPreview(ctx context.Context, tenantID, sqlText string, paramsJSON *string) (*model.QueryPreviewResult, error) {
	return a.runSQLPreviewPage(ctx, tenantID, sqlText, paramsJSON, previewRowLimit, 0)
}

func (a *Actions) runSQLPreviewPage(ctx context.Context, tenantID, sqlText string, paramsJSON *string, limit, offset int) (*model.QueryPreviewResult, error) {
	params := parseParams(paramsJSON)
	compiledSQL, args, err := compiler.PreparePowerSQL(sqlText, params)
	if err != nil {
		return nil, err
	}
	wrapped := fmt.Sprintf("SELECT * FROM (%s) AS _preview_q LIMIT %d OFFSET %d", compiledSQL, limit+1, offset)
	headers, rows, err := a.executeReadOnlyQuery(ctx, tenantID, wrapped, args)
	if err != nil {
		return nil, err
	}
	hasMore := false
	if len(rows) > limit {
		hasMore = true
		rows = rows[:limit]
	}
	return &model.QueryPreviewResult{
		Headers:    headers,
		Keys:       headers,
		Rows:       rows,
		TotalShown: len(rows),
		HasMore:    hasMore,
	}, nil
}

func (a *Actions) PreviewSavedReportPdf(ctx context.Context, id string, paramsJSON *string, overrideTemplateID *string) (*model.PDFPreviewResult, error) {
	p, err := a.svc.Authorize(ctx, "reporting.view", "reporting.previewSavedReportPdf")
	if err != nil {
		return nil, err
	}
	var title, sqlText, outputFormatsJSON string
	var templateID *string
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, `
			SELECT name, sql_text, template_id::text, output_formats_json::text
			FROM reporting.saved_reports
			WHERE id = $1::uuid AND deleted_at IS NULL
		`, id).Scan(&title, &sqlText, &templateID, &outputFormatsJSON)
	})
	if err != nil {
		return nil, fmt.Errorf("saved report not found: %w", err)
	}
	resolvedTmpl := resolveOutputTemplateID(overrideTemplateID, "pdf", outputFormatsJSON, templateID)
	return a.renderSQLPdfPreview(ctx, p.TenantID, title, sqlText, resolvedTmpl, paramsJSON)
}

type outputFormatEntry struct {
	Format     string  `json:"format"`
	TemplateID *string `json:"templateId,omitempty"`
}

func resolveOutputTemplateID(explicit *string, format, outputFormatsJSON string, fallback *string) *string {
	if explicit != nil && strings.TrimSpace(*explicit) != "" {
		return explicit
	}
	if strings.TrimSpace(outputFormatsJSON) != "" {
		var entries []outputFormatEntry
		if err := json.Unmarshal([]byte(outputFormatsJSON), &entries); err == nil {
			for _, e := range entries {
				if strings.EqualFold(strings.TrimSpace(e.Format), format) && e.TemplateID != nil && strings.TrimSpace(*e.TemplateID) != "" {
					return e.TemplateID
				}
			}
		}
	}
	return fallback
}

func (a *Actions) PreviewSQLPdf(ctx context.Context, sqlText string, paramsJSON *string, templateID *string, title *string) (*model.PDFPreviewResult, error) {
	p, err := a.svc.Authorize(ctx, "reporting.sql.execute", "reporting.previewSqlPdf")
	if err != nil {
		return nil, err
	}
	reportTitle := strings.TrimSpace(derefStr(title))
	if reportTitle == "" {
		reportTitle = "Report Preview"
	}
	return a.renderSQLPdfPreview(ctx, p.TenantID, reportTitle, sqlText, templateID, paramsJSON)
}

func (a *Actions) renderSQLPdfPreview(ctx context.Context, tenantID, title, sqlText string, templateID *string, paramsJSON *string) (*model.PDFPreviewResult, error) {
	preview, err := a.runSQLPreview(ctx, tenantID, sqlText, paramsJSON)
	if err != nil {
		return nil, err
	}
	pdfBytes, _, _, err := a.renderOutput(ctx, tenantID, title, "pdf", templateID, preview.Headers, preview.Rows, derefStr(paramsJSON))
	if err != nil {
		return nil, err
	}
	return &model.PDFPreviewResult{
		PDFBase64: base64.StdEncoding.EncodeToString(pdfBytes),
		RowCount:  len(preview.Rows),
	}, nil
}

func (a *Actions) InspectUploadedTemplate(ctx context.Context, fileName string, fileBase64 string) (*model.TemplateInspectionResult, error) {
	if _, err := a.svc.Authorize(ctx, "reporting.templates.manage", "reporting.inspectUploadedTemplate"); err != nil {
		return nil, err
	}
	cleaned := strings.TrimSpace(fileBase64)
	if idx := strings.Index(cleaned, ","); idx >= 0 && strings.HasPrefix(cleaned[:idx], "data:") {
		cleaned = cleaned[idx+1:]
	}
	raw, err := base64.StdEncoding.DecodeString(cleaned)
	if err != nil {
		return &model.TemplateInspectionResult{
			Valid:        false,
			ErrorMessage: fmt.Sprintf("Invalid base64 file content: %v", err),
			Placeholders: []string{},
		}, nil
	}
	res := compiler.InspectTemplate(fileName, raw)
	placeholders := res.Placeholders
	if placeholders == nil {
		placeholders = []string{}
	}
	return &model.TemplateInspectionResult{
		Format:       res.Format,
		Valid:        res.Valid,
		ErrorMessage: res.ErrorMessage,
		Placeholders: placeholders,
		TypstSource:  res.TypstSource,
	}, nil
}

type paramSchemaEntry struct {
	Key       string `json:"key"`
	LookupSQL string `json:"lookupSql"`
}

func (a *Actions) PreviewParamLookup(
	ctx context.Context,
	reportID *string,
	paramKey *string,
	sqlText *string,
	search *string,
) ([]*model.LookupOption, error) {
	p, err := a.svc.Authorize(ctx, "reporting.view", "reporting.previewParamLookup")
	if err != nil {
		return nil, err
	}

	rawSQL := strings.TrimSpace(derefStr(sqlText))
	rid := strings.TrimSpace(derefStr(reportID))
	pkey := strings.TrimSpace(derefStr(paramKey))

	if rid != "" {
		var paramsSchemaJSON string
		err := sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
			return tx.QueryRow(ctx, `
				SELECT params_schema_json::text
				FROM reporting.saved_reports
				WHERE id = $1::uuid AND deleted_at IS NULL
			`, rid).Scan(&paramsSchemaJSON)
		})
		if err != nil {
			return nil, fmt.Errorf("saved report not found: %w", err)
		}
		var defs []paramSchemaEntry
		if err := json.Unmarshal([]byte(paramsSchemaJSON), &defs); err != nil {
			return nil, fmt.Errorf("invalid params schema: %w", err)
		}
		found := ""
		for _, d := range defs {
			if d.Key == pkey {
				found = strings.TrimSpace(d.LookupSQL)
				break
			}
		}
		if found == "" {
			return []*model.LookupOption{}, nil
		}
		rawSQL = found
	} else {
		if _, err := a.svc.Authorize(ctx, "reporting.sql.execute", "reporting.previewParamLookup"); err != nil {
			return nil, err
		}
	}

	if rawSQL == "" {
		return []*model.LookupOption{}, nil
	}

	q := strings.TrimSpace(derefStr(search))
	compiledSQL, args, err := compiler.PreparePowerSQL(rawSQL, map[string]any{
		"search": q,
		"q":      q,
	})
	if err != nil {
		return nil, err
	}
	wrapped := fmt.Sprintf("SELECT * FROM (%s) AS _lookup_q LIMIT 100", compiledSQL)
	_, rows, err := a.executeReadOnlyQuery(ctx, p.TenantID, wrapped, args)
	if err != nil {
		return nil, err
	}

	qLower := strings.ToLower(q)
	out := make([]*model.LookupOption, 0, len(rows))
	for _, row := range rows {
		if len(row) == 0 {
			continue
		}
		val := row[0]
		lbl := val
		if len(row) > 1 && strings.TrimSpace(row[1]) != "" {
			lbl = row[1]
		}
		if qLower != "" && !strings.Contains(strings.ToLower(lbl), qLower) && !strings.Contains(strings.ToLower(val), qLower) {
			continue
		}
		out = append(out, &model.LookupOption{
			Value: val,
			Label: lbl,
		})
	}
	return out, nil
}

func (a *Actions) executeReadOnlyQuery(ctx context.Context, tenantID, query string, args []any) ([]string, [][]string, error) {
	if a.pool == nil {
		return nil, nil, fmt.Errorf("database pool not initialized")
	}
	var headers []string
	var outRows [][]string

	err := sdk.WithTenantTx(ctx, a.pool, tenantID, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SET TRANSACTION READ ONLY`); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `SET LOCAL statement_timeout = '15000'`); err != nil {
			return err
		}
		rows, err := tx.Query(ctx, query, args...)
		if err != nil {
			return err
		}
		defer rows.Close()

		fds := rows.FieldDescriptions()
		headers = make([]string, len(fds))
		for i, fd := range fds {
			headers[i] = string(fd.Name)
		}
		for rows.Next() {
			vals, err := rows.Values()
			if err != nil {
				return err
			}
			rowStr := make([]string, len(vals))
			for i, v := range vals {
				rowStr[i] = formatCellValue(v)
			}
			outRows = append(outRows, rowStr)
		}
		return rows.Err()
	})
	return headers, outRows, err
}

func formatCellValue(v any) string {
	if v == nil {
		return ""
	}
	switch t := v.(type) {
	case time.Time:
		return t.Format(time.RFC3339)
	case []byte:
		return string(t)
	case [16]byte:
		u, err := uuid.FromBytes(t[:])
		if err == nil {
			return u.String()
		}
		return fmt.Sprintf("%x", t)
	default:
		return fmt.Sprintf("%v", v)
	}
}

func parseParams(raw *string) map[string]any {
	out := make(map[string]any)
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return out
	}
	_ = json.Unmarshal([]byte(*raw), &out)
	return out
}

func (a *Actions) ListSavedReports(ctx context.Context) ([]*model.SavedReport, error) {
	p, err := a.svc.Authorize(ctx, "reporting.view", "reporting.savedReports")
	if err != nil {
		return nil, err
	}
	var out []*model.SavedReport
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		var totalEver int
		if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM reporting.saved_reports`).Scan(&totalEver); err == nil && totalEver == 0 {
			_, _ = a.seedSampleDataTx(ctx, tx, p.TenantID, p.UserID)
		}
		rows, err := tx.Query(ctx, `
			SELECT id::text, name, description, mode, spec_json::text, sql_text,
			       params_schema_json::text, default_format, template_id::text,
			       output_formats_json::text, tags,
			       created_by, is_shared, created_at, updated_at
			FROM reporting.saved_reports
			WHERE deleted_at IS NULL
			ORDER BY updated_at DESC
		`)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var r model.SavedReport
			var createdAt, updatedAt time.Time
			if err := rows.Scan(&r.ID, &r.Name, &r.Description, &r.Mode, &r.SpecJSON, &r.SQLText,
				&r.ParamsSchemaJSON, &r.DefaultFormat, &r.TemplateID,
				&r.OutputFormatsJSON, &r.Tags,
				&r.CreatedBy, &r.IsShared,
				&createdAt, &updatedAt); err != nil {
				return err
			}
			if r.Tags == nil {
				r.Tags = []string{}
			}
			r.CreatedAt = createdAt.Format(time.RFC3339)
			r.UpdatedAt = updatedAt.Format(time.RFC3339)
			out = append(out, &r)
		}
		return rows.Err()
	})
	return out, err
}

func (a *Actions) SaveReport(ctx context.Context, input model.SaveReportInput) (*model.SavedReport, error) {
	p, err := a.svc.Authorize(ctx, "reporting.sql.execute", "reporting.saveReport")
	if err != nil {
		return nil, err
	}
	specJSON := "{}"
	mode := "sql"
	sqlText := ""
	if input.SQLText != nil {
		sqlText = *input.SQLText
	}
	paramsSchema := "[]"
	if input.ParamsSchemaJSON != nil && strings.TrimSpace(*input.ParamsSchemaJSON) != "" {
		paramsSchema = *input.ParamsSchemaJSON
	}
	defFormat := "csv"
	if input.DefaultFormat != nil && strings.TrimSpace(*input.DefaultFormat) != "" {
		defFormat = strings.ToLower(strings.TrimSpace(*input.DefaultFormat))
	}
	desc := ""
	if input.Description != nil {
		desc = *input.Description
	}
	isShared := true
	if input.IsShared != nil {
		isShared = *input.IsShared
	}

	outputFormatsJSON := "[]"
	if input.OutputFormatsJSON != nil && strings.TrimSpace(*input.OutputFormatsJSON) != "" {
		outputFormatsJSON = *input.OutputFormatsJSON
	}
	tags := normalizeTags(input.Tags)

	var res model.SavedReport
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		var createdAt, updatedAt time.Time
		if input.ID != nil && *input.ID != "" {
			err := tx.QueryRow(ctx, `
				UPDATE reporting.saved_reports
				SET name = $2, description = $3, mode = $4, spec_json = $5::jsonb,
				    sql_text = $6, params_schema_json = $7::jsonb, default_format = $8,
				    template_id = NULLIF($9, '')::uuid, output_formats_json = $10::jsonb,
				    tags = $11, is_shared = $12, updated_at = now()
				WHERE id = $1::uuid AND deleted_at IS NULL
				RETURNING id::text, name, description, mode, spec_json::text, sql_text,
				          params_schema_json::text, default_format, template_id::text,
				          output_formats_json::text, tags,
				          created_by, is_shared, created_at, updated_at
			`, *input.ID, input.Name, desc, mode, specJSON, sqlText, paramsSchema, defFormat,
				derefStr(input.TemplateID), outputFormatsJSON, tags, isShared).Scan(
				&res.ID, &res.Name, &res.Description, &res.Mode, &res.SpecJSON, &res.SQLText,
				&res.ParamsSchemaJSON, &res.DefaultFormat, &res.TemplateID,
				&res.OutputFormatsJSON, &res.Tags,
				&res.CreatedBy, &res.IsShared,
				&createdAt, &updatedAt,
			)
			if err != nil {
				return err
			}
		} else {
			err := tx.QueryRow(ctx, `
				INSERT INTO reporting.saved_reports (
					tenant_id, name, description, mode, spec_json, sql_text,
					params_schema_json, default_format, template_id, output_formats_json, tags,
					created_by, is_shared
				) VALUES (
					$1::uuid, $2, $3, $4, $5::jsonb, $6,
					$7::jsonb, $8, NULLIF($9, '')::uuid, $10::jsonb, $11,
					$12, $13
				)
				RETURNING id::text, name, description, mode, spec_json::text, sql_text,
				          params_schema_json::text, default_format, template_id::text,
				          output_formats_json::text, tags,
				          created_by, is_shared, created_at, updated_at
			`, p.TenantID, input.Name, desc, mode, specJSON, sqlText, paramsSchema, defFormat,
				derefStr(input.TemplateID), outputFormatsJSON, tags, p.UserID, isShared).Scan(
				&res.ID, &res.Name, &res.Description, &res.Mode, &res.SpecJSON, &res.SQLText,
				&res.ParamsSchemaJSON, &res.DefaultFormat, &res.TemplateID,
				&res.OutputFormatsJSON, &res.Tags,
				&res.CreatedBy, &res.IsShared,
				&createdAt, &updatedAt,
			)
			if err != nil {
				return err
			}
		}
		if res.Tags == nil {
			res.Tags = []string{}
		}
		res.CreatedAt = createdAt.Format(time.RFC3339)
		res.UpdatedAt = updatedAt.Format(time.RFC3339)
		return nil
	})
	return &res, err
}

func normalizeTags(raw []string) []string {
	seen := make(map[string]struct{})
	out := make([]string, 0, len(raw))
	for _, t := range raw {
		trimmed := strings.TrimSpace(t)
		if trimmed == "" {
			continue
		}
		key := strings.ToLower(trimmed)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, trimmed)
	}
	return out
}

func (a *Actions) DeleteReport(ctx context.Context, id string) (bool, error) {
	p, err := a.svc.Authorize(ctx, "reporting.sql.execute", "reporting.deleteReport")
	if err != nil {
		return false, err
	}
	var affected int64
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE reporting.saved_reports SET deleted_at = now() WHERE id = $1::uuid AND deleted_at IS NULL`, id)
		if err != nil {
			return err
		}
		affected = tag.RowsAffected()
		return nil
	})
	return affected > 0, err
}

func (a *Actions) SeedSampleReports(ctx context.Context) (int, error) {
	p, err := a.svc.Authorize(ctx, "reporting.sql.execute", "reporting.seedSampleReports")
	if err != nil {
		return 0, err
	}
	var count int
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		var seedErr error
		count, seedErr = a.seedSampleDataTx(ctx, tx, p.TenantID, p.UserID)
		return seedErr
	})
	return count, err
}

func (a *Actions) seedSampleDataTx(ctx context.Context, tx pgx.Tx, tenantID, userID string) (int, error) {
	var tmplID string
	err := tx.QueryRow(ctx, `
		SELECT id::text
		FROM reporting.report_templates
		WHERE name = 'Executive Table (Typst)' AND deleted_at IS NULL
		LIMIT 1
	`).Scan(&tmplID)
	if err != nil {
		if err := tx.QueryRow(ctx, `
			INSERT INTO reporting.report_templates (
				tenant_id, name, description, format, typst_source, created_by
			) VALUES ($1::uuid, $2, $3, 'typst', $4, $5)
			RETURNING id::text
		`, tenantID, "Executive Table (Typst)", "Clean landscape PDF table template using data.json", defaultTypstDoc, userID).Scan(&tmplID); err != nil {
			return 0, err
		}
	}

	samples := []struct {
		name         string
		description  string
		sqlText      string
		paramsSchema string
		format       string
		templateID   *string
	}{
		{
			name:        "Report Export Activity",
			description: "Audit trail of generated report exports filtered by date range and status.",
			sqlText: `SELECT
  title,
  format,
  status,
  row_count,
  requested_by,
  created_at::date AS export_date
FROM reporting.report_runs
WHERE deleted_at IS NULL
  AND (:status::text IS NULL OR :status::text = '' OR status = :status::text)
  AND (:period_start::date IS NULL OR created_at::date >= :period_start::date)
  AND (:period_end::date IS NULL OR created_at::date <= :period_end::date)
ORDER BY created_at DESC`,
			paramsSchema: `[
  {"key":"status","label":"Export Status","type":"select","required":false,"defaultValue":"","options":["pending","running","completed","failed"]},
  {"key":"period","label":"Created Date Range","type":"date_range","required":false,"startParam":"period_start","endParam":"period_end"}
]`,
			format: "csv",
		},
		{
			name:        "Saved Reports Catalog (PDF)",
			description: "Formatted PDF summary of saved SQL reports, optionally filtered by creator.",
			sqlText: `SELECT
  name,
  default_format AS output_format,
  created_by,
  updated_at::date AS last_updated
FROM reporting.saved_reports
WHERE deleted_at IS NULL
  AND (:owner::text IS NULL OR :owner::text = '' OR created_by = :owner::text)
ORDER BY updated_at DESC`,
			paramsSchema: `[
  {"key":"owner","label":"Created By User","type":"user","required":false,"defaultValue":"","userValueField":"id"}
]`,
			format:     "pdf",
			templateID: &tmplID,
		},
		{
			name:        "Database Schema Inventory",
			description: "Inspect tables and column counts across accessible database schemas.",
			sqlText: `SELECT
  c.table_schema AS schema_name,
  c.table_name,
  COUNT(*) AS column_count
FROM information_schema.columns c
WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema')
  AND (:schema_filter::text IS NULL OR :schema_filter::text = '' OR c.table_schema ILIKE '%' || :schema_filter::text || '%')
GROUP BY c.table_schema, c.table_name
HAVING COUNT(*) >= COALESCE(:min_columns::int, 1)
ORDER BY c.table_schema, c.table_name`,
			paramsSchema: `[
  {"key":"schema_filter","label":"Schema Filter","type":"text","required":false,"defaultValue":""},
  {"key":"min_columns","label":"Minimum Columns","type":"number","required":false,"defaultValue":"1"}
]`,
			format: "csv",
		},
	}

	inserted := 0
	for _, s := range samples {
		var exists bool
		_ = tx.QueryRow(ctx, `
			SELECT EXISTS(
				SELECT 1 FROM reporting.saved_reports WHERE name = $1 AND deleted_at IS NULL
			)
		`, s.name).Scan(&exists)
		if exists {
			continue
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO reporting.saved_reports (
				tenant_id, name, description, mode, spec_json, sql_text,
				params_schema_json, default_format, template_id, created_by, is_shared
			) VALUES (
				$1::uuid, $2, $3, 'sql', '{}'::jsonb, $4,
				$5::jsonb, $6, NULLIF($7, '')::uuid, $8, TRUE
			)
		`, tenantID, s.name, s.description, s.sqlText, s.paramsSchema, s.format, derefStr(s.templateID), userID); err != nil {
			return inserted, err
		}
		inserted++
	}
	return inserted, nil
}

func (a *Actions) ListTemplates(ctx context.Context) ([]*model.ReportTemplate, error) {
	p, err := a.svc.Authorize(ctx, "reporting.view", "reporting.reportTemplates")
	if err != nil {
		return nil, err
	}
	var out []*model.ReportTemplate
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		rows, err := tx.Query(ctx, `
			SELECT id::text, name, description, format, file_key, typst_source, created_by, created_at, updated_at
			FROM reporting.report_templates
			WHERE deleted_at IS NULL
			ORDER BY updated_at DESC
		`)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var t model.ReportTemplate
			var createdAt, updatedAt time.Time
			if err := rows.Scan(&t.ID, &t.Name, &t.Description, &t.Format, &t.FileKey, &t.TypstSource,
				&t.CreatedBy, &createdAt, &updatedAt); err != nil {
				return err
			}
			t.CreatedAt = createdAt.Format(time.RFC3339)
			t.UpdatedAt = updatedAt.Format(time.RFC3339)
			out = append(out, &t)
		}
		return rows.Err()
	})
	return out, err
}

func (a *Actions) CreateTemplate(ctx context.Context, input model.CreateTemplateInput) (*model.ReportTemplate, error) {
	p, err := a.svc.Authorize(ctx, "reporting.templates.manage", "reporting.createReportTemplate")
	if err != nil {
		return nil, err
	}
	format := strings.ToLower(strings.TrimSpace(input.Format))
	if format != "docx" && format != "odt" && format != "typst" {
		return nil, fmt.Errorf("template format must be docx, odt, or typst")
	}

	var rawBytes []byte
	if input.FileBase64 != nil && strings.TrimSpace(*input.FileBase64) != "" {
		rawBytes, err = base64.StdEncoding.DecodeString(*input.FileBase64)
		if err != nil {
			return nil, fmt.Errorf("invalid base64 template file: %w", err)
		}
	}
	typstSrc := derefStr(input.TypstSource)
	desc := derefStr(input.Description)
	fileKey := ""
	if len(rawBytes) > 0 && a.hostSvc != nil {
		fileKey = fmt.Sprintf("reporting/templates/%s/%s.%s", p.TenantID, uuid.NewString(), format)
		if _, err := sdk.PutFile(ctx, a.hostSvc, p.TenantID, fileKey, "application/octet-stream", bytes.NewReader(rawBytes)); err != nil {
			return nil, fmt.Errorf("store template file: %w", err)
		}
	}

	var res model.ReportTemplate
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		var createdAt, updatedAt time.Time
		if input.ID != nil && *input.ID != "" {
			err := tx.QueryRow(ctx, `
				UPDATE reporting.report_templates
				SET name = $2, description = $3, format = $4,
				    file_key = CASE WHEN $5 <> '' THEN $5 ELSE file_key END,
				    template_bytes = CASE WHEN $6::bytea IS NOT NULL THEN $6::bytea ELSE template_bytes END,
				    typst_source = $7, updated_at = now()
				WHERE id = $1::uuid AND deleted_at IS NULL
				RETURNING id::text, name, description, format, file_key, typst_source, created_by, created_at, updated_at
			`, *input.ID, input.Name, desc, format, fileKey, rawBytes, typstSrc).Scan(
				&res.ID, &res.Name, &res.Description, &res.Format, &res.FileKey, &res.TypstSource,
				&res.CreatedBy, &createdAt, &updatedAt,
			)
			if err != nil {
				return err
			}
		} else {
			err := tx.QueryRow(ctx, `
				INSERT INTO reporting.report_templates (
					tenant_id, name, description, format, file_key, template_bytes, typst_source, created_by
				) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8)
				RETURNING id::text, name, description, format, file_key, typst_source, created_by, created_at, updated_at
			`, p.TenantID, input.Name, desc, format, fileKey, rawBytes, typstSrc, p.UserID).Scan(
				&res.ID, &res.Name, &res.Description, &res.Format, &res.FileKey, &res.TypstSource,
				&res.CreatedBy, &createdAt, &updatedAt,
			)
			if err != nil {
				return err
			}
		}
		res.CreatedAt = createdAt.Format(time.RFC3339)
		res.UpdatedAt = updatedAt.Format(time.RFC3339)
		return nil
	})
	return &res, err
}

func (a *Actions) DeleteTemplate(ctx context.Context, id string) (bool, error) {
	p, err := a.svc.Authorize(ctx, "reporting.templates.manage", "reporting.deleteReportTemplate")
	if err != nil {
		return false, err
	}
	var affected int64
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE reporting.report_templates SET deleted_at = now() WHERE id = $1::uuid AND deleted_at IS NULL`, id)
		if err != nil {
			return err
		}
		affected = tag.RowsAffected()
		return nil
	})
	return affected > 0, err
}

func (a *Actions) ListReportRuns(ctx context.Context, limit *int) ([]*model.ReportRun, error) {
	p, err := a.svc.Authorize(ctx, "reporting.view", "reporting.reportRuns")
	if err != nil {
		return nil, err
	}
	lim := 50
	if limit != nil && *limit > 0 && *limit <= 200 {
		lim = *limit
	}
	var out []*model.ReportRun
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		rows, err := tx.Query(ctx, `
			SELECT id::text, saved_report_id::text, title, mode, format, template_id::text,
			       status, row_count, file_key, file_size, error_message, requested_by,
			       started_at, completed_at, created_at
			FROM reporting.report_runs
			WHERE deleted_at IS NULL
			ORDER BY created_at DESC
			LIMIT $1
		`, lim)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var r model.ReportRun
			var fileSize int64
			var startedAt, completedAt *time.Time
			var createdAt time.Time
			if err := rows.Scan(&r.ID, &r.SavedReportID, &r.Title, &r.Mode, &r.Format, &r.TemplateID,
				&r.Status, &r.RowCount, &r.FileKey, &fileSize, &r.ErrorMessage, &r.RequestedBy,
				&startedAt, &completedAt, &createdAt); err != nil {
				return err
			}
			r.FileSize = int(fileSize)
			if startedAt != nil {
				s := startedAt.Format(time.RFC3339)
				r.StartedAt = &s
			}
			if completedAt != nil {
				s := completedAt.Format(time.RFC3339)
				r.CompletedAt = &s
			}
			r.CreatedAt = createdAt.Format(time.RFC3339)
			if r.Status == "completed" && r.FileKey != "" && a.hostSvc != nil {
				if url, err := sdk.GetFileURL(ctx, a.hostSvc, p.TenantID, r.FileKey, 24*time.Hour); err == nil {
					r.DownloadURL = url
				}
			}
			out = append(out, &r)
		}
		return rows.Err()
	})
	return out, err
}

type exportJobPayload struct {
	RunID    string `json:"runId"`
	TenantID string `json:"tenantId"`
	UserID   string `json:"userId"`
}

func (a *Actions) RunReportExport(ctx context.Context, input model.RunReportExportInput) (*model.ReportRun, error) {
	p, err := a.svc.Authorize(ctx, "reporting.export", "reporting.runReportExport")
	if err != nil {
		return nil, err
	}
	savedReportID := strings.TrimSpace(derefStr(input.SavedReportID))
	if savedReportID == "" {
		if _, err := a.svc.Authorize(ctx, "reporting.sql.execute", "reporting.runReportExport"); err != nil {
			return nil, err
		}
	}

	format := strings.ToLower(strings.TrimSpace(derefStr(input.Format)))
	templateID := strings.TrimSpace(derefStr(input.TemplateID))

	specJSON := "{}"
	paramsJSON := "{}"
	if input.ParamsJSON != nil && strings.TrimSpace(*input.ParamsJSON) != "" {
		paramsJSON = *input.ParamsJSON
	}
	sqlText := derefStr(input.SQLText)

	var res model.ReportRun
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		if savedReportID != "" && strings.TrimSpace(sqlText) == "" {
			var dbTemplateID *string
			var dbDefaultFormat, dbOutputFormatsJSON string
			if err := tx.QueryRow(ctx, `
				SELECT sql_text, default_format, template_id::text, output_formats_json::text
				FROM reporting.saved_reports
				WHERE id = $1::uuid AND deleted_at IS NULL
			`, savedReportID).Scan(&sqlText, &dbDefaultFormat, &dbTemplateID, &dbOutputFormatsJSON); err != nil {
				return fmt.Errorf("saved report not found: %w", err)
			}
			if format == "" {
				format = dbDefaultFormat
			}
			if templateID == "" {
				if resolved := resolveOutputTemplateID(nil, format, dbOutputFormatsJSON, dbTemplateID); resolved != nil {
					templateID = *resolved
				}
			}
		}
		if format == "" && templateID != "" {
			_ = tx.QueryRow(ctx, `SELECT format FROM reporting.report_templates WHERE id = $1::uuid AND deleted_at IS NULL`, templateID).Scan(&format)
		}
		if format == "" {
			format = "csv"
		}

		var createdAt time.Time
		err := tx.QueryRow(ctx, `
			INSERT INTO reporting.report_runs (
				tenant_id, saved_report_id, title, mode, format, template_id,
				spec_json, sql_text, params_json, status, requested_by
			) VALUES (
				$1::uuid, NULLIF($2, '')::uuid, $3, 'sql', $4, NULLIF($5, '')::uuid,
				$6::jsonb, $7, $8::jsonb, 'pending', $9
			)
			RETURNING id::text, saved_report_id::text, title, mode, format, template_id::text,
			          status, row_count, file_key, file_size, error_message, requested_by, created_at
		`, p.TenantID, savedReportID, input.Title, format, templateID,
			specJSON, sqlText, paramsJSON, p.UserID).Scan(
			&res.ID, &res.SavedReportID, &res.Title, &res.Mode, &res.Format, &res.TemplateID,
			&res.Status, &res.RowCount, &res.FileKey, &res.FileSize, &res.ErrorMessage, &res.RequestedBy, &createdAt,
		)
		if err != nil {
			return err
		}
		res.CreatedAt = createdAt.Format(time.RFC3339)

		payloadBytes, err := json.Marshal(exportJobPayload{
			RunID:    res.ID,
			TenantID: p.TenantID,
			UserID:   p.UserID,
		})
		if err != nil {
			return err
		}
		return sdk.InsertOutbox(ctx, tx, p.TenantID, "job", "reporting.export", payloadBytes)
	})
	return &res, err
}

// HandleExportJob executes a queued background report export job.
func (a *Actions) HandleExportJob(ctx context.Context, payloadJSON []byte) error {
	var job exportJobPayload
	if err := json.Unmarshal(payloadJSON, &job); err != nil {
		return err
	}

	var title, mode, format, specJSON, sqlText, paramsJSON string
	var templateID *string

	err := sdk.WithTenantTx(ctx, a.pool, job.TenantID, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, `
			UPDATE reporting.report_runs
			SET status = 'running', started_at = now()
			WHERE id = $1::uuid AND deleted_at IS NULL AND status <> 'completed'
			RETURNING title, mode, format, template_id::text, spec_json::text, sql_text, params_json::text
		`, job.RunID).Scan(&title, &mode, &format, &templateID, &specJSON, &sqlText, &paramsJSON)
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return err
	}

	failRun := func(runErr error) error {
		if updateErr := sdk.WithTenantTx(ctx, a.pool, job.TenantID, func(tx pgx.Tx) error {
			_, e := tx.Exec(ctx, `
				UPDATE reporting.report_runs
				SET status = 'failed', error_message = $2, completed_at = now()
				WHERE id = $1::uuid
			`, job.RunID, runErr.Error())
			return e
		}); updateErr != nil {
			slog.ErrorContext(ctx, "reporting: failed to mark export run as failed", "run_id", job.RunID, "err", updateErr)
		}
		if a.hostSvc != nil {
			_, _ = sdk.Notify(ctx, a.hostSvc, sdk.NotificationInput{
				TenantID:  job.TenantID,
				Channel:   "in_app",
				Recipient: job.UserID,
				Title:     fmt.Sprintf("Report failed: %s", title),
				Body:      runErr.Error(),
				Category:  "workflow",
				Severity:  "error",
				ActionURL: "/reporting/runs",
			})
		}
		return runErr
	}

	params := parseParams(&paramsJSON)
	compiledSQL, args, err := compiler.PreparePowerSQL(sqlText, params)
	if err != nil {
		return failRun(err)
	}
	wrapped := fmt.Sprintf("SELECT * FROM (%s) AS _export_q LIMIT %d", compiledSQL, exportRowLimit)
	headers, rows, err := a.executeReadOnlyQuery(ctx, job.TenantID, wrapped, args)
	if err != nil {
		return failRun(err)
	}

	rendered, ext, contentType, err := a.renderOutput(ctx, job.TenantID, title, format, templateID, headers, rows, paramsJSON)
	if err != nil {
		return failRun(err)
	}

	if a.hostSvc == nil {
		return failRun(fmt.Errorf("host file service unavailable"))
	}

	fileKey := fmt.Sprintf("reporting/exports/%s/%s.%s", job.TenantID, job.RunID, ext)
	bytesWritten, err := sdk.PutFile(ctx, a.hostSvc, job.TenantID, fileKey, contentType, bytes.NewReader(rendered))
	if err != nil {
		return failRun(fmt.Errorf("store export file: %w", err))
	}
	signedURL, err := sdk.GetFileURL(ctx, a.hostSvc, job.TenantID, fileKey, 24*time.Hour)
	if err != nil {
		return failRun(fmt.Errorf("sign export url: %w", err))
	}

	err = sdk.WithTenantTx(ctx, a.pool, job.TenantID, func(tx pgx.Tx) error {
		_, e := tx.Exec(ctx, `
			UPDATE reporting.report_runs
			SET status = 'completed', row_count = $2, file_key = $3, file_size = $4, completed_at = now()
			WHERE id = $1::uuid
		`, job.RunID, len(rows), fileKey, bytesWritten)
		return e
	})
	if err != nil {
		return err
	}

	_, _ = sdk.Notify(ctx, a.hostSvc, sdk.NotificationInput{
		TenantID:  job.TenantID,
		Channel:   "in_app",
		Recipient: job.UserID,
		Title:     fmt.Sprintf("Report ready: %s", title),
		Body:      fmt.Sprintf("%d rows exported as %s.", len(rows), strings.ToUpper(ext)),
		Category:  "workflow",
		Severity:  "success",
		ActionURL: signedURL,
	})
	return nil
}

func (a *Actions) renderOutput(
	ctx context.Context,
	tenantID, title, format string,
	templateID *string,
	headers []string,
	rows [][]string,
	paramsJSON string,
) ([]byte, string, string, error) {
	format = strings.ToLower(strings.TrimSpace(format))
	if format == "" {
		format = "csv"
	}

	buildTemplateData := func() render.TemplateData {
		rowMaps := make([]map[string]string, 0, len(rows))
		for _, r := range rows {
			m := make(map[string]string, len(headers))
			for i, h := range headers {
				if i < len(r) {
					m[h] = r[i]
				}
			}
			rowMaps = append(rowMaps, m)
		}
		meta := make(map[string]string)
		for k, v := range parseParams(&paramsJSON) {
			meta[k] = formatCellValue(v)
		}
		return render.TemplateData{
			Title:       title,
			GeneratedAt: time.Now().UTC().Format(time.RFC3339),
			Headers:     headers,
			RowCount:    len(rows),
			Rows:        rowMaps,
			Metadata:    meta,
		}
	}

	loadTemplate := func() ([]byte, string, string, error) {
		if templateID == nil || *templateID == "" {
			return nil, "", "", fmt.Errorf("a template is required for %s output", format)
		}
		var tmplFmt, typstSrc string
		var tmplBytes []byte
		err := sdk.WithTenantTx(ctx, a.pool, tenantID, func(tx pgx.Tx) error {
			return tx.QueryRow(ctx, `
				SELECT format, template_bytes, typst_source
				FROM reporting.report_templates
				WHERE id = $1::uuid AND deleted_at IS NULL
			`, *templateID).Scan(&tmplFmt, &tmplBytes, &typstSrc)
		})
		return tmplBytes, tmplFmt, typstSrc, err
	}

	switch format {
	case "csv":
		b, err := render.RenderCSV(headers, rows)
		return b, "csv", "text/csv", err
	case "xlsx", "excel":
		b, err := render.RenderExcel(title, headers, rows)
		return b, "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", err
	case "ods":
		b, err := render.RenderODS(title, headers, rows)
		return b, "ods", "application/vnd.oasis.opendocument.spreadsheet", err
	case "docx":
		tmplBytes, _, _, err := loadTemplate()
		if err != nil {
			return nil, "", "", err
		}
		b, err := render.RenderDOCXTemplate(tmplBytes, buildTemplateData())
		return b, "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", err
	case "odt":
		tmplBytes, _, _, err := loadTemplate()
		if err != nil {
			return nil, "", "", err
		}
		b, err := render.RenderODTTemplate(tmplBytes, buildTemplateData())
		return b, "odt", "application/vnd.oasis.opendocument.text", err
	case "pdf", "typst":
		typstSrc := defaultTypstDoc
		if templateID != nil && *templateID != "" {
			_, _, src, err := loadTemplate()
			if err != nil {
				return nil, "", "", err
			}
			if strings.TrimSpace(src) != "" {
				typstSrc = src
			}
		}
		dataJSON, err := render.ToTemplateDataJSON(buildTemplateData())
		if err != nil {
			return nil, "", "", err
		}
		b, err := render.TypstPDF(ctx, typstSrc, dataJSON, "")
		return b, "pdf", "application/pdf", err
	default:
		b, err := render.RenderCSV(headers, rows)
		return b, "csv", "text/csv", err
	}
}

func derefStr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
