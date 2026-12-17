package sdk

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"

	"github.com/99designs/gqlgen/graphql"
	"github.com/99designs/gqlgen/graphql/executor"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

// RunGraphQL executes a GraphQL request against a gqlgen Executor with the caller's Principal in context.
func RunGraphQL(ctx context.Context, exec *executor.Executor, req *platformv1.ExecuteRequest) (*platformv1.ExecuteResponse, error) {
	if exec == nil {
		return nil, fmt.Errorf("graphql executor is nil")
	}
	var vars map[string]any
	if len(req.VariablesJson) > 0 {
		dec := json.NewDecoder(bytes.NewReader(req.VariablesJson))
		dec.UseNumber()
		if err := dec.Decode(&vars); err != nil {
			return nil, fmt.Errorf("unmarshal graphql variables: %w", err)
		}
	}

	ctx = WithPrincipal(ctx, PrincipalFromProto(req.Principal))
	ctx = graphql.StartOperationTrace(ctx)

	params := &graphql.RawParams{
		Query:         req.Query,
		OperationName: req.OperationName,
		Variables:     vars,
	}

	op, errs := exec.CreateOperationContext(ctx, params)
	var resp *graphql.Response
	if errs != nil {
		resp = exec.DispatchError(graphql.WithOperationContext(ctx, op), errs)
	} else {
		handler, opCtx := exec.DispatchOperation(ctx, op)
		resp = handler(opCtx)
	}

	raw, err := json.Marshal(resp)
	if err != nil {
		return nil, fmt.Errorf("marshal graphql response: %w", err)
	}
	return &platformv1.ExecuteResponse{ResponseJson: raw}, nil
}
