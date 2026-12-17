import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  type FormFieldset,
} from "@platform/ui";
import { Archive } from "@phosphor-icons/react";
import { SettingsFormPage } from "../components/SettingsFormPage";
import {
  fetchSettingsNamespace,
  saveSettingsNamespace,
  systemGraphQL,
  type LoggingSettingsData,
  type LogMaintenanceSummary,
  type LogRouteRule,
} from "../api";

const LOG_CATEGORIES = [
  { id: "security", label: "Security & Auth" },
  { id: "audit", label: "Audit Trail" },
  { id: "app", label: "Host & Lifecycle" },
  { id: "http", label: "HTTP Access" },
  { id: "graphql", label: "GraphQL Operations" },
  { id: "job", label: "Background Jobs" },
  { id: "module", label: "Module Subprocesses" },
] as const;

interface LoggingFormValues {
  format: "json" | "logfmt";
  timestampFormat: "rfc3339_nano" | "rfc3339" | "unix_ms";
  includeCaller: "off" | "errors_only" | "always";
  includeStack: "off" | "errors_only" | "fatal_only";
  includeHttpContext: boolean;
  redactKeysText: string;
  redactPatternsText: string;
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
  routes: Record<string, LogRouteRule>;
}

function toFormValues(d: LoggingSettingsData): LoggingFormValues {
  return {
    format: d.format ?? "json",
    timestampFormat: d.timestampFormat ?? "rfc3339_nano",
    includeCaller: d.includeCaller ?? "errors_only",
    includeStack: d.includeStack ?? "errors_only",
    includeHttpContext: d.includeHttpContext ?? true,
    redactKeysText: (d.redactKeys ?? []).join(", "),
    redactPatternsText: (d.redactPatterns ?? []).join("\n"),
    consoleMinLevel: d.consoleMinLevel ?? "INFO",
    dbBatchSize: d.dbBatchSize ?? 100,
    dbFlushIntervalMs: d.dbFlushIntervalMs ?? 500,
    dbPartitionCadence: d.dbPartitionCadence ?? "monthly",
    localDir: d.localDir ?? "./dist/logs",
    maxFileSizeMb: d.maxFileSizeMb ?? 50,
    rotationInterval: d.rotationInterval ?? "daily",
    maxHotFiles: d.maxHotFiles ?? 14,
    compression: d.compression ?? "gzip",
    compressAfterHours: d.compressAfterHours ?? 0,
    stashEnabled: d.stashEnabled ?? true,
    stashAfterDays: d.stashAfterDays ?? 7,
    stashDestination: d.stashDestination ?? "local_archive",
    stashUri: d.stashUri ?? "./dist/logs/archive",
    deleteLocalAfterStash: d.deleteLocalAfterStash ?? true,
    exportDbBeforeDrop: d.exportDbBeforeDrop ?? true,
    dbRetentionDays: d.dbRetentionDays ?? 30,
    coldRetentionDays: d.coldRetentionDays ?? 365,
    routes: d.routes ?? {},
  };
}

function splitTrimmed(raw: string, sep: string): string[] {
  return raw
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}

function fromFormValues(v: LoggingFormValues): Record<string, unknown> {
  return {
    format: v.format,
    timestampFormat: v.timestampFormat,
    includeCaller: v.includeCaller,
    includeStack: v.includeStack,
    includeHttpContext: v.includeHttpContext,
    redactKeys: splitTrimmed(v.redactKeysText, ","),
    redactPatterns: splitTrimmed(v.redactPatternsText, "\n"),
    consoleMinLevel: v.consoleMinLevel,
    dbBatchSize: Number(v.dbBatchSize),
    dbFlushIntervalMs: Number(v.dbFlushIntervalMs),
    dbPartitionCadence: v.dbPartitionCadence,
    localDir: v.localDir,
    maxFileSizeMb: Number(v.maxFileSizeMb),
    rotationInterval: v.rotationInterval,
    maxHotFiles: Number(v.maxHotFiles),
    compression: v.compression,
    compressAfterHours: Number(v.compressAfterHours),
    stashEnabled: v.stashEnabled,
    stashAfterDays: Number(v.stashAfterDays),
    stashDestination: v.stashDestination,
    stashUri: v.stashUri,
    deleteLocalAfterStash: v.deleteLocalAfterStash,
    exportDbBeforeDrop: v.exportDbBeforeDrop,
    dbRetentionDays: Number(v.dbRetentionDays),
    coldRetentionDays: Number(v.coldRetentionDays),
    routes: v.routes,
  };
}

const DEST_OPTIONS = [
  { label: "PostgreSQL + File", value: "both" },
  { label: "PostgreSQL Only", value: "db" },
  { label: "Local File Only", value: "file" },
  { label: "Drop (Disabled)", value: "drop" },
];

const LEVEL_OPTIONS = [
  { label: "TRACE", value: "TRACE" },
  { label: "DEBUG", value: "DEBUG" },
  { label: "INFO", value: "INFO" },
  { label: "WARN", value: "WARN" },
  { label: "ERROR", value: "ERROR" },
  { label: "FATAL", value: "FATAL" },
];

function RoutingMatrixControl({
  value,
  onChange,
}: {
  value: Record<string, LogRouteRule>;
  onChange: (next: Record<string, LogRouteRule>) => void;
}) {
  const routes = value ?? {};
  const updateRule = (cat: string, patch: Partial<LogRouteRule>) => {
    const current = routes[cat] ?? { destination: "both", minLevel: "INFO" };
    onChange({
      ...routes,
      [cat]: { ...current, ...patch },
    });
  };

  return (
    <div className="divide-y divide-border/70 rounded-lg border border-border bg-card">
      {LOG_CATEGORIES.map((cat) => {
        const rule = routes[cat.id] ?? { destination: "both", minLevel: "INFO" };
        return (
          <div
            key={cat.id}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <span className="font-medium text-foreground">{cat.label}</span>
              <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                {cat.id}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={rule.destination}
                onValueChange={(dest) =>
                  updateRule(cat.id, {
                    destination: dest as LogRouteRule["destination"],
                  })
                }
              >
                <SelectTrigger className="h-7 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEST_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={rule.minLevel}
                onValueChange={(lvl) =>
                  updateRule(cat.id, {
                    minLevel: lvl as LogRouteRule["minLevel"],
                  })
                }
              >
                <SelectTrigger className="h-7 w-24 text-xs font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEVEL_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const FIELDSETS: FormFieldset<LoggingFormValues>[] = [
  {
    id: "structure",
    title: "Log Structure & Redaction",
    description:
      "Configure canonical log envelope format, metadata fields, and automatic PII/secret masking.",
    fields: [
      {
        name: "format",
        label: "Serialization Format",
        type: "select",
        options: [
          { label: "JSON Lines (.jsonl)", value: "json" },
          { label: "Logfmt (.log)", value: "logfmt" },
        ],
      },
      {
        name: "timestampFormat",
        label: "Timestamp Precision",
        type: "select",
        options: [
          { label: "RFC3339 Nano (UTC)", value: "rfc3339_nano" },
          { label: "RFC3339 (Seconds)", value: "rfc3339" },
          { label: "Unix Milliseconds", value: "unix_ms" },
        ],
      },
      {
        name: "includeCaller",
        label: "Include Source Location (file:line)",
        type: "select",
        options: [
          { label: "Errors & Fatal Only", value: "errors_only" },
          { label: "Always", value: "always" },
          { label: "Off", value: "off" },
        ],
      },
      {
        name: "includeStack",
        label: "Include Stack Trace",
        type: "select",
        options: [
          { label: "Errors & Fatal Only", value: "errors_only" },
          { label: "Fatal Only", value: "fatal_only" },
          { label: "Off", value: "off" },
        ],
      },
      {
        name: "includeHttpContext",
        label: "Include HTTP & Client Context",
        type: "switch",
        description: "Attach method, path, status, latency, and client IP.",
      },
      {
        name: "redactKeysText",
        label: "Redacted Attribute Keys",
        type: "text",
        description: "Comma-separated attribute keys replaced with [REDACTED].",
      },
      {
        name: "redactPatternsText",
        label: "Redacted Regex Patterns",
        type: "textarea",
        description: "One regular expression per line scrubbed from messages.",
      },
    ],
  },
  {
    id: "routing",
    title: "Storage Routing (Database vs. Disk)",
    description:
      "Control which log categories are stored in PostgreSQL directly versus rotating local files.",
    fields: [
      {
        name: "routes",
        label: "Category Routing Matrix",
        type: "custom",
        render: ({ value, onChange }) => (
          <RoutingMatrixControl
            value={(value as Record<string, LogRouteRule>) ?? {}}
            onChange={(next) => onChange(next)}
          />
        ),
      },
      {
        name: "consoleMinLevel",
        label: "Console (stderr) Minimum Level",
        type: "select",
        options: LEVEL_OPTIONS,
      },
      {
        name: "dbBatchSize",
        label: "DB Batch Size",
        type: "number",
        description: "Records buffered before CopyFrom flush to PostgreSQL.",
      },
      {
        name: "dbFlushIntervalMs",
        label: "DB Flush Interval (ms)",
        type: "number",
      },
      {
        name: "dbPartitionCadence",
        label: "DB Partition Cadence",
        type: "select",
        options: [
          { label: "Monthly Partitions", value: "monthly" },
          { label: "Daily Partitions", value: "daily" },
        ],
      },
    ],
  },
  {
    id: "division",
    title: "Log Division & Compression",
    description:
      "Define when active log files divide into segments and when rotated segments are compressed.",
    fields: [
      {
        name: "localDir",
        label: "Hot Local Logs Directory",
        type: "text",
      },
      {
        name: "maxFileSizeMb",
        label: "Max File Size Before Division (MB)",
        type: "number",
      },
      {
        name: "rotationInterval",
        label: "Time-Based Division Interval",
        type: "select",
        options: [
          { label: "Hourly", value: "hourly" },
          { label: "Daily (UTC Midnight)", value: "daily" },
          { label: "Weekly", value: "weekly" },
        ],
      },
      {
        name: "maxHotFiles",
        label: "Max Hot Rotated Files per Category",
        type: "number",
      },
      {
        name: "compression",
        label: "Compression Format",
        type: "select",
        options: [
          { label: "Gzip (.gz)", value: "gzip" },
          { label: "None (Uncompressed)", value: "none" },
        ],
      },
      {
        name: "compressAfterHours",
        label: "Compress Delay (Hours)",
        type: "number",
        description: "0 compresses immediately when a log segment divides.",
      },
    ],
  },
  {
    id: "stashing",
    title: "Cold Stashing & Retention",
    description:
      "Automatically stash compressed logs to cold storage and prune expired records.",
    fields: [
      {
        name: "stashEnabled",
        label: "Enable Automatic Cold Stashing",
        type: "switch",
      },
      {
        name: "stashAfterDays",
        label: "Stash After (Days)",
        type: "number",
        description: "Move rotated files to cold storage after N days.",
      },
      {
        name: "stashDestination",
        label: "Stash Destination Driver",
        type: "select",
        options: [
          { label: "Local Archive Folder", value: "local_archive" },
          { label: "Amazon S3 (s3://)", value: "s3" },
          { label: "Google Cloud Storage (gs://)", value: "gcs" },
          { label: "Azure Blob (azblob://)", value: "azblob" },
        ],
      },
      {
        name: "stashUri",
        label: "Stash Destination Path / Bucket URI",
        type: "text",
      },
      {
        name: "deleteLocalAfterStash",
        label: "Delete Local Segment After Verified Stash",
        type: "switch",
      },
      {
        name: "exportDbBeforeDrop",
        label: "Export DB Logs Before Retention Drop",
        type: "switch",
      },
      {
        name: "dbRetentionDays",
        label: "Hot DB Retention (Days)",
        type: "number",
      },
      {
        name: "coldRetentionDays",
        label: "Cold Archive Retention (Days)",
        type: "number",
      },
    ],
  },
];

export function LogManagementPage() {
  const qc = useQueryClient();
  const maintenanceMutation = useMutation({
    mutationFn: () =>
      systemGraphQL<{ triggerLogMaintenance: LogMaintenanceSummary }>(
        `mutation TriggerLogMaintenance {
          triggerLogMaintenance {
            compressed
            stashed
            purgedDb
            purgedCold
          }
        }`,
      ),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["system", "logs"] });
      void qc.invalidateQueries({ queryKey: ["settings-logging"] });
      const s = res.triggerLogMaintenance;
      toast.success("Log maintenance completed", {
        description: `Compressed ${s.compressed}, stashed ${s.stashed}, purged ${s.purgedDb} DB / ${s.purgedCold} cold.`,
      });
    },
    onError: (err) => {
      toast.error("Log maintenance failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    },
  });

  return (
    <SettingsFormPage<LoggingFormValues>
      title="Log Management"
      description="Configure log structure, DB vs. file routing, rotation, compression, and cold stashing"
      queryKey="settings-logging"
      load={async () => {
        const raw = await fetchSettingsNamespace<LoggingSettingsData>("logging");
        return toFormValues(raw);
      }}
      transformSave={fromFormValues}
      save={(payload) => saveSettingsNamespace("logging", payload)}
      writePermission="platform.logs.manage"
      buildFieldsets={() => FIELDSETS}
      extraActions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={maintenanceMutation.isPending}
          onClick={() => maintenanceMutation.mutate()}
          className="gap-1.5 cursor-pointer"
        >
          <Archive className="size-3.5" />
          <span>
            {maintenanceMutation.isPending ? "Running..." : "Stash & Prune Now"}
          </span>
        </Button>
      }
    />
  );
}
