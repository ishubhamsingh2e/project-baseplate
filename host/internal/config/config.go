package config

import (
	"fmt"

	"github.com/caarlos0/env/v11"
	"github.com/go-playground/validator/v10"
)

// AppName is the central application name for Project Baseplate.
const AppName = "Project Baseplate"

// Config holds host boot-time configuration loaded from environment variables.
type Config struct {
	BindAddr      string `env:"BIND_ADDR" envDefault:"0.0.0.0:8080" validate:"required"`
	Environment   string `env:"APP_ENV" envDefault:"development" validate:"oneof=development staging production test"`
	LogLevel      string `env:"LOG_LEVEL" envDefault:"info" validate:"oneof=debug info warn error"`
	DatabaseURL   string `env:"DATABASE_URL"`
	RedisURL      string `env:"REDIS_URL"`
	StorageURL    string `env:"STORAGE_URL"`
	ModulesDir    string `env:"MODULES_DIR" envDefault:"./dist/modules" validate:"required"`
	DataDir       string `env:"DATA_DIR" envDefault:"./dist" validate:"required"`
	MasterKey     string `env:"BASEPLATE_MASTER_KEY"`
	PluginPubKeys string `env:"PLUGIN_TRUSTED_PUBKEYS"`
	DevMode       bool   `env:"DEV_MODE" envDefault:"true"`
}

// Load parses environment variables and validates Config.
func Load() (Config, error) {
	var cfg Config
	if err := env.Parse(&cfg); err != nil {
		return Config{}, fmt.Errorf("parse env config: %w", err)
	}
	v := validator.New()
	if err := v.Struct(cfg); err != nil {
		return Config{}, fmt.Errorf("validate config: %w", err)
	}
	return cfg, nil
}
