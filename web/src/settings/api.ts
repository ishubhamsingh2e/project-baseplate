import { executeGraphQL } from "@platform/web-sdk";

export async function systemGraphQL<TData = unknown>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<TData> {
  return executeGraphQL<TData>("system", query, variables);
}

export async function fetchSettingsNamespace<T>(namespace: string): Promise<T> {
  const data = await systemGraphQL<{ settings: string }>(
    `query SystemSettings($namespace: String!) {
      settings(namespace: $namespace)
    }`,
    { namespace },
  );
  return JSON.parse(data.settings) as T;
}

export async function saveSettingsNamespace(
  namespace: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const data = await systemGraphQL<{ updateSettings: boolean }>(
    `mutation UpdateSystemSettings($namespace: String!, $data: String!) {
      updateSettings(namespace: $namespace, data: $data)
    }`,
    { namespace, data: JSON.stringify(payload) },
  );
  return data.updateSettings;
}

export interface AuthPolicy {
  minPasswordLength: number;
  minPasswordLengthMfa: number;
  passwordExpiryDays: number;
  requireMfa: boolean;
  sessionIdleMinutes: number;
  sessionMaxHours: number;
  allowSelfSignup: boolean;
}

export interface AuthProvider {
  id: string;
  kind: string;
  name: string;
  issuerUrl: string;
  clientId: string;
  clientSecret?: string;
  enabled: boolean;
}

export interface PermissionSpec {
  key: string;
  module: string;
  description: string;
}

export interface RoleRecord {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}

export interface UserAccessView {
  id: string;
  email: string;
  userType: string;
  isSuperAdmin: boolean;
  isActive: boolean;
  roleIds: string[];
}

export interface ModuleView {
  id: string;
  name: string;
  version: string;
  state: string;
  enabled: boolean;
  pid: number;
  running: boolean;
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  secret?: string;
  events: string[];
  enabled: boolean;
  failureCount: number;
}

export interface AuditLogEntry {
  id: string;
  currentHash: string;
  tableName: string;
  operation: string;
  recordId: string;
  actorId: string;
  createdAt: string;
}

export interface AuditLogPage {
  items: AuditLogEntry[];
  totalCount: number;
  hasMore: boolean;
  nextBeforeId: string | null;
}

export interface JobsStatusResponse {
  pendingCount: number;
  recent: {
    id: string;
    dispatchType: string;
    kind: string;
    dispatchedAt: string | null;
    createdAt: string;
  }[];
}

export interface LogRouteRule {
  destination: "both" | "db" | "file" | "drop";
  minLevel: "TRACE" | "DEBUG" | "INFO" | "WARN" | "ERROR" | "FATAL";
}

export interface LoggingSettingsData {
  format: "json" | "logfmt";
  timestampFormat: "rfc3339_nano" | "rfc3339" | "unix_ms";
  includeCaller: "off" | "errors_only" | "always";
  includeStack: "off" | "errors_only" | "fatal_only";
  includeHttpContext: boolean;
  staticTags: Record<string, string>;
  redactKeys: string[];
  redactPatterns: string[];
  routes: Record<string, LogRouteRule>;
  consoleMinLevel: string;
  dbBatchSize: number;
  dbFlushIntervalMs: number;
  dbPartitionCadence: "daily" | "monthly";
  localDir: string;
  maxFileSizeMb: number;
  rotationInterval: "hourly" | "daily" | "weekly";
  maxHotFiles: number;
  compression: "gzip" | "none";
  compressAfterHours: number;
  stashEnabled: boolean;
  stashAfterDays: number;
  stashDestination: "local_archive" | "s3" | "gcs" | "azblob";
  stashUri: string;
  deleteLocalAfterStash: boolean;
  exportDbBeforeDrop: boolean;
  dbRetentionDays: number;
  coldRetentionDays: number;
}

export interface SystemLogEntry {
  id: string;
  ts: string;
  level: string;
  category: string;
  service: string;
  pid: number;
  message: string;
  traceId: string;
  requestId: string;
  tenantId: string;
  userId: string;
  clientIp: string;
  httpMethod: string;
  httpPath: string;
  httpStatus: number;
  latencyMs: number;
  errorKind: string;
  errorMessage: string;
  stackTrace: string;
  attrsJson: string;
}

export interface SystemLogPage {
  items: SystemLogEntry[];
  totalCount: number;
  hasMore: boolean;
  nextBeforeTs: string | null;
  nextBeforeId: string | null;
}

export interface LogArchiveEntry {
  id: string;
  category: string;
  source: string;
  startTs: string;
  endTs: string;
  recordCount: number;
  sizeBytes: number;
  compression: string;
  sha256: string;
  storageUri: string;
  createdAt: string;
}

export interface LogMaintenanceSummary {
  compressed: number;
  stashed: number;
  purgedDb: number;
  purgedCold: number;
}

export interface ScheduledTaskOSStatus {
  backend: string;
  installed: boolean;
  active: boolean;
  unitPath: string;
  detail: string;
}

export interface ScheduledTask {
  id: string;
  name: string;
  taskKind: "log_maintenance" | "db_backup" | "files_backup" | "health_sweep";
  schedule: string;
  enabled: boolean;
  argsJson: string;
  lastRunAt: string | null;
  lastStatus: string;
  lastError: string;
  osStatus: ScheduledTaskOSStatus;
}

export interface TaskRunView {
  id: string;
  taskId: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  exitCode: number;
  output: string;
  triggeredBy: string;
}

export interface ReleaseRecordView {
  id: string;
  targetKind: "platform" | "module" | "plugin";
  targetId: string;
  version: string;
  previousVersion: string;
  sha256: string;
  releaseNotes: string;
  status: "staged" | "active" | "failed" | "rolled_back" | "superseded";
  errorMsg: string;
  installedBy: string;
  installedAt: string;
  rolledBackAt: string | null;
}

export interface ConnectorView {
  id: string;
  name: string;
  version: string;
  source: "builtin" | "plugin";
  provides: string[];
  settingsSchemaJson: string;
}

export interface ConnectionView {
  id: string;
  connectorId: string;
  capability: string;
  name: string;
  region: string;
  settingsJson: string;
  isDefault: boolean;
  fallbackConnectionId: string;
  enabled: boolean;
  createdAt: string;
}
