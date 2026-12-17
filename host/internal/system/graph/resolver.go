package graph

import (
	"context"

	"github.com/project-baseplate/baseplate/host/internal/system/graph/model"
)

type Backend interface {
	ReadyModules(ctx context.Context) ([]*model.ReadyModule, error)
	GraphQLDocs(ctx context.Context) ([]*model.GraphQLModuleDoc, error)
	Settings(ctx context.Context, namespace string) (string, error)
	UpdateSettings(ctx context.Context, namespace string, data string) (bool, error)
	Modules(ctx context.Context) ([]*model.ModuleView, error)
	ToggleModule(ctx context.Context, id string, enabled bool) (bool, error)
	AuthPolicy(ctx context.Context) (*model.AuthPolicy, error)
	UpdateAuthPolicy(ctx context.Context, input model.AuthPolicyInput) (bool, error)
	AuthProviders(ctx context.Context) ([]*model.AuthProvider, error)
	CreateAuthProvider(ctx context.Context, input model.AuthProviderInput) (*model.AuthProvider, error)
	UpdateAuthProvider(ctx context.Context, id string, input model.AuthProviderInput) (bool, error)
	DeleteAuthProvider(ctx context.Context, id string) (bool, error)
	Permissions(ctx context.Context) ([]*model.PermissionView, error)
	Roles(ctx context.Context) ([]*model.RoleRecord, error)
	CreateRole(ctx context.Context, input model.RoleInput) (*model.RoleRecord, error)
	UpdateRole(ctx context.Context, id string, input model.RoleInput) (bool, error)
	DeleteRole(ctx context.Context, id string) (bool, error)
	Users(ctx context.Context) ([]*model.UserAccessView, error)
	CreateUser(ctx context.Context, input model.CreateUserInput) (*model.UserAccessView, error)
	UpdateUser(ctx context.Context, id string, input model.UpdateUserInput) (*model.UserAccessView, error)
	DeleteUser(ctx context.Context, id string) (bool, error)
	SetUserRoles(ctx context.Context, userID string, roleIDs []string) (bool, error)
	Webhooks(ctx context.Context) ([]*model.WebhookEndpoint, error)
	CreateWebhook(ctx context.Context, input model.WebhookInput) (*model.WebhookEndpoint, error)
	UpdateWebhook(ctx context.Context, id string, input model.WebhookInput) (bool, error)
	DeleteWebhook(ctx context.Context, id string) (bool, error)
	AuditLogs(ctx context.Context, table *string) ([]*model.AuditLogEntry, error)
	AuditLogsPage(ctx context.Context, table *string, operation *string, search *string, from *string, to *string, limit *int, beforeID *string) (*model.AuditLogPage, error)
	JobsStatus(ctx context.Context) (*model.JobsStatusResponse, error)
	SystemLogs(ctx context.Context, category *string, level *string, service *string, search *string, traceID *string, limit *int) ([]*model.SystemLogEntry, error)
	SystemLogsPage(ctx context.Context, category *string, level *string, service *string, search *string, traceID *string, limit *int, beforeTs *string, beforeID *string) (*model.SystemLogPage, error)
	LogArchives(ctx context.Context, limit *int) ([]*model.LogArchiveEntry, error)
	TriggerLogMaintenance(ctx context.Context) (*model.LogMaintenanceSummary, error)
	ScheduledTasks(ctx context.Context) ([]*model.ScheduledTask, error)
	TaskRuns(ctx context.Context, taskID *string, limit *int) ([]*model.TaskRunView, error)
	UpsertScheduledTask(ctx context.Context, input model.ScheduledTaskInput) (*model.ScheduledTask, error)
	ToggleScheduledTask(ctx context.Context, id string, enabled bool) (*model.ScheduledTask, error)
	DeleteScheduledTask(ctx context.Context, id string) (bool, error)
	RunScheduledTaskNow(ctx context.Context, id string) (*model.TaskRunView, error)
	MyNotifications(ctx context.Context, filter *string, limit *int) ([]*model.NotificationEntry, error)
	UnreadNotificationCount(ctx context.Context) (int, error)
	MarkNotificationRead(ctx context.Context, id string, isRead bool) (bool, error)
	ToggleNotificationStar(ctx context.Context, id string) (bool, error)
	MarkAllNotificationsRead(ctx context.Context) (int, error)
	DeleteNotification(ctx context.Context, id string) (bool, error)
	ReleaseHistory(ctx context.Context, targetKind *string, targetID *string, limit *int) ([]*model.ReleaseRecordView, error)
	RecordRelease(ctx context.Context, input model.ReleaseRecordInput) (*model.ReleaseRecordView, error)
	RollbackRelease(ctx context.Context, id string) (*model.ReleaseRecordView, error)
	Connectors(ctx context.Context) ([]*model.ConnectorView, error)
	Connections(ctx context.Context) ([]*model.ConnectionView, error)
	SaveConnection(ctx context.Context, input model.ConnectionInput) (*model.ConnectionView, error)
	DeleteConnection(ctx context.Context, id string) (bool, error)
	TestConnection(ctx context.Context, connectorID string, settingsJSON string) (*model.ConnectionTestResult, error)
}

type Resolver struct {
	Backend Backend
}
