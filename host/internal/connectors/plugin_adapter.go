package connectors

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"time"

	sdk "github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

// PluginAdapter wraps an out-of-process gRPC ConnectorServiceClient as a host Adapter.
type PluginAdapter struct {
	desc   ConnectorDescriptor
	client platformv1.ConnectorServiceClient
}

func NewPluginAdapter(ctx context.Context, client platformv1.ConnectorServiceClient) (*PluginAdapter, error) {
	resp, err := client.Manifest(ctx, &platformv1.ConnectorManifestRequest{})
	if err != nil {
		return nil, err
	}
	schema := resp.GetSettingsSchemaJson()
	if len(schema) == 0 {
		schema = []byte(`{}`)
	}
	return &PluginAdapter{
		desc: ConnectorDescriptor{
			ID:                 resp.GetId(),
			Name:               resp.GetId(),
			Version:            resp.GetVersion(),
			Source:             "plugin",
			Provides:           resp.GetProvides(),
			SettingsSchemaJSON: schema,
		},
		client: client,
	}, nil
}

func (p *PluginAdapter) Descriptor() ConnectorDescriptor { return p.desc }

func (p *PluginAdapter) Test(ctx context.Context, settings json.RawMessage) error {
	resp, err := p.client.Test(ctx, &platformv1.ConnectorTestRequest{SettingsJson: settings})
	if err != nil {
		return err
	}
	if !resp.GetOk() {
		return &ConnectorError{Message: resp.GetMessage()}
	}
	return nil
}

func (p *PluginAdapter) SendEmail(ctx context.Context, settings json.RawMessage, email sdk.Email) (string, error) {
	resp, err := p.client.SendEmail(ctx, &platformv1.ConnectorEmailRequest{
		SettingsJson: settings,
		To:           email.To,
		Subject:      email.Subject,
		Html:         email.HTML,
		Text:         email.Text,
	})
	if err != nil {
		return "", err
	}
	return resp.GetProviderId(), nil
}

func (p *PluginAdapter) PutObject(ctx context.Context, settings json.RawMessage, key, contentType string, r io.Reader) (int64, error) {
	stream, err := p.client.PutObject(ctx)
	if err != nil {
		return 0, err
	}
	buf := make([]byte, 64*1024)
	first := true
	for {
		n, readErr := r.Read(buf)
		if n > 0 || first {
			req := &platformv1.PutObjectRequest{Chunk: buf[:n]}
			if first {
				req.SettingsJson = settings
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

func (p *PluginAdapter) OpenObject(ctx context.Context, settings json.RawMessage, key string) (io.ReadCloser, error) {
	stream, err := p.client.OpenObject(ctx, &platformv1.OpenObjectRequest{
		SettingsJson: settings,
		Key:          key,
	})
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	for {
		chunk, recvErr := stream.Recv()
		if recvErr == io.EOF {
			break
		}
		if recvErr != nil {
			return nil, recvErr
		}
		out.Write(chunk.GetChunk())
	}
	return io.NopCloser(&out), nil
}

func (p *PluginAdapter) DeleteObject(ctx context.Context, settings json.RawMessage, key string) (bool, error) {
	resp, err := p.client.DeleteObject(ctx, &platformv1.DeleteObjectRequest{
		SettingsJson: settings,
		Key:          key,
	})
	if err != nil {
		return false, err
	}
	return resp.GetDeleted(), nil
}

func (p *PluginAdapter) SignedURL(ctx context.Context, settings json.RawMessage, key string, ttl time.Duration) (string, error) {
	resp, err := p.client.SignedURL(ctx, &platformv1.SignedURLRequest{
		SettingsJson: settings,
		Key:          key,
		TtlSeconds:   int64(ttl.Seconds()),
	})
	if err != nil {
		return "", err
	}
	return resp.GetUrl(), nil
}

func (p *PluginAdapter) SendMessage(ctx context.Context, settings json.RawMessage, msg sdk.OutboundMessage) (string, error) {
	resp, err := p.client.SendMessage(ctx, &platformv1.ConnectorMessageRequest{
		SettingsJson: settings,
		Channel:      msg.Channel,
		Recipient:    msg.Recipient,
		Title:        msg.Title,
		Body:         msg.Body,
		MetadataJson: msg.MetadataJSON,
	})
	if err != nil {
		return "", err
	}
	return resp.GetProviderId(), nil
}

// ConnectorError carries a connector Test/runtime failure message.
type ConnectorError struct {
	Message string
}

func (e *ConnectorError) Error() string { return e.Message }
