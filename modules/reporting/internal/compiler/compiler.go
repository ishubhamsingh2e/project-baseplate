package compiler

import (
	"fmt"
	"regexp"
	"strings"
)

// TableInfo describes an introspected PostgreSQL table and its columns/FKs.
type TableInfo struct {
	Schema      string           `json:"schema"`
	Name        string           `json:"name"`
	Columns     []ColumnInfo     `json:"columns"`
	ForeignKeys []ForeignKeyInfo `json:"foreignKeys"`
}

// ColumnInfo describes a table column.
type ColumnInfo struct {
	Name     string `json:"name"`
	DataType string `json:"dataType"`
	Nullable bool   `json:"nullable"`
}

// ForeignKeyInfo describes an outgoing or incoming foreign key relationship.
type ForeignKeyInfo struct {
	ConstraintName string `json:"constraintName"`
	FromSchema     string `json:"fromSchema"`
	FromTable      string `json:"fromTable"`
	FromColumn     string `json:"fromColumn"`
	ToSchema       string `json:"toSchema"`
	ToTable        string `json:"toTable"`
	ToColumn       string `json:"toColumn"`
}

var forbiddenSQLKeywords = regexp.MustCompile(`(?i)\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|COPY|EXECUTE|CALL|LOCK|VACUUM|REINDEX|CLUSTER|COMMENT)\b`)
var namedParamRe = regexp.MustCompile(`\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}|:([a-zA-Z_][a-zA-Z0-9_]*)`)
var dollarTagRe = regexp.MustCompile(`^\$([a-zA-Z_][a-zA-Z0-9_]*)?\$`)

// PreparePowerSQL validates a read-only SELECT/WITH query and binds {{param}} or :param
// placeholders into PostgreSQL $1, $2 positional parameters while ignoring string
// literals, dollar-quoted strings, SQL comments, and ::type casts.
func PreparePowerSQL(rawSQL string, params map[string]any) (string, []any, error) {
	trimmed := strings.TrimSpace(rawSQL)
	trimmed = strings.TrimRight(trimmed, "; \t\r\n")
	if trimmed == "" {
		return "", nil, fmt.Errorf("SQL query cannot be empty")
	}

	var args []any
	boundIdx := make(map[string]int)

	var out strings.Builder
	var codeOnly strings.Builder
	i := 0
	n := len(trimmed)
	for i < n {
		// Single-line comment: -- ... \n
		if trimmed[i] == '-' && i+1 < n && trimmed[i+1] == '-' {
			j := i + 2
			for j < n && trimmed[j] != '\n' {
				j++
			}
			out.WriteString(trimmed[i:j])
			codeOnly.WriteByte(' ')
			i = j
			continue
		}
		// Block comment: /* ... */
		if trimmed[i] == '/' && i+1 < n && trimmed[i+1] == '*' {
			j := i + 2
			closed := false
			for j+1 < n {
				if trimmed[j] == '*' && trimmed[j+1] == '/' {
					j += 2
					closed = true
					break
				}
				j++
			}
			if !closed {
				return "", nil, fmt.Errorf("unterminated block comment")
			}
			out.WriteString(trimmed[i:j])
			codeOnly.WriteByte(' ')
			i = j
			continue
		}
		// Single-quoted literal: '...'
		if trimmed[i] == '\'' {
			j := i + 1
			for j < n {
				if trimmed[j] == '\'' {
					if j+1 < n && trimmed[j+1] == '\'' {
						j += 2
						continue
					}
					j++
					break
				}
				j++
			}
			out.WriteString(trimmed[i:j])
			codeOnly.WriteString("''")
			i = j
			continue
		}
		// Dollar-quoted literal: $$...$$ or $tag$...$tag$
		if trimmed[i] == '$' {
			if tagMatch := dollarTagRe.FindString(trimmed[i:]); tagMatch != "" {
				endIdx := strings.Index(trimmed[i+len(tagMatch):], tagMatch)
				if endIdx < 0 {
					return "", nil, fmt.Errorf("unterminated dollar-quoted string")
				}
				j := i + len(tagMatch) + endIdx + len(tagMatch)
				out.WriteString(trimmed[i:j])
				codeOnly.WriteString("''")
				i = j
				continue
			}
		}
		// Multiple statements check outside comments and string literals
		if trimmed[i] == ';' {
			return "", nil, fmt.Errorf("multiple SQL statements are not allowed")
		}
		// Skip PostgreSQL ::type casts
		if trimmed[i] == ':' && i+1 < n && trimmed[i+1] == ':' {
			out.WriteString("::")
			codeOnly.WriteString("::")
			i += 2
			continue
		}
		loc := namedParamRe.FindStringSubmatchIndex(trimmed[i:])
		if loc != nil && loc[0] == 0 {
			var name string
			if loc[2] >= 0 {
				name = trimmed[i+loc[2] : i+loc[3]]
			} else if loc[4] >= 0 {
				name = trimmed[i+loc[4] : i+loc[5]]
			}
			idx, ok := boundIdx[name]
			if !ok {
				val := params[name]
				args = append(args, val)
				idx = len(args)
				boundIdx[name] = idx
			}
			placeholder := fmt.Sprintf("$%d", idx)
			out.WriteString(placeholder)
			codeOnly.WriteString(placeholder)
			i += loc[1]
			continue
		}
		out.WriteByte(trimmed[i])
		codeOnly.WriteByte(trimmed[i])
		i++
	}

	cleanedCode := strings.TrimSpace(codeOnly.String())
	upper := strings.ToUpper(cleanedCode)
	if !strings.HasPrefix(upper, "SELECT") && !strings.HasPrefix(upper, "WITH") {
		return "", nil, fmt.Errorf("only SELECT or WITH read-only queries are permitted")
	}
	if forbiddenSQLKeywords.MatchString(cleanedCode) {
		return "", nil, fmt.Errorf("query contains disallowed write or DDL keywords")
	}

	return out.String(), args, nil
}
