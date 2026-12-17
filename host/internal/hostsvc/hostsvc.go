package hostsvc

import (
	"bytes"
	"context"
	"io"
	"time"

	"github.com/project-baseplate/baseplate/host/internal/audit"
	"github.com/project-baseplate/baseplate/host/internal/platform/files"
	"github.com/project-baseplate/baseplate/host/internal/platform/notify"
	"github.com/project-baseplate/baseplate/host/internal/platform/templates"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// Server implements platformv1.HostServiceServer exposed to modules over go-plugin GRPCBroker.
type Server struct {
	platformv1.UnimplementedHostServiceServer
	AuditSvc  *audit.Service
	TmplSvc   *templates.Service
	NotifySvc *notify.Service
	FileSvc   *files.RoutedStorage
}

func New(auditSvc *audit.Service, tmplSvc *templates.Service, notifySvc *notify.Service) *Server {
	return &Server{
		AuditSvc:  auditSvc,
		TmplSvc:   tmplSvc,
		NotifySvc: notifySvc,
	}
}

func (s *Server) Audit(ctx context.Context, req *platformv1.AuditRequest) (*platformv1.AuditResponse, error) {
	if s.AuditSvc != nil {
		if err := s.AuditSvc.Record(ctx, req.TenantId, req.ActorId, req.TableName, req.Operation, req.RecordId, req.ChangedDataJson); err != nil {
			return nil, err
		}
	}
	return &platformv1.AuditResponse{}, nil
}

func (s *Server) GetSetting(_ context.Context, _ *platformv1.GetSettingRequest) (*platformv1.GetSettingResponse, error) {
	return &platformv1.GetSettingResponse{Found: false}, nil
}

func (s *Server) Render(ctx context.Context, req *platformv1.RenderRequest) (*platformv1.RenderResponse, error) {
	if s.TmplSvc == nil {
		return &platformv1.RenderResponse{}, nil
	}
	ct, out, err := s.TmplSvc.Render(ctx, req.TenantId, req.TemplateKey, req.DataJson)
	if err != nil {
		return nil, err
	}
	return &platformv1.RenderResponse{ContentType: ct, Output: out}, nil
}

func (s *Server) Notify(ctx context.Context, req *platformv1.NotifyRequest) (*platformv1.NotifyResponse, error) {
	if s.NotifySvc == nil {
		return &platformv1.NotifyResponse{}, nil
	}
	id, err := s.NotifySvc.Send(ctx, req.TenantId, req.Channel, req.Recipient, req.TemplateKey, req.DataJson)
	if err != nil {
		return nil, err
	}
	return &platformv1.NotifyResponse{DeliveryId: id}, nil
}

func (s *Server) PutFile(stream grpc.ClientStreamingServer[platformv1.PutFileRequest, platformv1.PutFileResponse]) error {
	if s.FileSvc == nil {
		return status.Error(codes.Unavailable, "file storage not configured")
	}
	var tenantID, key, contentType string
	var buf bytes.Buffer
	for {
		req, err := stream.Recv()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		if req.TenantId != "" {
			tenantID = req.TenantId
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
	n, err := s.FileSvc.PutForTenant(stream.Context(), tenantID, key, contentType, &buf)
	if err != nil {
		return err
	}
	return stream.SendAndClose(&platformv1.PutFileResponse{Key: key, BytesWritten: n})
}

func (s *Server) GetFileURL(ctx context.Context, req *platformv1.GetFileURLRequest) (*platformv1.GetFileURLResponse, error) {
	if s.FileSvc == nil {
		return nil, status.Error(codes.Unavailable, "file storage not configured")
	}
	u, err := s.FileSvc.SignedURLForTenant(ctx, req.TenantId, req.Key, time.Duration(req.TtlSeconds)*time.Second)
	if err != nil {
		return nil, err
	}
	return &platformv1.GetFileURLResponse{Url: u}, nil
}

func (s *Server) DeleteFile(ctx context.Context, req *platformv1.DeleteFileRequest) (*platformv1.DeleteFileResponse, error) {
	if s.FileSvc == nil {
		return nil, status.Error(codes.Unavailable, "file storage not configured")
	}
	deleted, err := s.FileSvc.DeleteForTenant(ctx, req.TenantId, req.Key)
	if err != nil {
		return nil, err
	}
	return &platformv1.DeleteFileResponse{Deleted: deleted}, nil
}
