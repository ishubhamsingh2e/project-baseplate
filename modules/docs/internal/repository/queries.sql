-- name: ListDocNodesGlobal :many
SELECT id, tenant_id, scope_id, name, cluster, status, cpu_pct, ram_pct, verified, locked
FROM doc_nodes
WHERE tenant_id = $1
ORDER BY created_at DESC
LIMIT $2;

-- name: ListDocNodesScoped :many
SELECT id, tenant_id, scope_id, name, cluster, status, cpu_pct, ram_pct, verified, locked
FROM doc_nodes
WHERE tenant_id = $1
  AND (scope_id IS NULL OR scope_id = ANY($2::uuid[]))
ORDER BY created_at DESC
LIMIT $3;

-- name: GetDocNode :one
SELECT id, tenant_id, scope_id, name, cluster, status, cpu_pct, ram_pct, verified, locked
FROM doc_nodes
WHERE id = $1 AND tenant_id = $2;

-- name: InsertDocNode :one
INSERT INTO doc_nodes (tenant_id, scope_id, name, cluster, status, cpu_pct, ram_pct, verified, locked)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING id, tenant_id, scope_id, name, cluster, status, cpu_pct, ram_pct, verified, locked;

-- name: UpdateDocNodeStatus :one
UPDATE doc_nodes
SET status = $3, updated_at = now()
WHERE id = $1 AND tenant_id = $2
RETURNING id, tenant_id, scope_id, name, cluster, status, cpu_pct, ram_pct, verified, locked;
