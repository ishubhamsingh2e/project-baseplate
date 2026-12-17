package reporting

import "embed"

//go:embed module.yaml graph/schema.graphqls policies/*.cedar
var ModuleFS embed.FS
