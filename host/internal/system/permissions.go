package system

import "github.com/project-baseplate/baseplate/host/internal/authz"

// PlatformPermissions defines the built-in platform permissions synced on host startup.
var PlatformPermissions = []authz.PermissionSpec{
	{Key: "system.config.read", Module: "platform", Description: "View system configuration and runtime status"},
	{Key: "system.config.write", Module: "platform", Description: "Update mutable system configuration"},
	{Key: "system.modules.manage", Module: "platform", Description: "Enable or disable installed platform modules"},
	{Key: "system.updates.read", Module: "platform", Description: "View platform, module, and plugin versions, release notes, and update history"},
	{Key: "system.updates.manage", Module: "platform", Description: "Upload, apply, and roll back platform, module, and plugin updates"},
	{Key: "system.runtime.restart", Module: "platform", Description: "Restart the application host process"},

	{Key: "auth.policies.read", Module: "platform", Description: "View authentication and session policies"},
	{Key: "auth.policies.write", Module: "platform", Description: "Update authentication and session policies"},
	{Key: "auth.providers.read", Module: "platform", Description: "View configured SSO and OAuth identity providers"},
	{Key: "auth.providers.write", Module: "platform", Description: "Create, update, or remove identity providers"},
	{Key: "auth.roles.read", Module: "platform", Description: "View roles, permissions, and user role assignments"},
	{Key: "auth.roles.write", Module: "platform", Description: "Create, edit, or delete roles and assign user roles"},

	{Key: "platform.notifications.manage", Module: "platform", Description: "Configure SMTP and notification channels"},
	{Key: "platform.webhooks.manage", Module: "platform", Description: "Manage outbound webhook endpoints and secrets"},
	{Key: "platform.connections.read", Module: "platform", Description: "View configured external service connectors and capabilities"},
	{Key: "platform.connections.manage", Module: "platform", Description: "Create, test, update, and remove service connections"},
	{Key: "platform.files.manage", Module: "platform", Description: "Configure file storage limits and allowed MIME types"},
	{Key: "platform.reporting.manage", Module: "platform", Description: "Configure reporting defaults and export retention"},

	{Key: "platform.audit.read", Module: "platform", Description: "View tamper-evident platform audit logs"},
	{Key: "platform.jobs.read", Module: "platform", Description: "View background job and outbox queue status"},
	{Key: "platform.logs.read", Module: "platform", Description: "View system logs, live tail, and stashed log archives"},
	{Key: "platform.logs.manage", Module: "platform", Description: "Configure log structure, routing, rotation, compression, and stashing"},
	{Key: "platform.scheduler.read", Module: "platform", Description: "View native OS scheduled tasks and execution history"},
	{Key: "platform.scheduler.manage", Module: "platform", Description: "Create, update, toggle, delete, and manually run native OS scheduled tasks"},
}
