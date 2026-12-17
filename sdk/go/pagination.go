package sdk

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
)

// SortDirection represents SQL sort ordering.
type SortDirection string

const (
	SortAsc  SortDirection = "ASC"
	SortDesc SortDirection = "DESC"
)

// PageInput standardizes cursor/keyset pagination, sorting, and filter AST across modules.
type PageInput struct {
	Cursor     string        `json:"cursor,omitempty"`
	Limit      int           `json:"limit,omitempty"`
	SortBy     string        `json:"sortBy,omitempty"`
	SortDir    SortDirection `json:"sortDir,omitempty"`
	FilterJSON string        `json:"filterJson,omitempty"`
}

// PageInfo returns keyset cursor state and total row counts to EntityPage.
type PageInfo struct {
	NextCursor string `json:"nextCursor"`
	HasMore    bool   `json:"hasMore"`
	TotalCount int    `json:"totalCount"`
}

// FilterOp enumerates supported parameterized filter operators.
type FilterOp string

const (
	FilterEq       FilterOp = "eq"
	FilterNeq      FilterOp = "neq"
	FilterContains FilterOp = "contains"
	FilterGt       FilterOp = "gt"
	FilterGte      FilterOp = "gte"
	FilterLt       FilterOp = "lt"
	FilterLte      FilterOp = "lte"
	FilterIn       FilterOp = "in"
)

// FilterRule defines one allowlisted predicate in a FilterJSON payload.
type FilterRule struct {
	Field string   `json:"field"`
	Op    FilterOp `json:"op"`
	Value any      `json:"value"`
}

// DataScopePredicate returns a parameterized SQL clause enforcing permission scopes
// (e.g. tenant-wide Global vs restricted scope_id / owner_id lists).
func DataScopePredicate(p Principal, perm, scopeCol string, argIdx int) (clause string, args []any, ok bool) {
	global, scopeIDs, allowed := p.AllowedScopes(perm)
	if !allowed {
		return "FALSE", nil, false
	}
	if global {
		return "TRUE", nil, true
	}
	if len(scopeIDs) == 0 {
		return "FALSE", nil, true
	}
	return fmt.Sprintf("%s = ANY($%d)", scopeCol, argIdx), []any{scopeIDs}, true
}

// EncodeCursor encodes a keyset cursor token safely.
func EncodeCursor(lastSortVal, lastID string) string {
	raw, _ := json.Marshal([]string{lastSortVal, lastID})
	return base64.RawURLEncoding.EncodeToString(raw)
}

// DecodeCursor decodes a keyset cursor token into (lastSortVal, lastID).
func DecodeCursor(cursor string) (string, string, error) {
	if strings.TrimSpace(cursor) == "" {
		return "", "", nil
	}
	b, err := base64.RawURLEncoding.DecodeString(cursor)
	if err != nil {
		return "", "", fmt.Errorf("invalid cursor: %w", err)
	}
	var parts []string
	if err := json.Unmarshal(b, &parts); err != nil || len(parts) != 2 {
		return "", "", fmt.Errorf("malformed cursor")
	}
	return parts[0], parts[1], nil
}

// CompileFilterAST translates PageInput.FilterJSON against allowedCols (field -> SQL expr)
// into parameterized SQL predicates starting at startArgIdx.
func CompileFilterAST(filterJSON string, allowedCols map[string]string, startArgIdx int) ([]string, []any, error) {
	if strings.TrimSpace(filterJSON) == "" {
		return nil, nil, nil
	}
	var rules []FilterRule
	if err := json.Unmarshal([]byte(filterJSON), &rules); err != nil {
		return nil, nil, fmt.Errorf("parse filterJson: %w", err)
	}
	var clauses []string
	var args []any
	idx := startArgIdx
	for _, r := range rules {
		colExpr, ok := allowedCols[r.Field]
		if !ok {
			return nil, nil, fmt.Errorf("filter field %q is not allowed", r.Field)
		}
		switch r.Op {
		case FilterEq:
			clauses = append(clauses, fmt.Sprintf("%s = $%d", colExpr, idx))
			args = append(args, r.Value)
			idx++
		case FilterNeq:
			clauses = append(clauses, fmt.Sprintf("%s <> $%d", colExpr, idx))
			args = append(args, r.Value)
			idx++
		case FilterContains:
			clauses = append(clauses, fmt.Sprintf("%s ILIKE $%d", colExpr, idx))
			args = append(args, "%"+fmt.Sprint(r.Value)+"%")
			idx++
		case FilterGt:
			clauses = append(clauses, fmt.Sprintf("%s > $%d", colExpr, idx))
			args = append(args, r.Value)
			idx++
		case FilterGte:
			clauses = append(clauses, fmt.Sprintf("%s >= $%d", colExpr, idx))
			args = append(args, r.Value)
			idx++
		case FilterLt:
			clauses = append(clauses, fmt.Sprintf("%s < $%d", colExpr, idx))
			args = append(args, r.Value)
			idx++
		case FilterLte:
			clauses = append(clauses, fmt.Sprintf("%s <= $%d", colExpr, idx))
			args = append(args, r.Value)
			idx++
		case FilterIn:
			clauses = append(clauses, fmt.Sprintf("%s = ANY($%d)", colExpr, idx))
			args = append(args, r.Value)
			idx++
		default:
			return nil, nil, fmt.Errorf("unsupported filter operator %q", r.Op)
		}
	}
	return clauses, args, nil
}
