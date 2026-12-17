package reporting

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"sync"

	"github.com/project-baseplate/baseplate/host/internal/render"
	"github.com/project-baseplate/baseplate/host/internal/supervisor"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

type registeredDataset struct {
	moduleID string
	def      *platformv1.DatasetDef
}

// Service manages registered module datasets and executes CSV/Excel exports.
type Service struct {
	sup      *supervisor.Supervisor
	mu       sync.RWMutex
	datasets map[string]registeredDataset
}

func NewService(sup *supervisor.Supervisor) *Service {
	return &Service{
		sup:      sup,
		datasets: make(map[string]registeredDataset),
	}
}

func (s *Service) RegisterModuleDatasets(moduleID string, defs []*platformv1.DatasetDef) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, d := range defs {
		s.datasets[d.Key] = registeredDataset{moduleID: moduleID, def: d}
	}
}

// ExportDataset streams rows from the owning module via RunDataset and formats as csv or excel.
func (s *Service) ExportDataset(ctx context.Context, p sdk.Principal, datasetKey, format string, columns []string, filtersJSON []byte) (string, []byte, error) {
	s.mu.RLock()
	ds, ok := s.datasets[datasetKey]
	s.mu.RUnlock()
	if !ok {
		return "", nil, fmt.Errorf("unknown dataset %q", datasetKey)
	}
	if ds.def.Permission != "" && !p.HasPermission(ds.def.Permission) {
		return "", nil, fmt.Errorf("forbidden: missing permission %s", ds.def.Permission)
	}

	client, ok := s.sup.Client(ds.moduleID)
	if !ok {
		return "", nil, fmt.Errorf("module %s unavailable", ds.moduleID)
	}

	stream, err := client.RunDataset(ctx, &platformv1.RunDatasetRequest{
		TenantId:    p.TenantID,
		DatasetKey:  datasetKey,
		Columns:     columns,
		FiltersJson: filtersJSON,
		Principal:   p.ToProto(),
	})
	if err != nil {
		return "", nil, err
	}

	var rows [][]string
	for {
		resp, err := stream.Recv()
		if err == io.EOF {
			break
		}
		if err != nil {
			return "", nil, err
		}
		var chunk [][]string
		if err := json.Unmarshal(resp.RowsJson, &chunk); err == nil {
			rows = append(rows, chunk...)
		}
	}

	switch format {
	case "excel", "xlsx":
		b, err := render.RenderExcel(datasetKey, columns, rows)
		return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", b, err
	default:
		b, err := render.RenderCSV(columns, rows)
		return "text/csv", b, err
	}
}
