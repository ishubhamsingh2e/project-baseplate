package sdk

import (
	"context"

	"github.com/hashicorp/go-plugin"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"google.golang.org/grpc"
)

const PluginName = "module"

// Handshake is the shared go-plugin handshake between host and every module binary.
var Handshake = plugin.HandshakeConfig{
	ProtocolVersion:  1,
	MagicCookieKey:   "PLATFORM_MODULE",
	MagicCookieValue: "v1",
}

// Client wraps the gRPC ModuleServiceClient along with the go-plugin GRPCBroker.
type Client struct {
	platformv1.ModuleServiceClient
	Broker *plugin.GRPCBroker
}

// GRPCPlugin implements hashicorp/go-plugin's GRPCPlugin for ModuleService.
type GRPCPlugin struct {
	plugin.NetRPCUnsupportedPlugin
	Impl platformv1.ModuleServiceServer
}

// HostBrokerAware is optionally implemented by a ModuleServiceServer to receive
// the go-plugin GRPCBroker so it can dial HostService during Init.
type HostBrokerAware interface {
	SetHostBroker(b *plugin.GRPCBroker)
}

func (p *GRPCPlugin) GRPCServer(b *plugin.GRPCBroker, s *grpc.Server) error {
	if aware, ok := p.Impl.(HostBrokerAware); ok {
		aware.SetHostBroker(b)
	}
	platformv1.RegisterModuleServiceServer(s, p.Impl)
	return nil
}

// DialHostService dials the host's HostService over go-plugin's GRPCBroker.
// Returns (nil, nil, nil) if broker is nil or brokerID is 0.
func DialHostService(b *plugin.GRPCBroker, brokerID uint32) (platformv1.HostServiceClient, *grpc.ClientConn, error) {
	if b == nil || brokerID == 0 {
		return nil, nil, nil
	}
	conn, err := b.Dial(brokerID)
	if err != nil {
		return nil, nil, err
	}
	return platformv1.NewHostServiceClient(conn), conn, nil
}

func (p *GRPCPlugin) GRPCClient(_ context.Context, b *plugin.GRPCBroker, c *grpc.ClientConn) (any, error) {
	return &Client{
		ModuleServiceClient: platformv1.NewModuleServiceClient(c),
		Broker:              b,
	}, nil
}

// HostGRPCPlugin exposes HostService over go-plugin's GRPCBroker.
type HostGRPCPlugin struct {
	plugin.NetRPCUnsupportedPlugin
	Impl platformv1.HostServiceServer
}

func (p *HostGRPCPlugin) GRPCServer(_ *plugin.GRPCBroker, s *grpc.Server) error {
	platformv1.RegisterHostServiceServer(s, p.Impl)
	return nil
}

func (p *HostGRPCPlugin) GRPCClient(_ context.Context, _ *plugin.GRPCBroker, c *grpc.ClientConn) (any, error) {
	return platformv1.NewHostServiceClient(c), nil
}

// Serve runs a ModuleServiceServer as an out-of-process go-plugin server.
func Serve(impl platformv1.ModuleServiceServer) {
	plugin.Serve(&plugin.ServeConfig{
		HandshakeConfig: Handshake,
		Plugins:         plugin.PluginSet{PluginName: &GRPCPlugin{Impl: impl}},
		GRPCServer:      plugin.DefaultGRPCServer,
	})
}
