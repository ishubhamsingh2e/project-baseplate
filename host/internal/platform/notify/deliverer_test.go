package notify

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/project-baseplate/baseplate/host/internal/platform/templates"
)

type mockTransport struct {
	channel   string
	failUntil int32
	attempts  atomic.Int32
	mu        sync.Mutex
	received  []RenderedMessage
}

func (m *mockTransport) Channel() string { return m.channel }

func (m *mockTransport) Send(_ context.Context, msg RenderedMessage) error {
	n := m.attempts.Add(1)
	if n <= m.failUntil {
		return errors.New("transient error")
	}
	m.mu.Lock()
	m.received = append(m.received, msg)
	m.mu.Unlock()
	return nil
}

func TestAsyncBatchDelivererHighVolumeAndRetries(t *testing.T) {
	tmpl := templates.NewService(nil, "")
	var hookCount atomic.Int32
	d := NewAsyncBatchDeliverer(DispatcherConfig{
		Workers:     16,
		QueueSize:   2048,
		MaxRetries:  2,
		BaseBackoff: 5 * time.Millisecond,
	}, tmpl, func(_ context.Context, _ RenderedMessage, status, _ string) {
		if status == "sent" {
			hookCount.Add(1)
		}
	})

	tr := &mockTransport{channel: "email", failUntil: 2}
	d.RegisterTransport(tr)

	const total = 500
	batch := make([]Message, 0, total)
	for i := range total {
		batch = append(batch, Message{
			TenantID:  "default",
			Channel:   "email",
			Recipient: fmt.Sprintf("user-%d@example.com", i),
			Subject:   "Batch Notice",
			Text:      "Hello!",
		})
	}

	ids, err := d.DeliverBatch(context.Background(), batch)
	if err != nil {
		t.Fatalf("DeliverBatch failed: %v", err)
	}
	if len(ids) != total {
		t.Fatalf("expected %d IDs, got %d", total, len(ids))
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := d.Close(ctx); err != nil {
		t.Fatalf("Close drain failed: %v", err)
	}

	if got := hookCount.Load(); got != total {
		t.Fatalf("expected %d sent hook calls, got %d", total, got)
	}
	if got := len(tr.received); got != total {
		t.Fatalf("expected %d received messages, got %d", total, got)
	}
}
