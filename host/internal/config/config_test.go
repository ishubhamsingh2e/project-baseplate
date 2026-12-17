package config

import "testing"

func TestLoadDefaultsAndValidation(t *testing.T) {
	t.Setenv("BIND_ADDR", "")
	t.Setenv("APP_ENV", "development")
	t.Setenv("LOG_LEVEL", "info")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load defaults: %v", err)
	}
	if cfg.BindAddr != "0.0.0.0:8080" {
		t.Fatalf("BindAddr = %q, want 0.0.0.0:8080", cfg.BindAddr)
	}
	if cfg.ModulesDir != "./dist/modules" {
		t.Fatalf("ModulesDir = %q, want ./dist/modules", cfg.ModulesDir)
	}

	t.Setenv("APP_ENV", "invalid-env")
	if _, err := Load(); err == nil {
		t.Fatal("expected validation error for invalid APP_ENV")
	}
}

func TestSecretEncryptDecryptRoundtrip(t *testing.T) {
	enc, err := EncryptSecret("oidc-client-secret-xyz", "master-key-123")
	if err != nil {
		t.Fatalf("EncryptSecret: %v", err)
	}
	dec, err := DecryptSecret(enc, "master-key-123")
	if err != nil {
		t.Fatalf("DecryptSecret: %v", err)
	}
	if dec != "oidc-client-secret-xyz" {
		t.Fatalf("got %q, want oidc-client-secret-xyz", dec)
	}
}
