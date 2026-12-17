package notify

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/platform/templates"
	"github.com/project-baseplate/baseplate/host/internal/render"
	sdk "github.com/project-baseplate/baseplate/sdk/go"
	"github.com/wneessen/go-mail"
)

// SMTPConfig configures the built-in SMTP sender.
type SMTPConfig struct {
	Host     string
	Port     int
	Username string
	Password string
	From     string
}

// Notification represents a persisted user/tenant inbox notification.
type Notification struct {
	ID        string     `json:"id"`
	TenantID  string     `json:"tenantId"`
	UserID    string     `json:"userId"`
	Category  string     `json:"category"`
	Severity  string     `json:"severity"`
	Title     string     `json:"title"`
	Body      string     `json:"body"`
	ActionURL string     `json:"actionUrl"`
	IsRead    bool       `json:"isRead"`
	IsStarred bool       `json:"isStarred"`
	ReadAt    *time.Time `json:"readAt,omitempty"`
	CreatedAt time.Time  `json:"createdAt"`
}

// NotificationInput is the developer-facing abstraction for sending notifications
// across in-app, email, or webhook channels.
type NotificationInput struct {
	TenantID    string
	UserID      string   // empty string targets all users in tenant
	Channels    []string // e.g. ["in_app", "email"]; defaults to ["in_app"]
	Recipient   string   // email address or target identifier
	Category    string   // system | security | workflow | module
	Severity    string   // info | success | warning | error
	Title       string
	Body        string
	ActionURL   string
	TemplateKey string
	DataJSON    []byte
}

type subscriber struct {
	tenantID string
	userID   string
	ch       chan Notification
}

// ChannelSender is implemented by the host connector router to deliver emails/messages
// via tenant-configured connectors (with fallback).
type ChannelSender interface {
	SendEmailViaConnector(ctx context.Context, tenantID string, email sdk.Email) (providerID string, handled bool, err error)
	SendMessageViaConnector(ctx context.Context, tenantID string, msg sdk.OutboundMessage) (providerID string, handled bool, err error)
}

// Service delivers notifications via built-in SMTP and persists in-app inbox items.
type Service struct {
	pool   *pgxpool.Pool
	tmpl   *templates.Service
	smtp   SMTPConfig
	router ChannelSender

	mu          sync.RWMutex
	memItems    []Notification
	subscribers map[uint64]*subscriber
	nextSubID   uint64
}

// SetConnectorRouter attaches a tenant connection router for email/sms/chat delivery.
func (s *Service) SetConnectorRouter(r ChannelSender) {
	s.router = r
}

func NewService(pool *pgxpool.Pool, tmpl *templates.Service, smtpCfg SMTPConfig) *Service {
	return &Service{
		pool:        pool,
		tmpl:        tmpl,
		smtp:        smtpCfg,
		subscribers: make(map[uint64]*subscriber),
	}
}

// Subscribe registers a live listener for in-app notifications matching tenantID/userID.
func (s *Service) Subscribe(tenantID, userID string) (<-chan Notification, func()) {
	ch := make(chan Notification, 32)
	s.mu.Lock()
	s.nextSubID++
	id := s.nextSubID
	s.subscribers[id] = &subscriber{
		tenantID: tenantID,
		userID:   userID,
		ch:       ch,
	}
	s.mu.Unlock()

	cancel := func() {
		s.mu.Lock()
		if sub, ok := s.subscribers[id]; ok {
			delete(s.subscribers, id)
			close(sub.ch)
		}
		s.mu.Unlock()
	}
	return ch, cancel
}

func (s *Service) broadcast(n Notification) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, sub := range s.subscribers {
		if sub.tenantID != "" && n.TenantID != "" && sub.tenantID != n.TenantID {
			continue
		}
		if n.UserID != "" && sub.userID != "" && n.UserID != sub.userID {
			continue
		}
		select {
		case sub.ch <- n:
		default:
		}
	}
}

// Notify delivers a notification across one or more channels and returns the primary delivery ID.
func (s *Service) Notify(ctx context.Context, in NotificationInput) (string, error) {
	channels := in.Channels
	if len(channels) == 0 {
		channels = []string{"in_app"}
	}
	category := strings.TrimSpace(in.Category)
	if category == "" {
		category = "system"
	}
	severity := strings.TrimSpace(in.Severity)
	if severity == "" {
		severity = "info"
	}

	var firstID string
	for _, ch := range channels {
		switch ch {
		case "in_app":
			title := strings.TrimSpace(in.Title)
			body := strings.TrimSpace(in.Body)
			if (title == "" || body == "") && len(in.DataJSON) > 0 {
				var payload map[string]any
				if json.Unmarshal(in.DataJSON, &payload) == nil {
					if title == "" {
						title, _ = payload["title"].(string)
					}
					if body == "" {
						body, _ = payload["body"].(string)
						if body == "" {
							body, _ = payload["message"].(string)
						}
					}
					if in.ActionURL == "" {
						in.ActionURL, _ = payload["actionUrl"].(string)
					}
					if c, _ := payload["category"].(string); c != "" {
						category = c
					}
					if sev, _ := payload["severity"].(string); sev != "" {
						severity = sev
					}
				}
			}
			if title == "" && in.TemplateKey != "" && s.tmpl != nil {
				if _, raw, err := s.tmpl.Render(ctx, in.TenantID, in.TemplateKey, in.DataJSON); err == nil {
					var emailOut render.EmailOutput
					if json.Unmarshal(raw, &emailOut) == nil {
						title = emailOut.Subject
						body = emailOut.Text
					}
				}
			}
			if title == "" {
				title = "System Notification"
			}
			userID := strings.TrimSpace(in.UserID)
			if userID == "" {
				userID = strings.TrimSpace(in.Recipient)
			}
			n := Notification{
				ID:        uuid.NewString(),
				TenantID:  in.TenantID,
				UserID:    userID,
				Category:  category,
				Severity:  severity,
				Title:     title,
				Body:      body,
				ActionURL: strings.TrimSpace(in.ActionURL),
				IsRead:    false,
				IsStarred: false,
				CreatedAt: time.Now().UTC(),
			}
			if err := s.insertInApp(ctx, n); err != nil {
				return "", err
			}
			s.recordDelivery(ctx, n.ID, in.TenantID, "in_app", userID, in.TemplateKey, "sent", "")
			s.broadcast(n)
			if firstID == "" {
				firstID = n.ID
			}
		case "email", "sms":
			id, err := s.Send(ctx, in.TenantID, ch, in.Recipient, in.TemplateKey, in.DataJSON)
			if firstID == "" {
				firstID = id
			}
			if err != nil {
				return firstID, err
			}
		default:
			return firstID, fmt.Errorf("unsupported notification channel %q", ch)
		}
	}
	return firstID, nil
}

// Send renders templateKey for channel and delivers to recipient, returning deliveryID.
func (s *Service) Send(ctx context.Context, tenantID, channel, recipient, templateKey string, dataJSON []byte) (string, error) {
	if channel == "in_app" {
		return s.Notify(ctx, NotificationInput{
			TenantID:    tenantID,
			Channels:    []string{"in_app"},
			Recipient:   recipient,
			TemplateKey: templateKey,
			DataJSON:    dataJSON,
		})
	}

	deliveryID := uuid.NewString()
	status := "sent"
	errMsg := ""

	switch channel {
	case "email":
		_, raw, err := s.tmpl.Render(ctx, tenantID, templateKey, dataJSON)
		if err != nil {
			status = "failed"
			errMsg = err.Error()
			s.recordDelivery(ctx, deliveryID, tenantID, channel, recipient, templateKey, status, errMsg)
			return deliveryID, err
		}
		var emailOut render.EmailOutput
		_ = json.Unmarshal(raw, &emailOut)

		if s.router != nil {
			if _, handled, rErr := s.router.SendEmailViaConnector(ctx, tenantID, sdk.Email{
				To:      recipient,
				Subject: emailOut.Subject,
				HTML:    emailOut.HTML,
				Text:    emailOut.Text,
			}); handled {
				if rErr != nil {
					status = "failed"
					errMsg = rErr.Error()
					s.recordDelivery(ctx, deliveryID, tenantID, channel, recipient, templateKey, status, errMsg)
					return deliveryID, rErr
				}
				break
			}
		}

		if s.smtp.Host != "" {
			if err := s.sendSMTP(ctx, recipient, emailOut); err != nil {
				status = "failed"
				errMsg = err.Error()
				s.recordDelivery(ctx, deliveryID, tenantID, channel, recipient, templateKey, status, errMsg)
				return deliveryID, err
			}
		}
	case "sms":
		if _, _, err := s.tmpl.Render(ctx, tenantID, templateKey, dataJSON); err != nil {
			status = "failed"
			errMsg = err.Error()
		}
	default:
		return "", fmt.Errorf("unsupported notification channel %q", channel)
	}

	s.recordDelivery(ctx, deliveryID, tenantID, channel, recipient, templateKey, status, errMsg)
	return deliveryID, nil
}

func (s *Service) insertInApp(ctx context.Context, n Notification) error {
	if s.pool == nil {
		s.mu.Lock()
		s.memItems = append([]Notification{n}, s.memItems...)
		if len(s.memItems) > 500 {
			s.memItems = s.memItems[:500]
		}
		s.mu.Unlock()
		return nil
	}
	_, err := s.pool.Exec(ctx, `
		INSERT INTO platform.notifications
			(id, tenant_id, user_id, category, severity, title, body, action_url, is_read, is_starred, created_at)
		VALUES
			($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
		n.ID, n.TenantID, n.UserID, n.Category, n.Severity, n.Title, n.Body, n.ActionURL, n.IsRead, n.IsStarred, n.CreatedAt,
	)
	return err
}

// ListNotifications returns inbox notifications for tenantID/userID filtered by all|read|unread.
func (s *Service) ListNotifications(ctx context.Context, tenantID, userID, filter string, limit int) ([]Notification, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	filter = strings.ToLower(strings.TrimSpace(filter))
	if s.pool == nil {
		s.mu.RLock()
		defer s.mu.RUnlock()
		out := make([]Notification, 0, limit)
		for _, item := range s.memItems {
			if tenantID != "" && item.TenantID != "" && item.TenantID != tenantID {
				continue
			}
			if item.UserID != "" && userID != "" && item.UserID != userID {
				continue
			}
			if filter == "read" && !item.IsRead {
				continue
			}
			if filter == "unread" && item.IsRead {
				continue
			}
			out = append(out, item)
			if len(out) >= limit {
				break
			}
		}
		return out, nil
	}

	readClause := ""
	switch filter {
	case "read":
		readClause = " AND is_read = TRUE"
	case "unread":
		readClause = " AND is_read = FALSE"
	}

	rows, err := s.pool.Query(ctx, `
		SELECT id::text, tenant_id::text, user_id, category, severity, title, body, action_url, is_read, is_starred, read_at, created_at
		FROM platform.notifications
		WHERE tenant_id = $1::uuid
		  AND (user_id = '' OR user_id = $2)
		  AND deleted_at IS NULL`+readClause+`
		ORDER BY created_at DESC
		LIMIT $3`, tenantID, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Notification{}
	for rows.Next() {
		var n Notification
		if err := rows.Scan(&n.ID, &n.TenantID, &n.UserID, &n.Category, &n.Severity, &n.Title, &n.Body, &n.ActionURL, &n.IsRead, &n.IsStarred, &n.ReadAt, &n.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

// UnreadCount returns the count of unread notifications for tenantID/userID.
func (s *Service) UnreadCount(ctx context.Context, tenantID, userID string) (int, error) {
	if s.pool == nil {
		s.mu.RLock()
		defer s.mu.RUnlock()
		count := 0
		for _, item := range s.memItems {
			if tenantID != "" && item.TenantID != "" && item.TenantID != tenantID {
				continue
			}
			if item.UserID != "" && userID != "" && item.UserID != userID {
				continue
			}
			if !item.IsRead {
				count++
			}
		}
		return count, nil
	}
	var count int
	err := s.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM platform.notifications
		WHERE tenant_id = $1::uuid
		  AND (user_id = '' OR user_id = $2)
		  AND deleted_at IS NULL
		  AND is_read = FALSE`, tenantID, userID,
	).Scan(&count)
	return count, err
}

// MarkRead sets the read state of a notification.
func (s *Service) MarkRead(ctx context.Context, tenantID, userID, id string, isRead bool) (bool, error) {
	if s.pool == nil {
		s.mu.Lock()
		defer s.mu.Unlock()
		for i := range s.memItems {
			if s.memItems[i].ID == id && (s.memItems[i].UserID == "" || s.memItems[i].UserID == userID) {
				s.memItems[i].IsRead = isRead
				if isRead {
					now := time.Now().UTC()
					s.memItems[i].ReadAt = &now
				} else {
					s.memItems[i].ReadAt = nil
				}
				return true, nil
			}
		}
		return false, nil
	}
	res, err := s.pool.Exec(ctx, `
		UPDATE platform.notifications
		SET is_read = $4,
		    read_at = CASE WHEN $4 THEN COALESCE(read_at, now()) ELSE NULL END
		WHERE id = $1::uuid
		  AND tenant_id = $2::uuid
		  AND (user_id = '' OR user_id = $3)
		  AND deleted_at IS NULL`,
		id, tenantID, userID, isRead,
	)
	if err != nil {
		return false, err
	}
	return res.RowsAffected() > 0, nil
}

// ToggleStar toggles the starred state of a notification and returns the new state.
func (s *Service) ToggleStar(ctx context.Context, tenantID, userID, id string) (bool, error) {
	if s.pool == nil {
		s.mu.Lock()
		defer s.mu.Unlock()
		for i := range s.memItems {
			if s.memItems[i].ID == id && (s.memItems[i].UserID == "" || s.memItems[i].UserID == userID) {
				s.memItems[i].IsStarred = !s.memItems[i].IsStarred
				return s.memItems[i].IsStarred, nil
			}
		}
		return false, nil
	}
	var starred bool
	err := s.pool.QueryRow(ctx, `
		UPDATE platform.notifications
		SET is_starred = NOT is_starred
		WHERE id = $1::uuid
		  AND tenant_id = $2::uuid
		  AND (user_id = '' OR user_id = $3)
		  AND deleted_at IS NULL
		RETURNING is_starred`,
		id, tenantID, userID,
	).Scan(&starred)
	return starred, err
}

// MarkAllRead marks all unread notifications for tenantID/userID as read.
func (s *Service) MarkAllRead(ctx context.Context, tenantID, userID string) (int, error) {
	if s.pool == nil {
		s.mu.Lock()
		defer s.mu.Unlock()
		now := time.Now().UTC()
		updated := 0
		for i := range s.memItems {
			if (tenantID == "" || s.memItems[i].TenantID == "" || s.memItems[i].TenantID == tenantID) &&
				(s.memItems[i].UserID == "" || s.memItems[i].UserID == userID) &&
				!s.memItems[i].IsRead {
				s.memItems[i].IsRead = true
				s.memItems[i].ReadAt = &now
				updated++
			}
		}
		return updated, nil
	}
	res, err := s.pool.Exec(ctx, `
		UPDATE platform.notifications
		SET is_read = TRUE, read_at = COALESCE(read_at, now())
		WHERE tenant_id = $1::uuid
		  AND (user_id = '' OR user_id = $2)
		  AND deleted_at IS NULL
		  AND is_read = FALSE`,
		tenantID, userID,
	)
	if err != nil {
		return 0, err
	}
	return int(res.RowsAffected()), nil
}

// DeleteNotification soft-deletes a notification from the user's inbox.
func (s *Service) DeleteNotification(ctx context.Context, tenantID, userID, id string) (bool, error) {
	if s.pool == nil {
		s.mu.Lock()
		defer s.mu.Unlock()
		for i := range s.memItems {
			if s.memItems[i].ID == id && (s.memItems[i].UserID == "" || s.memItems[i].UserID == userID) {
				s.memItems = append(s.memItems[:i], s.memItems[i+1:]...)
				return true, nil
			}
		}
		return false, nil
	}
	res, err := s.pool.Exec(ctx, `
		UPDATE platform.notifications
		SET deleted_at = now()
		WHERE id = $1::uuid
		  AND tenant_id = $2::uuid
		  AND (user_id = '' OR user_id = $3)
		  AND deleted_at IS NULL`,
		id, tenantID, userID,
	)
	if err != nil {
		return false, err
	}
	return res.RowsAffected() > 0, nil
}

func (s *Service) sendSMTP(ctx context.Context, to string, out render.EmailOutput) error {
	msg := mail.NewMsg()
	if err := msg.From(s.smtp.From); err != nil {
		return err
	}
	if err := msg.To(to); err != nil {
		return err
	}
	msg.Subject(out.Subject)
	if out.Text != "" {
		msg.SetBodyString(mail.TypeTextPlain, out.Text)
	}
	if out.HTML != "" {
		msg.AddAlternativeString(mail.TypeTextHTML, out.HTML)
	}

	opts := []mail.Option{mail.WithPort(s.smtp.Port)}
	if s.smtp.Username != "" {
		opts = append(opts, mail.WithSMTPAuth(mail.SMTPAuthPlain), mail.WithUsername(s.smtp.Username), mail.WithPassword(s.smtp.Password))
	}
	c, err := mail.NewClient(s.smtp.Host, opts...)
	if err != nil {
		return err
	}
	return c.DialAndSendWithContext(ctx, msg)
}

func (s *Service) recordDelivery(ctx context.Context, id, tenantID, channel, recipient, tmplKey, status, errMsg string) {
	if s.pool == nil {
		return
	}
	_, _ = s.pool.Exec(ctx, `
		INSERT INTO platform.notification_deliveries (id, tenant_id, channel, recipient, template_key, status, error_msg)
		VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)`,
		id, tenantID, channel, recipient, tmplKey, status, errMsg,
	)
}
