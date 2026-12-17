package logging

import "path/filepath"

// Destination defines where a log category is routed.
type Destination string

const (
	DestBoth Destination = "both"
	DestDB   Destination = "db"
	DestFile Destination = "file"
	DestDrop Destination = "drop"
)

// RouteRule controls storage routing and minimum severity for a log category.
type RouteRule struct {
	Destination Destination `json:"destination"`
	MinLevel    string      `json:"minLevel"`
}

// Config holds runtime-editable enterprise logging configuration.
type Config struct {
	// Log Structure & Redaction
	Format             string            `json:"format"`          // "json" | "logfmt"
	TimestampFormat    string            `json:"timestampFormat"` // "rfc3339_nano" | "rfc3339" | "unix_ms"
	IncludeCaller      string            `json:"includeCaller"`   // "off" | "errors_only" | "always"
	IncludeStack       string            `json:"includeStack"`    // "off" | "errors_only" | "fatal_only"
	IncludeHTTPContext bool              `json:"includeHttpContext"`
	StaticTags         map[string]string `json:"staticTags"`
	RedactKeys         []string          `json:"redactKeys"`
	RedactPatterns     []string          `json:"redactPatterns"`

	// Routing (DB vs File)
	Routes             map[string]RouteRule `json:"routes"`
	ConsoleMinLevel    string               `json:"consoleMinLevel"`
	DBBatchSize        int                  `json:"dbBatchSize"`
	DBFlushIntervalMs  int                  `json:"dbFlushIntervalMs"`
	DBPartitionCadence string               `json:"dbPartitionCadence"` // "daily" | "monthly"

	// Division (Rotation) & Compression
	LocalDir           string `json:"localDir"`
	MaxFileSizeMB      int    `json:"maxFileSizeMb"`
	RotationInterval   string `json:"rotationInterval"` // "hourly" | "daily" | "weekly"
	MaxHotFiles        int    `json:"maxHotFiles"`
	Compression        string `json:"compression"` // "gzip" | "none"
	CompressAfterHours int    `json:"compressAfterHours"`

	// Stashing (Cold Archive) & Retention
	StashEnabled          bool   `json:"stashEnabled"`
	StashAfterDays        int    `json:"stashAfterDays"`
	StashDestination      string `json:"stashDestination"` // "local_archive" | "s3" | "gcs" | "azblob"
	StashURI              string `json:"stashUri"`
	DeleteLocalAfterStash bool   `json:"deleteLocalAfterStash"`
	ExportDBBeforeDrop    bool   `json:"exportDbBeforeDrop"`
	DBRetentionDays       int    `json:"dbRetentionDays"`
	ColdRetentionDays     int    `json:"coldRetentionDays"`
}

// DefaultConfig returns sensible enterprise defaults rooted under dataDir (e.g. "./dist").
func DefaultConfig(dataDir string) Config {
	if dataDir == "" {
		dataDir = "./dist"
	}
	logsDir := filepath.ToSlash(filepath.Join(dataDir, "logs"))
	archiveDir := filepath.ToSlash(filepath.Join(dataDir, "logs", "archive"))

	return Config{
		Format:             "json",
		TimestampFormat:    "rfc3339_nano",
		IncludeCaller:      "errors_only",
		IncludeStack:       "errors_only",
		IncludeHTTPContext: true,
		StaticTags:         map[string]string{},
		RedactKeys: []string{
			"password",
			"passwordHash",
			"token",
			"secret",
			"clientSecret",
			"authorization",
			"cookie",
			"masterKey",
			"smtpPass",
		},
		RedactPatterns: []string{
			`(?i)bearer\s+[a-z0-9._\-]+`,
		},
		Routes: map[string]RouteRule{
			"security": {Destination: DestBoth, MinLevel: "INFO"},
			"audit":    {Destination: DestDB, MinLevel: "INFO"},
			"app":      {Destination: DestBoth, MinLevel: "INFO"},
			"http":     {Destination: DestFile, MinLevel: "INFO"},
			"graphql":  {Destination: DestFile, MinLevel: "INFO"},
			"job":      {Destination: DestBoth, MinLevel: "INFO"},
			"module":   {Destination: DestBoth, MinLevel: "INFO"},
		},
		ConsoleMinLevel:       "INFO",
		DBBatchSize:           100,
		DBFlushIntervalMs:     500,
		DBPartitionCadence:    "monthly",
		LocalDir:              logsDir,
		MaxFileSizeMB:         50,
		RotationInterval:      "daily",
		MaxHotFiles:           14,
		Compression:           "gzip",
		CompressAfterHours:    0,
		StashEnabled:          true,
		StashAfterDays:        7,
		StashDestination:      "local_archive",
		StashURI:              archiveDir,
		DeleteLocalAfterStash: true,
		ExportDBBeforeDrop:    true,
		DBRetentionDays:       30,
		ColdRetentionDays:     365,
	}
}

func (c Config) normalized(fallbackDataDir string) Config {
	def := DefaultConfig(fallbackDataDir)
	if c.Format == "" {
		c.Format = def.Format
	}
	if c.TimestampFormat == "" {
		c.TimestampFormat = def.TimestampFormat
	}
	if c.IncludeCaller == "" {
		c.IncludeCaller = def.IncludeCaller
	}
	if c.IncludeStack == "" {
		c.IncludeStack = def.IncludeStack
	}
	if c.ConsoleMinLevel == "" {
		c.ConsoleMinLevel = def.ConsoleMinLevel
	}
	if c.DBBatchSize <= 0 {
		c.DBBatchSize = def.DBBatchSize
	}
	if c.DBFlushIntervalMs <= 0 {
		c.DBFlushIntervalMs = def.DBFlushIntervalMs
	}
	if c.DBPartitionCadence == "" {
		c.DBPartitionCadence = def.DBPartitionCadence
	}
	if c.LocalDir == "" {
		c.LocalDir = def.LocalDir
	}
	if c.MaxFileSizeMB <= 0 {
		c.MaxFileSizeMB = def.MaxFileSizeMB
	}
	if c.RotationInterval == "" {
		c.RotationInterval = def.RotationInterval
	}
	if c.MaxHotFiles <= 0 {
		c.MaxHotFiles = def.MaxHotFiles
	}
	if c.Compression == "" {
		c.Compression = def.Compression
	}
	if c.StashDestination == "" {
		c.StashDestination = def.StashDestination
	}
	if c.StashURI == "" {
		c.StashURI = def.StashURI
	}
	if c.DBRetentionDays <= 0 {
		c.DBRetentionDays = def.DBRetentionDays
	}
	if c.ColdRetentionDays <= 0 {
		c.ColdRetentionDays = def.ColdRetentionDays
	}
	if len(c.Routes) == 0 {
		c.Routes = def.Routes
	}
	if len(c.RedactKeys) == 0 {
		c.RedactKeys = def.RedactKeys
	}
	return c
}
