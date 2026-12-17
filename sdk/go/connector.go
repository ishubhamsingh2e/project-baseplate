package sdk

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"time"

	"github.com/hashicorp/go-plugin"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

const ConnectorPluginName = "connector"

// Email represents an outbound email payload sent to a connector plugin.
type Email struct {
	To      string
	Subject string
	HTML    string
	Text    string
}

// EmailSender is implemented by email connector plugins.
type EmailSender interface {
	Test(ctx context.Context, settings json.RawMessage) error
	Send(ctx context.Context, settings json.RawMessage, m Email) (providerID string, err error)
}

// ObjectStorage is implemented by file/object storage connector plugins.
type ObjectStorage interface {
	Test(ctx context.Context, settings json.RawMessage) error
	Put(ctx context.Context, settings json.RawMessage, key, contentType string, r io.Reader) (int64, error)
	Open(ctx context.Context, settings json.RawMessage, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, settings json.RawMessage, key string) (bool, error)
	SignedURL(ctx context.Context, settings json.RawMessage, key string, ttl time.Duration) (string, error)
}

// OutboundMessage represents a message for SMS/push/chat connector plugins.
type OutboundMessage struct {
	Channel      string
	Recipient    string
	Title        string
	Body         string
	MetadataJSON json.RawMessage
}

// MessageSender is implemented by SMS/push/chat connector plugins.
type MessageSender interface {
	Test(ctx context.Context, settings json.RawMessage) error
	SendMessage(ctx context.Context, settings json.RawMessage, msg OutboundMessage) (providerID string, err error)
}

// CustomInvoker handles capability-specific operations via JSON payloads.
type CustomInvoker interface {
	Invoke(ctx context.Context, settings json.RawMessage, capability, operation string, payload json.RawMessage) (json.RawMessage, error)
}

// Connector bundles capability implementations served by a connector binary.
type Connector struct {
	ID             string
	Version        string
	SettingsSchema json.RawMessage
	Provides       []string
	Email          EmailSender
	Storage        ObjectStorage
	Messaging      MessageSender
	Invoker        CustomInvoker
}

type connectorServer struct {
	platformv1.UnimplementedConnectorServiceServer
	impl Connector
}

func (s *connectorServer) Manifest(_ context.Context, _ *platformv1.ConnectorManifestRequest) (*platformv1.ConnectorManifestResponse, error) {
	provides := append([]string{}, s.impl.Provides...)
	if s.impl.Email != nil {
		provides = append(provides, "email")
	}
	if s.impl.Storage != nil {
		provides = append(provides, "storage")
	}
	if s.impl.Messaging != nil {
		provides = append(provides, "messaging")
	}
	return &platformv1.ConnectorManifestResponse{
		Id:                 s.impl.ID,
		Version:            s.impl.Version,
		SdkVersion:         1,
		Provides:           provides,
		SettingsSchemaJson: s.impl.SettingsSchema,
	}, nil
}

func (s *connectorServer) Test(ctx context.Context, req *platformv1.ConnectorTestRequest) (*platformv1.ConnectorTestResponse, error) {
	if s.impl.Email != nil {
		if err := s.impl.Email.Test(ctx, req.SettingsJson); err != nil {
			return &platformv1.ConnectorTestResponse{Ok: false, Message: err.Error()}, nil
		}
	}
	if s.impl.Storage != nil {
		if err := s.impl.Storage.Test(ctx, req.SettingsJson); err != nil {
			return &platformv1.ConnectorTestResponse{Ok: false, Message: err.Error()}, nil
		}
	}
	if s.impl.Messaging != nil {
		if err := s.impl.Messaging.Test(ctx, req.SettingsJson); err != nil {
			return &platformv1.ConnectorTestResponse{Ok: false, Message: err.Error()}, nil
		}
	}
	return &platformv1.ConnectorTestResponse{Ok: true, Message: "ok"}, nil
}

func (s *connectorServer) SendEmail(ctx context.Context, req *platformv1.ConnectorEmailRequest) (*platformv1.ConnectorEmailResponse, error) {
	if s.impl.Email == nil {
		return nil, status.Error(codes.Unimplemented, "email capability not provided")
	}
	id, err := s.impl.Email.Send(ctx, req.SettingsJson, Email{
		To:      req.To,
		Subject: req.Subject,
		HTML:    req.Html,
		Text:    req.Text,
	})
	if err != nil {
		return nil, err
	}
	return &platformv1.ConnectorEmailResponse{ProviderId: id}, nil
}

func (s *connectorServer) PutObject(stream grpc.ClientStreamingServer[platformv1.PutObjectRequest, platformv1.PutObjectResponse]) error {
	if s.impl.Storage == nil {
		return status.Error(codes.Unimplemented, "storage capability not provided")
	}
	var settings json.RawMessage
	var key, contentType string
	var buf bytes.Buffer
	for {
		req, err := stream.Recv()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		if len(req.SettingsJson) > 0 {
			settings = req.SettingsJson
		}
		if req.Key != "" {
			key = req.Key
		}
		if req.ContentType != "" {
			contentType = req.ContentType
		}
		if len(req.Chunk) > 0 {
			buf.Write(req.Chunk)
		}
	}
	written, err := s.impl.Storage.Put(stream.Context(), settings, key, contentType, &buf)
	if err != nil {
		return err
	}
	return stream.SendAndClose(&platformv1.PutObjectResponse{Key: key, BytesWritten: written})
}

func (s *connectorServer) OpenObject(req *platformv1.OpenObjectRequest, stream grpc.ServerStreamingServer[platformv1.OpenObjectChunk]) error {
	if s.impl.Storage == nil {
		return status.Error(codes.Unimplemented, "storage capability not provided")
	}
	rc, err := s.impl.Storage.Open(stream.Context(), req.SettingsJson, req.Key)
	if err != nil {
		return err
	}
	defer rc.Close()

	buf := make([]byte, 64*1024)
	for {
		n, readErr := rc.Read(buf)
		if n > 0 {
			if sendErr := stream.Send(&platformv1.OpenObjectChunk{Chunk: buf[:n]}); sendErr != nil {
				return sendErr
			}
		}
		if readErr == io.EOF {
			return nil
		}
		if readErr != nil {
			return readErr
		}
	}
}

func (s *connectorServer) DeleteObject(ctx context.Context, req *platformv1.DeleteObjectRequest) (*platformv1.DeleteObjectResponse, error) {
	if s.impl.Storage == nil {
		return nil, status.Error(codes.Unimplemented, "storage capability not provided")
	}
	deleted, err := s.impl.Storage.Delete(ctx, req.SettingsJson, req.Key)
	if err != nil {
		return nil, err
	}
	return &platformv1.DeleteObjectResponse{Deleted: deleted}, nil
}

func (s *connectorServer) SignedURL(ctx context.Context, req *platformv1.SignedURLRequest) (*platformv1.SignedURLResponse, error) {
	if s.impl.Storage == nil {
		return nil, status.Error(codes.Unimplemented, "storage capability not provided")
	}
	u, err := s.impl.Storage.SignedURL(ctx, req.SettingsJson, req.Key, time.Duration(req.TtlSeconds)*time.Second)
	if err != nil {
		return nil, err
	}
	return &platformv1.SignedURLResponse{Url: u}, nil
}

func (s *connectorServer) SendMessage(ctx context.Context, req *platformv1.ConnectorMessageRequest) (*platformv1.ConnectorMessageResponse, error) {
	if s.impl.Messaging == nil {
		return nil, status.Error(codes.Unimplemented, "messaging capability not provided")
	}
	id, err := s.impl.Messaging.SendMessage(ctx, req.SettingsJson, OutboundMessage{
		Channel:      req.Channel,
		Recipient:    req.Recipient,
		Title:        req.Title,
		Body:         req.Body,
		MetadataJSON: req.MetadataJson,
	})
	if err != nil {
		return nil, err
	}
	return &platformv1.ConnectorMessageResponse{ProviderId: id}, nil
}

func (s *connectorServer) Invoke(ctx context.Context, req *platformv1.ConnectorInvokeRequest) (*platformv1.ConnectorInvokeResponse, error) {
	if s.impl.Invoker == nil {
		return nil, status.Error(codes.Unimplemented, "custom invoke capability not provided")
	}
	res, err := s.impl.Invoker.Invoke(ctx, req.SettingsJson, req.Capability, req.Operation, req.PayloadJson)
	if err != nil {
		return nil, err
	}
	return &platformv1.ConnectorInvokeResponse{ResultJson: res}, nil
}

// ConnectorGRPCPlugin implements hashicorp/go-plugin for ConnectorService.
type ConnectorGRPCPlugin struct {
	plugin.NetRPCUnsupportedPlugin
	Impl Connector
}

func (p *ConnectorGRPCPlugin) GRPCServer(_ *plugin.GRPCBroker, s *grpc.Server) error {
	platformv1.RegisterConnectorServiceServer(s, &connectorServer{impl: p.Impl})
	return nil
}

func (p *ConnectorGRPCPlugin) GRPCClient(_ context.Context, _ *plugin.GRPCBroker, c *grpc.ClientConn) (any, error) {
	return platformv1.NewConnectorServiceClient(c), nil
}

// ServeConnector runs a Connector as an out-of-process go-plugin gRPC server.
func ServeConnector(c Connector) {
	plugin.Serve(&plugin.ServeConfig{
		HandshakeConfig: Handshake,
		Plugins:         plugin.PluginSet{ConnectorPluginName: &ConnectorGRPCPlugin{Impl: c}},
		GRPCServer:      plugin.DefaultGRPCServer,
	})
}
