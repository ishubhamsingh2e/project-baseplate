package action

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"sync"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/modules/docs/graph/model"
	"github.com/project-baseplate/baseplate/modules/docs/internal/repository"
	"github.com/project-baseplate/baseplate/modules/docs/internal/service"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

// Action orchestrates transactions, SQL repositories, Cedar record checks, outbox, and audit.
type Action struct {
	pool    *pgxpool.Pool
	svc     *service.Service
	hostSvc platformv1.HostServiceClient

	mu       sync.RWMutex
	memNodes []service.DocNodeEntity
}

func New(pool *pgxpool.Pool, svc *service.Service, hostSvc platformv1.HostServiceClient) *Action {
	return &Action{pool: pool, svc: svc, hostSvc: hostSvc}
}

func (a *Action) ListNodes(ctx context.Context, limit int) ([]*model.DocNode, error) {
	p, ok := sdk.PrincipalFromContext(ctx)
	if !ok {
		return nil, fmt.Errorf("missing principal in context")
	}
	global, allowedScopes, permOK := p.AllowedScopes("docs.showcase.view")
	if !permOK {
		return nil, service.ErrForbidden
	}

	if a.pool == nil {
		a.mu.RLock()
		defer a.mu.RUnlock()
		var out []*model.DocNode
		for _, n := range a.memNodes {
			if n.TenantID != p.TenantID {
				continue
			}
			if !global && n.ScopeID != "" && !slices.Contains(allowedScopes, n.ScopeID) {
				continue
			}
			out = append(out, entityToModel(n))
			if len(out) >= limit {
				break
			}
		}
		return out, nil
	}

	tid, err := parsePGUUID(p.TenantID)
	if err != nil {
		return nil, err
	}

	var out []*model.DocNode
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		q := repository.New(tx)
		if global {
			rows, err := q.ListDocNodesGlobal(ctx, repository.ListDocNodesGlobalParams{
				TenantID: tid,
				Limit:    int32(limit),
			})
			if err != nil {
				return err
			}
			for _, r := range rows {
				out = append(out, rowToModel(r.ID, r.ScopeID, r.Name, r.Cluster, r.Status, r.CpuPct, r.RamPct, r.Verified, r.Locked))
			}
			return nil
		}

		scopeUUIDs := make([]pgtype.UUID, 0, len(allowedScopes))
		for _, s := range allowedScopes {
			if u, err := parsePGUUID(s); err == nil {
				scopeUUIDs = append(scopeUUIDs, u)
			}
		}
		rows, err := q.ListDocNodesScoped(ctx, repository.ListDocNodesScopedParams{
			TenantID: tid,
			Column2:  scopeUUIDs,
			Limit:    int32(limit),
		})
		if err != nil {
			return err
		}
		for _, r := range rows {
			out = append(out, rowToModel(r.ID, r.ScopeID, r.Name, r.Cluster, r.Status, r.CpuPct, r.RamPct, r.Verified, r.Locked))
		}
		return nil
	})
	return out, err
}

func (a *Action) CreateNode(ctx context.Context, input model.CreateDocNodeInput) (*model.DocNode, error) {
	p, ok := sdk.PrincipalFromContext(ctx)
	if !ok {
		return nil, fmt.Errorf("missing principal in context")
	}

	scopeStr := ""
	if input.ScopeID != nil {
		scopeStr = *input.ScopeID
	}

	if a.pool == nil {
		id := uuid.NewString()
		ent := service.DocNodeEntity{
			ID:       id,
			TenantID: p.TenantID,
			ScopeID:  scopeStr,
			Name:     input.Name,
			Cluster:  input.Cluster,
			Status:   input.Status,
			CPUPct:   int32(input.CPUPct),
			RAMPct:   int32(input.RAMPct),
			Verified: input.Verified,
			Locked:   input.Locked,
		}
		if err := a.svc.CanWriteNode(ctx, p, ent); err != nil {
			return nil, err
		}
		a.mu.Lock()
		a.memNodes = append(a.memNodes, ent)
		a.mu.Unlock()
		a.emitAudit(ctx, p, "doc_nodes", "CREATE", id, ent)
		return entityToModel(ent), nil
	}

	tid, err := parsePGUUID(p.TenantID)
	if err != nil {
		return nil, err
	}
	var sid pgtype.UUID
	if scopeStr != "" {
		sid, err = parsePGUUID(scopeStr)
		if err != nil {
			return nil, err
		}
	}

	var created *model.DocNode
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		q := repository.New(tx)
		row, err := q.InsertDocNode(ctx, repository.InsertDocNodeParams{
			TenantID: tid,
			ScopeID:  sid,
			Name:     input.Name,
			Cluster:  input.Cluster,
			Status:   input.Status,
			CpuPct:   int32(input.CPUPct),
			RamPct:   int32(input.RAMPct),
			Verified: input.Verified,
			Locked:   input.Locked,
		})
		if err != nil {
			return err
		}
		created = rowToModel(row.ID, row.ScopeID, row.Name, row.Cluster, row.Status, row.CpuPct, row.RamPct, row.Verified, row.Locked)
		payload, _ := json.Marshal(created)
		return sdk.InsertOutbox(ctx, tx, p.TenantID, "event", "docs.node.created", payload)
	})
	if err != nil {
		return nil, err
	}
	a.emitAudit(ctx, p, "doc_nodes", "CREATE", created.ID, created)
	return created, nil
}

func (a *Action) UpdateNodeStatus(ctx context.Context, id string, status string) (*model.DocNode, error) {
	p, ok := sdk.PrincipalFromContext(ctx)
	if !ok {
		return nil, fmt.Errorf("missing principal in context")
	}

	if a.pool == nil {
		a.mu.Lock()
		defer a.mu.Unlock()
		for i, n := range a.memNodes {
			if n.ID == id && n.TenantID == p.TenantID {
				if err := a.svc.CanWriteNode(ctx, p, n); err != nil {
					return nil, err
				}
				a.memNodes[i].Status = status
				a.emitAudit(ctx, p, "doc_nodes", "UPDATE", id, map[string]string{"status": status})
				return entityToModel(a.memNodes[i]), nil
			}
		}
		return nil, fmt.Errorf("doc node %s not found", id)
	}

	nid, err := parsePGUUID(id)
	if err != nil {
		return nil, err
	}
	tid, err := parsePGUUID(p.TenantID)
	if err != nil {
		return nil, err
	}

	var updated *model.DocNode
	err = sdk.WithTenantTx(ctx, a.pool, p.TenantID, func(tx pgx.Tx) error {
		q := repository.New(tx)
		existing, err := q.GetDocNode(ctx, repository.GetDocNodeParams{ID: nid, TenantID: tid})
		if err != nil {
			return err
		}
		ent := service.DocNodeEntity{
			ID:       uuidString(existing.ID),
			TenantID: uuidString(existing.TenantID),
			ScopeID:  uuidString(existing.ScopeID),
			Name:     existing.Name,
			Cluster:  existing.Cluster,
			Status:   existing.Status,
			CPUPct:   existing.CpuPct,
			RAMPct:   existing.RamPct,
			Verified: existing.Verified,
			Locked:   existing.Locked,
		}
		if err := a.svc.CanWriteNode(ctx, p, ent); err != nil {
			return err
		}
		row, err := q.UpdateDocNodeStatus(ctx, repository.UpdateDocNodeStatusParams{
			ID:       nid,
			TenantID: tid,
			Status:   status,
		})
		if err != nil {
			return err
		}
		updated = rowToModel(row.ID, row.ScopeID, row.Name, row.Cluster, row.Status, row.CpuPct, row.RamPct, row.Verified, row.Locked)
		return nil
	})
	if err != nil {
		return nil, err
	}
	a.emitAudit(ctx, p, "doc_nodes", "UPDATE", id, map[string]string{"status": status})
	return updated, nil
}

func (a *Action) SeedNodes(ctx context.Context) (int, error) {
	samples := []model.CreateDocNodeInput{
		{Name: "api-gateway-01", Cluster: "us-east", Status: "healthy", CPUPct: 22, RAMPct: 45, Verified: true, Locked: false},
		{Name: "ledger-worker-02", Cluster: "eu-west", Status: "degraded", CPUPct: 78, RAMPct: 81, Verified: true, Locked: true},
	}
	count := 0
	for _, s := range samples {
		if _, err := a.CreateNode(ctx, s); err == nil {
			count++
		}
	}
	return count, nil
}

func (a *Action) emitAudit(ctx context.Context, p sdk.Principal, table, op, recordID string, data any) {
	if a.hostSvc == nil {
		return
	}
	raw, _ := json.Marshal(data)
	_, _ = a.hostSvc.Audit(ctx, &platformv1.AuditRequest{
		TenantId:        p.TenantID,
		ActorId:         p.UserID,
		TableName:       table,
		Operation:       op,
		RecordId:        recordID,
		ChangedDataJson: raw,
	})
}

func parsePGUUID(s string) (pgtype.UUID, error) {
	u, err := uuid.Parse(s)
	if err != nil {
		return pgtype.UUID{}, err
	}
	return pgtype.UUID{Bytes: u, Valid: true}, nil
}

func uuidString(u pgtype.UUID) string {
	if !u.Valid {
		return ""
	}
	return uuid.UUID(u.Bytes).String()
}

func entityToModel(e service.DocNodeEntity) *model.DocNode {
	var scope *string
	if e.ScopeID != "" {
		s := e.ScopeID
		scope = &s
	}
	return &model.DocNode{
		ID:       e.ID,
		ScopeID:  scope,
		Name:     e.Name,
		Cluster:  e.Cluster,
		Status:   e.Status,
		CPUPct:   int(e.CPUPct),
		RAMPct:   int(e.RAMPct),
		Verified: e.Verified,
		Locked:   e.Locked,
	}
}

func rowToModel(id, scopeID pgtype.UUID, name, cluster, status string, cpu, ram int32, verified, locked bool) *model.DocNode {
	var scope *string
	if s := uuidString(scopeID); s != "" {
		scope = &s
	}
	return &model.DocNode{
		ID:       uuidString(id),
		ScopeID:  scope,
		Name:     name,
		Cluster:  cluster,
		Status:   status,
		CPUPct:   int(cpu),
		RAMPct:   int(ram),
		Verified: verified,
		Locked:   locked,
	}
}
