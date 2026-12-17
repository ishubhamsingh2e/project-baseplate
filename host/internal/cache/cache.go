package cache

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

// Client wraps Redis/Valkey with an automatic in-memory fallback for tests or offline mode.
type Client struct {
	rdb *redis.Client
	mu  sync.RWMutex
	mem map[string]memEntry
}

type memEntry struct {
	val       []byte
	expiresAt time.Time
}

// Connect creates a cache Client. If redisURL is empty, an in-memory store is used.
func Connect(ctx context.Context, redisURL string) (*Client, error) {
	if redisURL == "" {
		return &Client{mem: make(map[string]memEntry)}, nil
	}
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, fmt.Errorf("parse redis url: %w", err)
	}
	rdb := redis.NewClient(opts)
	if err := rdb.Ping(ctx).Err(); err != nil {
		_ = rdb.Close()
		return nil, fmt.Errorf("ping redis/valkey: %w", err)
	}
	return &Client{rdb: rdb}, nil
}

// Redis returns the underlying *redis.Client (nil if running in-memory).
func (c *Client) Redis() *redis.Client {
	if c == nil {
		return nil
	}
	return c.rdb
}

// Close closes the underlying Redis connection if open.
func (c *Client) Close() error {
	if c != nil && c.rdb != nil {
		return c.rdb.Close()
	}
	return nil
}

// SetJSON serializes v into key with ttl.
func (c *Client) SetJSON(ctx context.Context, key string, v any, ttl time.Duration) error {
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	if c.rdb != nil {
		return c.rdb.Set(ctx, key, raw, ttl).Err()
	}
	c.mu.Lock()
	var exp time.Time
	if ttl > 0 {
		exp = time.Now().Add(ttl)
	}
	c.mem[key] = memEntry{val: raw, expiresAt: exp}
	c.mu.Unlock()
	return nil
}

// GetJSON reads key and unmarshals into dst. Returns (false, nil) on miss.
func (c *Client) GetJSON(ctx context.Context, key string, dst any) (bool, error) {
	if c.rdb != nil {
		raw, err := c.rdb.Get(ctx, key).Bytes()
		if err == redis.Nil {
			return false, nil
		}
		if err != nil {
			return false, err
		}
		return true, json.Unmarshal(raw, dst)
	}
	c.mu.RLock()
	e, ok := c.mem[key]
	c.mu.RUnlock()
	if !ok || (!e.expiresAt.IsZero() && time.Now().After(e.expiresAt)) {
		return false, nil
	}
	return true, json.Unmarshal(e.val, dst)
}

// Delete removes keys from cache.
func (c *Client) Delete(ctx context.Context, keys ...string) error {
	if len(keys) == 0 {
		return nil
	}
	if c.rdb != nil {
		return c.rdb.Del(ctx, keys...).Err()
	}
	c.mu.Lock()
	for _, k := range keys {
		delete(c.mem, k)
	}
	c.mu.Unlock()
	return nil
}
