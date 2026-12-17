package database

import "testing"

func TestValidateModuleID(t *testing.T) {
	valid := []string{"docs", "clinic", "hr_payroll", "m1"}
	for _, id := range valid {
		if err := ValidateModuleID(id); err != nil {
			t.Fatalf("expected valid id %q, got %v", id, err)
		}
	}

	invalid := []string{"", "Docs", "1bad", "bad-name", "bad;drop", "platform", "public"}
	for _, id := range invalid {
		if err := ValidateModuleID(id); err == nil {
			t.Fatalf("expected error for invalid id %q", id)
		}
	}
}

func TestScopedDSN(t *testing.T) {
	got, err := ScopedDSN("postgres://platform:dev@127.0.0.1:5432/platform?sslmode=disable", "mod_docs", "secret123")
	if err != nil {
		t.Fatalf("ScopedDSN: %v", err)
	}
	want := "postgres://mod_docs:secret123@127.0.0.1:5432/platform?sslmode=disable"
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}
