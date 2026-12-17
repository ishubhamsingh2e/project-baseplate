package cache

import (
	"context"
	"time"

	"github.com/redis/go-redis/v9"
)

// SCSStore implements alexedwards/scs/v2's Store interface backed by go-redis/v9.
type SCSStore struct {
	rdb    *redis.Client
	prefix string
}

// NewSCSStore creates an scs.Store backed by rdb.
func NewSCSStore(rdb *redis.Client) *SCSStore {
	return &SCSStore{rdb: rdb, prefix: "scs:session:"}
}

func (s *SCSStore) Find(token string) ([]byte, bool, error) {
	b, err := s.rdb.Get(context.Background(), s.prefix+token).Bytes()
	if err == redis.Nil {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return b, true, nil
}

func (s *SCSStore) Commit(token string, b []byte, expiry time.Time) error {
	ttl := time.Until(expiry)
	if ttl <= 0 {
		return s.Delete(token)
	}
	return s.rdb.Set(context.Background(), s.prefix+token, b, ttl).Err()
}

func (s *SCSStore) Delete(token string) error {
	return s.rdb.Del(context.Background(), s.prefix+token).Err()
}
