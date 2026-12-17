package sdk

import (
	"fmt"
	"io/fs"

	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"gopkg.in/yaml.v3"
)

// ModuleYAML represents a module's declarative module.yaml contract.
type ModuleYAML struct {
	ID          string   `yaml:"id"`
	Name        string   `yaml:"name"`
	Version     string   `yaml:"version"`
	SDK         int32    `yaml:"sdk"`
	Subscribes  []string `yaml:"subscribes"`
	Requires    []string `yaml:"requires"`
	Permissions []struct {
		Key         string `yaml:"key"`
		Description string `yaml:"description"`
	} `yaml:"permissions"`
	Schedules []struct {
		Key  string `yaml:"key"`
		Cron string `yaml:"cron"`
		Kind string `yaml:"kind"`
	} `yaml:"schedules"`
	Templates []struct {
		Key    string `yaml:"key"`
		Name   string `yaml:"name"`
		Kind   string `yaml:"kind"`
		Body   string `yaml:"body"`
		Schema string `yaml:"schema"`
		Sample string `yaml:"sample"`
	} `yaml:"templates"`
	Datasets []struct {
		Key        string `yaml:"key"`
		Permission string `yaml:"permission"`
		Columns    []struct {
			Key    string `yaml:"key"`
			Type   string `yaml:"type"`
			Filter bool   `yaml:"filter"`
			Group  bool   `yaml:"group"`
			Sum    bool   `yaml:"sum"`
		} `yaml:"columns"`
	} `yaml:"datasets"`
}

// BuildManifest parses module.yaml from fsys and combines it with sdl into a ManifestResponse.
func BuildManifest(fsys fs.FS, manifestPath string, sdl string) (*platformv1.ManifestResponse, error) {
	raw, err := fs.ReadFile(fsys, manifestPath)
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", manifestPath, err)
	}
	var m ModuleYAML
	if err := yaml.Unmarshal(raw, &m); err != nil {
		return nil, fmt.Errorf("parse %s: %w", manifestPath, err)
	}
	if m.ID == "" {
		return nil, fmt.Errorf("%s: id is required", manifestPath)
	}
	if m.SDK <= 0 {
		m.SDK = 1
	}

	resp := &platformv1.ManifestResponse{
		Id:         m.ID,
		Name:       m.Name,
		Version:    m.Version,
		SdkVersion: m.SDK,
		Sdl:        sdl,
		Subscribes: m.Subscribes,
		Requires:   m.Requires,
	}
	for _, p := range m.Permissions {
		resp.Permissions = append(resp.Permissions, &platformv1.PermissionDef{
			Key:         p.Key,
			Description: p.Description,
		})
	}
	for _, s := range m.Schedules {
		resp.Schedules = append(resp.Schedules, &platformv1.ScheduleDef{
			Key:  s.Key,
			Cron: s.Cron,
			Kind: s.Kind,
		})
	}
	for _, t := range m.Templates {
		td := &platformv1.TemplateDef{
			Key:  t.Key,
			Name: t.Name,
			Kind: t.Kind,
		}
		if t.Body != "" {
			if b, err := fs.ReadFile(fsys, t.Body); err == nil {
				td.Body = b
			}
		}
		if t.Schema != "" {
			if b, err := fs.ReadFile(fsys, t.Schema); err == nil {
				td.SchemaJson = b
			}
		}
		if t.Sample != "" {
			if b, err := fs.ReadFile(fsys, t.Sample); err == nil {
				td.SampleJson = b
			}
		}
		resp.Templates = append(resp.Templates, td)
	}
	for _, d := range m.Datasets {
		dd := &platformv1.DatasetDef{
			Key:        d.Key,
			Permission: d.Permission,
		}
		for _, c := range d.Columns {
			dd.Columns = append(dd.Columns, &platformv1.DatasetColumnDef{
				Key:    c.Key,
				Type:   c.Type,
				Filter: c.Filter,
				Group:  c.Group,
				Sum:    c.Sum,
			})
		}
		resp.Datasets = append(resp.Datasets, dd)
	}
	return resp, nil
}
