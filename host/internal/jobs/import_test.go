package jobs

import (
	"strings"
	"testing"
)

func TestParseAndValidateCSV(t *testing.T) {
	csvInput := "Email Address,Full Name,Role\nalice@example.com,Alice,admin\n,Bob,user\n"
	res, err := ParseAndValidateCSV(
		strings.NewReader(csvInput),
		map[string]string{"email": "Email Address", "name": "Full Name"},
		[]string{"email", "name"},
	)
	if err != nil {
		t.Fatalf("ParseAndValidateCSV: %v", err)
	}
	if res.TotalRows != 2 || len(res.ValidRows) != 1 || len(res.Errors) != 1 {
		t.Fatalf("unexpected result: %+v", res)
	}
	if res.ValidRows[0]["email"] != "alice@example.com" {
		t.Fatalf("unexpected valid row: %+v", res.ValidRows[0])
	}
	errCSV := string(BuildErrorCSV(res.Errors))
	if !strings.Contains(errCSV, "missing required fields: email") {
		t.Fatalf("unexpected error CSV:\n%s", errCSV)
	}
}
