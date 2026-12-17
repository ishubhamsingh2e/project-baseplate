package gateway

import (
	"sort"
	"strings"

	"github.com/vektah/gqlparser/v2"
	"github.com/vektah/gqlparser/v2/ast"
)

// ArgDoc describes an input argument on a GraphQL field.
type ArgDoc struct {
	Name         string `json:"name"`
	Type         string `json:"type"`
	Description  string `json:"description,omitempty"`
	DefaultValue string `json:"defaultValue,omitempty"`
}

// FieldDoc describes a field on a root operation or GraphQL object/input type.
type FieldDoc struct {
	Name        string   `json:"name"`
	Type        string   `json:"type"`
	Description string   `json:"description,omitempty"`
	Permission  string   `json:"permission,omitempty"`
	Args        []ArgDoc `json:"args,omitempty"`
}

// TypeDoc describes a GraphQL object, input, enum, interface, union, or scalar type.
type TypeDoc struct {
	Name        string     `json:"name"`
	Kind        string     `json:"kind"`
	Description string     `json:"description,omitempty"`
	Fields      []FieldDoc `json:"fields,omitempty"`
	EnumValues  []string   `json:"enumValues,omitempty"`
}

// ModuleSchemaDoc describes all GraphQL operations, types, and raw SDL for a module.
type ModuleSchemaDoc struct {
	ModuleID      string     `json:"moduleId"`
	Endpoint      string     `json:"endpoint"`
	Queries       []FieldDoc `json:"queries"`
	Mutations     []FieldDoc `json:"mutations"`
	Subscriptions []FieldDoc `json:"subscriptions"`
	Types         []TypeDoc  `json:"types"`
	SDL           string     `json:"sdl"`
}

// DescribeModules returns sorted documentation for every registered module's GraphQL schema.
func (g *Gateway) DescribeModules() []ModuleSchemaDoc {
	g.mu.RLock()
	moduleIDs := make([]string, 0, len(g.schemas))
	for id := range g.schemas {
		moduleIDs = append(moduleIDs, id)
	}
	sort.Strings(moduleIDs)

	docs := make([]ModuleSchemaDoc, 0, len(moduleIDs))
	for _, id := range moduleIDs {
		schema := g.schemas[id]
		sdl := g.sdls[id]
		docs = append(docs, buildModuleDoc(id, schema, sdl))
	}
	g.mu.RUnlock()
	return docs
}

// BuildSchemaDoc parses an arbitrary GraphQL SDL string and returns its documentation model.
func BuildSchemaDoc(moduleID, sdl string) (ModuleSchemaDoc, error) {
	schema, gqlErr := gqlparser.LoadSchema(&ast.Source{
		Name:  moduleID + ".graphqls",
		Input: sdl,
	})
	if gqlErr != nil {
		return ModuleSchemaDoc{}, gqlErr
	}
	return buildModuleDoc(moduleID, schema, sdl), nil
}

func buildModuleDoc(moduleID string, schema *ast.Schema, sdl string) ModuleSchemaDoc {
	doc := ModuleSchemaDoc{
		ModuleID:      moduleID,
		Endpoint:      "/graphql/" + moduleID,
		Queries:       extractRootFields(schema.Query),
		Mutations:     extractRootFields(schema.Mutation),
		Subscriptions: extractRootFields(schema.Subscription),
		Types:         extractTypes(schema),
		SDL:           sdl,
	}
	return doc
}

func extractRootFields(def *ast.Definition) []FieldDoc {
	if def == nil {
		return []FieldDoc{}
	}
	out := make([]FieldDoc, 0, len(def.Fields))
	for _, f := range def.Fields {
		if strings.HasPrefix(f.Name, "__") {
			continue
		}
		out = append(out, toFieldDoc(f))
	}
	return out
}

func extractTypes(schema *ast.Schema) []TypeDoc {
	names := make([]string, 0, len(schema.Types))
	for name, def := range schema.Types {
		if def.BuiltIn || def == schema.Query || def == schema.Mutation || def == schema.Subscription {
			continue
		}
		names = append(names, name)
	}
	sort.Strings(names)

	out := make([]TypeDoc, 0, len(names))
	for _, name := range names {
		def := schema.Types[name]
		td := TypeDoc{
			Name:        def.Name,
			Kind:        string(def.Kind),
			Description: strings.TrimSpace(def.Description),
		}
		if len(def.Fields) > 0 {
			td.Fields = make([]FieldDoc, 0, len(def.Fields))
			for _, f := range def.Fields {
				td.Fields = append(td.Fields, toFieldDoc(f))
			}
		}
		if len(def.EnumValues) > 0 {
			td.EnumValues = make([]string, 0, len(def.EnumValues))
			for _, ev := range def.EnumValues {
				td.EnumValues = append(td.EnumValues, ev.Name)
			}
		}
		out = append(out, td)
	}
	return out
}

func toFieldDoc(f *ast.FieldDefinition) FieldDoc {
	fd := FieldDoc{
		Name:        f.Name,
		Type:        f.Type.String(),
		Description: strings.TrimSpace(f.Description),
		Permission:  requiresPerm(f.Directives),
	}
	if len(f.Arguments) > 0 {
		fd.Args = make([]ArgDoc, 0, len(f.Arguments))
		for _, a := range f.Arguments {
			ad := ArgDoc{
				Name:        a.Name,
				Type:        a.Type.String(),
				Description: strings.TrimSpace(a.Description),
			}
			if a.DefaultValue != nil {
				ad.DefaultValue = a.DefaultValue.String()
			}
			fd.Args = append(fd.Args, ad)
		}
	}
	return fd
}
