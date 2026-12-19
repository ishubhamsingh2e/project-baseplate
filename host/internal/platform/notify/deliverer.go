package notify

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/project-baseplate/baseplate/host/internal/platform/templates"
	"github.com/project-baseplate/baseplate/host/internal/render"
	"github.com/wneessen/go-mail"
)

// Message represents an outbound templated or direct message on a delivery channel.
type Message struct {
	ID          string
	TenantID    string
	Channel     string
	Recipient   string
	TemplateKey string
	DataJSON    []byte
	Subject     string
	Text        string
	HTML        string
	Metadata    map[string]string
}

// RenderedMessage is a Message after template compilation and rendering.
type RenderedMessage struct {
	Message
	RenderedSubject string
	RenderedText    string
	RenderedHTML    string
	RawPayload      []byte
}

// Transport delivers a rendered message over a concrete channel (SMTP, SMS, Webhook, Log, etc.).
type Transport interface {
	Channel() string
	Send(ctx context.Context, msg RenderedMessage) error
}

// MessageDeliverer dispatches single and high-volume batch templated messages.
type MessageDeliverer interface {
	Deliver(ctx context.Context, msg Message) (string, error)
	DeliverBatch(ctx context.Context, msgs []Message) ([]string, error)
	Close(ctx context.Context) error
}

// DispatcherConfig tunes worker concurrency, queue backpressure, rate limiting, and retries.
type DispatcherConfig struct {
	Workers         int
	QueueSize       int
	MaxRetries      int
	BaseBackoff     time.Duration
	RateLimitPerSec int
}

func (c DispatcherConfig) withDefaults() DispatcherConfig {
	if c.Workers <= 0 {
		c.Workers = 8
	}
	if c.QueueSize <= 0 {
		c.QueueSize = 4096
	}
	if c.MaxRetries < 0 {
		c.MaxRetries = 0
	}
	if c.BaseBackoff <= 0 {
		c.BaseBackoff = 50 * time.Millisecond
	}
	return c
}

// DeliveryHook receives completion callbacks for each delivered or failed message.
type DeliveryHook func(ctx context.Context, msg RenderedMessage, status, errMsg string)

// AsyncBatchDeliverer implements MessageDeliverer using a bounded worker pool,
// template rendering, per-message retries, and optional rate limiting.
type AsyncBatchDeliverer struct {
	cfg        DispatcherConfig
	tmpl       *templates.Service
	hook       DeliveryHook
	mu         sync.RWMutex
	transports map[string]Transport
	fallback   Transport

	queue     chan RenderedMessage
	wg        sync.WaitGroup
	closeOnce sync.Once
	closed    bool
	closeMu   sync.RWMutex
	rateTick  *time.Ticker
	rateCh    <-chan time.Time
}

// NewAsyncBatchDeliverer creates and starts a bounded high-volume message deliverer.
func NewAsyncBatchDeliverer(cfg DispatcherConfig, tmpl *templates.Service, hook DeliveryHook) *AsyncBatchDeliverer {
	c := cfg.withDefaults()
	d := &AsyncBatchDeliverer{
		cfg:        c,
		tmpl:       tmpl,
		hook:       hook,
		transports: make(map[string]Transport),
		fallback:   &LogTransport{},
		queue:      make(chan RenderedMessage, c.QueueSize),
	}
	if c.RateLimitPerSec > 0 {
		interval := time.Second / time.Duration(c.RateLimitPerSec)
		if interval <= 0 {
			interval = time.Nanosecond
		}
		d.rateTick = time.NewTicker(interval)
		d.rateCh = d.rateTick.C
	}
	for range c.Workers {
		d.wg.Add(1)
		go d.worker()
	}
	return d
}

// RegisterTransport registers a channel transport (overwriting any prior transport for that channel).
func (d *AsyncBatchDeliverer) RegisterTransport(t Transport) {
	if t == nil {
		return
	}
	d.mu.Lock()
	d.transports[strings.ToLower(strings.TrimSpace(t.Channel()))] = t
	d.mu.Unlock()
}

func (d *AsyncBatchDeliverer) transportFor(channel string) Transport {
	ch := strings.ToLower(strings.TrimSpace(channel))
	d.mu.RLock()
	t, ok := d.transports[ch]
	d.mu.RUnlock()
	if ok && t != nil {
		return t
	}
	return d.fallback
}

func (d *AsyncBatchDeliverer) renderMessage(ctx context.Context, msg Message) (RenderedMessage, error) {
	if msg.ID == "" {
		msg.ID = uuid.NewString()
	}
	msg.Channel = strings.ToLower(strings.TrimSpace(msg.Channel))
	out := RenderedMessage{
		Message:         msg,
		RenderedSubject: msg.Subject,
		RenderedText:    msg.Text,
		RenderedHTML:    msg.HTML,
	}
	if msg.TemplateKey != "" && d.tmpl != nil {
		_, raw, err := d.tmpl.Render(ctx, msg.TenantID, msg.TemplateKey, msg.DataJSON)
		if err != nil {
			return out, err
		}
		out.RawPayload = raw
		var emailOut render.EmailOutput
		if json.Unmarshal(raw, &emailOut) == nil {
			if emailOut.Subject != "" {
				out.RenderedSubject = emailOut.Subject
			}
			if emailOut.Text != "" {
				out.RenderedText = emailOut.Text
			}
			if emailOut.HTML != "" {
				out.RenderedHTML = emailOut.HTML
			}
		}
		if out.RenderedText == "" && len(raw) > 0 {
			out.RenderedText = string(raw)
		}
	}
	return out, nil
}

// Deliver renders and enqueues a single message for async delivery.
func (d *AsyncBatchDeliverer) Deliver(ctx context.Context, msg Message) (string, error) {
	rendered, err := d.renderMessage(ctx, msg)
	if err != nil {
		if d.hook != nil {
			d.hook(ctx, rendered, "failed", err.Error())
		}
		return rendered.ID, err
	}
	if err := d.enqueue(ctx, rendered); err != nil {
		if d.hook != nil {
			d.hook(ctx, rendered, "failed", err.Error())
		}
		return rendered.ID, err
	}
	return rendered.ID, nil
}

// DeliverBatch renders and enqueues a batch of messages with bounded backpressure.
func (d *AsyncBatchDeliverer) DeliverBatch(ctx context.Context, msgs []Message) ([]string, error) {
	ids := make([]string, 0, len(msgs))
	var firstErr error
	for _, msg := range msgs {
		id, err := d.Deliver(ctx, msg)
		ids = append(ids, id)
		if err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return ids, firstErr
}

func (d *AsyncBatchDeliverer) enqueue(ctx context.Context, rendered RenderedMessage) error {
	d.closeMu.RLock()
	defer d.closeMu.RUnlock()
	if d.closed {
		return errors.New("message deliverer is closed")
	}
	select {
	case d.queue <- rendered:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (d *AsyncBatchDeliverer) worker() {
	defer d.wg.Done()
	for msg := range d.queue {
		d.dispatchOne(msg)
	}
}

func (d *AsyncBatchDeliverer) dispatchOne(msg RenderedMessage) {
	if d.rateCh != nil {
		<-d.rateCh
	}
	transport := d.transportFor(msg.Channel)
	var err error
	attempts := d.cfg.MaxRetries + 1
	for attempt := 0; attempt < attempts; attempt++ {
		if attempt > 0 {
			time.Sleep(d.cfg.BaseBackoff * time.Duration(1<<uint(attempt-1)))
		}
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		err = transport.Send(ctx, msg)
		cancel()
		if err == nil {
			break
		}
	}
	if d.hook != nil {
		status := "sent"
		errMsg := ""
		if err != nil {
			status = "failed"
			errMsg = err.Error()
		}
		d.hook(context.Background(), msg, status, errMsg)
	}
}

// Close stops accepting new messages and drains all queued deliveries until ctx expires.
func (d *AsyncBatchDeliverer) Close(ctx context.Context) error {
	d.closeOnce.Do(func() {
		d.closeMu.Lock()
		d.closed = true
		close(d.queue)
		d.closeMu.Unlock()
		if d.rateTick != nil {
			d.rateTick.Stop()
		}
	})
	done := make(chan struct{})
	go func() {
		d.wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// LogTransport logs outbound messages when no external transport is configured.
type LogTransport struct {
	channel string
}

func (l *LogTransport) Channel() string {
	if l.channel == "" {
		return "log"
	}
	return l.channel
}

func (l *LogTransport) Send(_ context.Context, msg RenderedMessage) error {
	slog.Debug("message delivered via log transport",
		"deliveryId", msg.ID,
		"channel", msg.Channel,
		"recipient", msg.Recipient,
		"template", msg.TemplateKey,
	)
	return nil
}

// SMTPTransport delivers rendered email messages via SMTP.
type SMTPTransport struct {
	cfg SMTPConfig
}

// NewSMTPTransport constructs a code/YAML-configured SMTP transport.
func NewSMTPTransport(cfg SMTPConfig) *SMTPTransport {
	return &SMTPTransport{cfg: cfg}
}

func (s *SMTPTransport) Channel() string {
	return "email"
}

func (s *SMTPTransport) Send(ctx context.Context, msg RenderedMessage) error {
	if strings.TrimSpace(s.cfg.Host) == "" {
		return nil
	}
	m := mail.NewMsg()
	from := s.cfg.From
	if from == "" {
		from = "noreply@baseplate.local"
	}
	if err := m.From(from); err != nil {
		return err
	}
	if err := m.To(msg.Recipient); err != nil {
		return err
	}
	m.Subject(msg.RenderedSubject)
	if msg.RenderedHTML != "" {
		m.SetBodyString(mail.TypeTextHTML, msg.RenderedHTML)
		if msg.RenderedText != "" {
			m.AddAlternativeString(mail.TypeTextPlain, msg.RenderedText)
		}
	} else {
		m.SetBodyString(mail.TypeTextPlain, msg.RenderedText)
	}
	port := s.cfg.Port
	if port == 0 {
		port = 587
	}
	opts := []mail.Option{
		mail.WithPort(port),
		mail.WithTLSPolicy(mail.TLSOpportunistic),
	}
	if s.cfg.Username != "" {
		opts = append(opts, mail.WithSMTPAuth(mail.SMTPAuthPlain), mail.WithUsername(s.cfg.Username), mail.WithPassword(s.cfg.Password))
	}
	client, err := mail.NewClient(s.cfg.Host, opts...)
	if err != nil {
		return err
	}
	if err := client.DialAndSendWithContext(ctx, m); err != nil {
		return fmt.Errorf("smtp send: %w", err)
	}
	return nil
}
