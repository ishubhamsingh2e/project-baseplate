package files

import (
	"bytes"
	"context"
	"errors"
	"io"
	"time"
)

// ConnectorRouter resolves tenant-configured storage connectors.
type ConnectorRouter interface {
	ResolveStorage(ctx context.Context, tenantID string) (Storage, error)
}

// RoutedStorage delegates file operations to the tenant's active storage connector
// when configured, falling back to a default local Storage.
type RoutedStorage struct {
	Fallback Storage
	Resolve  func(ctx context.Context, tenantID, key, contentType string, r io.Reader) (int64, bool, error)
	URLFn    func(ctx context.Context, tenantID, key string, ttl time.Duration) (string, bool, error)
	DeleteFn func(ctx context.Context, tenantID, key string) (bool, bool, error)
}

func (rs *RoutedStorage) PutForTenant(ctx context.Context, tenantID, key, contentType string, r io.Reader) (int64, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return 0, err
	}
	if rs.Resolve != nil {
		n, handled, rErr := rs.Resolve(ctx, tenantID, key, contentType, bytes.NewReader(data))
		if handled {
			return n, rErr
		}
	}
	if rs.Fallback != nil {
		if err := rs.Fallback.Put(ctx, key, bytes.NewReader(data), Meta{ContentType: contentType}); err != nil {
			return 0, err
		}
		return int64(len(data)), nil
	}
	return 0, errors.New("no storage backend configured")
}

func (rs *RoutedStorage) SignedURLForTenant(ctx context.Context, tenantID, key string, ttl time.Duration) (string, error) {
	if rs.URLFn != nil {
		u, handled, err := rs.URLFn(ctx, tenantID, key, ttl)
		if handled {
			return u, err
		}
	}
	if rs.Fallback != nil {
		return rs.Fallback.SignedURL(ctx, key, ttl)
	}
	return "", nil
}

func (rs *RoutedStorage) DeleteForTenant(ctx context.Context, tenantID, key string) (bool, error) {
	if rs.DeleteFn != nil {
		deleted, handled, err := rs.DeleteFn(ctx, tenantID, key)
		if handled {
			return deleted, err
		}
	}
	if rs.Fallback != nil {
		if err := rs.Fallback.Delete(ctx, key); err != nil {
			return false, err
		}
		return true, nil
	}
	return false, nil
}
