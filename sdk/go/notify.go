package sdk

import (
	"context"
	"encoding/json"
	"fmt"

	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

// NotificationInput is the module developer abstraction for dispatching platform notifications.
type NotificationInput struct {
	TenantID    string
	Channel     string // "in_app" | "email" | "sms" (defaults to "in_app")
	Recipient   string // user ID (for in_app) or email address (for email)
	Title       string
	Body        string
	Category    string // "system" | "security" | "workflow" | "module"
	Severity    string // "info" | "success" | "warning" | "error"
	ActionURL   string
	TemplateKey string
	Data        map[string]any
}

// Notify sends a notification through the host's unified notification delivery pipeline.
func Notify(ctx context.Context, hostSvc platformv1.HostServiceClient, in NotificationInput) (string, error) {
	if hostSvc == nil {
		return "", fmt.Errorf("host service client is nil")
	}
	channel := in.Channel
	if channel == "" {
		channel = "in_app"
	}
	payload := make(map[string]any, len(in.Data)+5)
	for k, v := range in.Data {
		payload[k] = v
	}
	if in.Title != "" {
		payload["title"] = in.Title
	}
	if in.Body != "" {
		payload["body"] = in.Body
	}
	if in.Category != "" {
		payload["category"] = in.Category
	}
	if in.Severity != "" {
		payload["severity"] = in.Severity
	}
	if in.ActionURL != "" {
		payload["actionUrl"] = in.ActionURL
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	resp, err := hostSvc.Notify(ctx, &platformv1.NotifyRequest{
		TenantId:    in.TenantID,
		Channel:     channel,
		Recipient:   in.Recipient,
		TemplateKey: in.TemplateKey,
		DataJson:    raw,
	})
	if err != nil {
		return "", err
	}
	return resp.GetDeliveryId(), nil
}
