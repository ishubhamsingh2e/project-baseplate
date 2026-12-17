package sdk

import (
	"context"
	"fmt"
	"io"
	"time"

	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

// PutFile streams a file to the host's routed tenant storage connector.
func PutFile(ctx context.Context, hostSvc platformv1.HostServiceClient, tenantID, key, contentType string, r io.Reader) (int64, error) {
	if hostSvc == nil {
		return 0, fmt.Errorf("host service client is nil")
	}
	stream, err := hostSvc.PutFile(ctx)
	if err != nil {
		return 0, err
	}
	buf := make([]byte, 64*1024)
	first := true
	for {
		n, readErr := r.Read(buf)
		if n > 0 || first {
			req := &platformv1.PutFileRequest{Chunk: buf[:n]}
			if first {
				req.TenantId = tenantID
				req.Key = key
				req.ContentType = contentType
				first = false
			}
			if sendErr := stream.Send(req); sendErr != nil {
				return 0, sendErr
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return 0, readErr
		}
	}
	resp, err := stream.CloseAndRecv()
	if err != nil {
		return 0, err
	}
	return resp.GetBytesWritten(), nil
}

// GetFileURL returns a presigned/HMAC-signed download URL for a tenant file.
func GetFileURL(ctx context.Context, hostSvc platformv1.HostServiceClient, tenantID, key string, ttl time.Duration) (string, error) {
	if hostSvc == nil {
		return "", fmt.Errorf("host service client is nil")
	}
	resp, err := hostSvc.GetFileURL(ctx, &platformv1.GetFileURLRequest{
		TenantId:   tenantID,
		Key:        key,
		TtlSeconds: int64(ttl.Seconds()),
	})
	if err != nil {
		return "", err
	}
	return resp.GetUrl(), nil
}

// DeleteFile deletes a tenant file through the host's routed storage connector.
func DeleteFile(ctx context.Context, hostSvc platformv1.HostServiceClient, tenantID, key string) (bool, error) {
	if hostSvc == nil {
		return false, fmt.Errorf("host service client is nil")
	}
	resp, err := hostSvc.DeleteFile(ctx, &platformv1.DeleteFileRequest{
		TenantId: tenantID,
		Key:      key,
	})
	if err != nil {
		return false, err
	}
	return resp.GetDeleted(), nil
}
