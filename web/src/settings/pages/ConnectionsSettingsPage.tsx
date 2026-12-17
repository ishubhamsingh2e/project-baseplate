import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppIcon,
  Badge,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  toast,
  type ColumnDef,
  type FilterDefinition,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import { CheckCircle, PlusCircle, Trash } from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import {
  systemGraphQL,
  type ConnectionView,
  type ConnectorView,
} from "../api";

interface SchemaProperty {
  type?: string;
  title?: string;
  format?: string;
  default?: string | number;
  placeholder?: string;
}

interface ParsedSchema {
  required?: string[];
  properties?: Record<string, SchemaProperty>;
}

const EMPTY_CONNECTORS: ConnectorView[] = [];
const EMPTY_CONNECTIONS: ConnectionView[] = [];

const CONNECTION_FILTERS: FilterDefinition[] = [
  {
    id: "capability",
    type: "select",
    label: "Capability",
    options: [
      { label: "Storage", value: "storage" },
      { label: "Email", value: "email" },
      { label: "Messaging", value: "messaging" },
    ],
  },
  {
    id: "enabled",
    type: "boolean",
    label: "Enabled",
    trueLabel: "Enabled only",
  },
];

function parseSchema(raw: string): ParsedSchema {
  try {
    return JSON.parse(raw) as ParsedSchema;
  } catch {
    return {};
  }
}

interface EditingConnectionState {
  id?: string;
  connectorId: string;
  capability: string;
  name: string;
  region: string;
  settings: Record<string, string>;
  isDefault: boolean;
  fallbackConnectionId: string;
  enabled: boolean;
}

function buildConnectionColumns({
  canManage,
  onToggleEnabled,
  onDelete,
}: {
  canManage: boolean;
  onToggleEnabled: (row: ConnectionView, checked: boolean) => void;
  onDelete: (id: string) => void;
}): ColumnDef<ConnectionView>[] {
  return [
    {
      accessorKey: "enabled",
      header: "Enabled",
      size: 64,
      meta: { className: "w-px" },
      cell: ({ row }) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Switch
            checked={row.original.enabled}
            disabled={!canManage}
            onCheckedChange={(checked) =>
              onToggleEnabled(row.original, checked)
            }
          />
        </div>
      ),
    },
    {
      accessorKey: "name",
      header: "Connection",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            {row.original.name}
          </span>
          {row.original.isDefault && (
            <Badge variant="default" className="text-[10px]">
              Default
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "capability",
      header: "Capability",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.capability}
        </Badge>
      ),
    },
    {
      accessorKey: "connectorId",
      header: "Connector",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.connectorId}
        </span>
      ),
    },
    ...(canManage
      ? [
          {
            id: "actions",
            header: "",
            cell: ({ row }: { row: { original: ConnectionView } }) => (
              <div
                className="flex justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  title="Delete Connection"
                  onClick={() => onDelete(row.original.id)}
                >
                  <AppIcon icon={Trash} size="sm" color="danger" />
                </Button>
              </div>
            ),
          } satisfies ColumnDef<ConnectionView>,
        ]
      : []),
  ];
}

function ConnectionSidePanel({
  editing,
  setEditing,
  canManage,
  connectors,
  activeSchema,
  requiredKeys,
  fallbackOptions,
  isTesting,
  isSaving,
  onTest,
  onSave,
}: {
  editing: EditingConnectionState | null;
  setEditing: React.Dispatch<React.SetStateAction<EditingConnectionState | null>>;
  canManage: boolean;
  connectors: ConnectorView[];
  activeSchema: ParsedSchema;
  requiredKeys: Set<string>;
  fallbackOptions: ConnectionView[];
  isTesting: boolean;
  isSaving: boolean;
  onTest: () => void;
  onSave: () => void;
}) {
  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={() => setEditing(null)}>
        <DockedSidePanelTitle>
          {editing?.id ? editing.name : "New Service Connection"}
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          Credentials are encrypted at rest with AES-256-GCM
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4 space-y-4 text-xs">
        {editing && (
          <>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Connector</Label>
              <Select
                value={editing.connectorId}
                disabled={!canManage}
                onValueChange={(value) => {
                  if (!value) return;
                  const next = connectors.find((c) => c.id === value);
                  if (!next) return;
                  const schema = parseSchema(next.settingsSchemaJson);
                  const defaults: Record<string, string> = {};
                  for (const [k, prop] of Object.entries(
                    schema.properties ?? {},
                  )) {
                    if (prop.default !== undefined) {
                      defaults[k] = String(prop.default);
                    }
                  }
                  setEditing({
                    ...editing,
                    connectorId: next.id,
                    capability: next.provides[0] ?? editing.capability,
                    name: editing.id ? editing.name : next.name,
                    settings: defaults,
                  });
                }}
              >
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {connectors.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.provides.join(", ")})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Display Name</Label>
              <Input
                value={editing.name}
                disabled={!canManage}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                className="h-8 text-xs"
              />
            </div>

            {Object.entries(activeSchema.properties ?? {}).map(([key, prop]) => (
              <div key={key} className="space-y-1.5">
                <Label className="text-xs font-medium">
                  {prop.title || key}
                  {activeSchema.required && requiredKeys.has(key) && (
                    <span className="ml-0.5 text-destructive">*</span>
                  )}
                </Label>
                <Input
                  type={
                    prop.format === "password"
                      ? "password"
                      : prop.type === "number"
                        ? "number"
                        : "text"
                  }
                  value={editing.settings[key] ?? ""}
                  placeholder={prop.placeholder}
                  disabled={!canManage}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      settings: {
                        ...editing.settings,
                        [key]: e.target.value,
                      },
                    })
                  }
                  className="h-8 font-mono text-xs"
                />
              </div>
            ))}

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Fallback Connection (Optional)
              </Label>
              <Select
                value={editing.fallbackConnectionId || "__none__"}
                disabled={!canManage}
                onValueChange={(value) =>
                  setEditing({
                    ...editing,
                    fallbackConnectionId:
                      !value || value === "__none__" ? "" : value,
                  })
                }
              >
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">
                    None (Use built-in host default)
                  </SelectItem>
                  {fallbackOptions.map((fb) => (
                    <SelectItem key={fb.id} value={fb.id}>
                      {fb.name} ({fb.connectorId})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Label className="text-xs font-medium">
                Default for {editing.capability}
              </Label>
              <Switch
                checked={editing.isDefault}
                disabled={!canManage}
                onCheckedChange={(checked) =>
                  setEditing({ ...editing, isDefault: checked })
                }
              />
            </div>

            {canManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isTesting}
                  onClick={onTest}
                  className="gap-1.5"
                >
                  <AppIcon icon={CheckCircle} size="sm" color="muted" />
                  <span>{isTesting ? "Testing..." : "Test"}</span>
                </Button>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSaving}
                    onClick={onSave}
                  >
                    {isSaving ? "Saving..." : "Save"}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}

function useConnectionsController() {
  const canManage = useCan("platform.connections.manage");
  const qc = useQueryClient();
  const [editing, setEditing] = React.useState<EditingConnectionState | null>(
    null,
  );

  const connectorsQuery = useQuery({
    queryKey: ["system", "connectors"],
    queryFn: async () => {
      const res = await systemGraphQL<{ connectors: ConnectorView[] }>(
        `query Connectors {
          connectors {
            id
            name
            version
            source
            provides
            settingsSchemaJson
          }
        }`,
      );
      return res.connectors;
    },
  });

  const connectionsQuery = useQuery({
    queryKey: ["system", "connections"],
    queryFn: async () => {
      const res = await systemGraphQL<{ connections: ConnectionView[] }>(
        `query Connections {
          connections {
            id
            connectorId
            capability
            name
            region
            settingsJson
            isDefault
            fallbackConnectionId
            enabled
            createdAt
          }
        }`,
      );
      return res.connections;
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error("No connection selected");
      return systemGraphQL<{ saveConnection: ConnectionView }>(
        `mutation SaveConnection($input: ConnectionInput!) {
          saveConnection(input: $input) { id }
        }`,
        {
          input: {
            id: editing.id ?? null,
            connectorId: editing.connectorId,
            capability: editing.capability,
            name: editing.name.trim() || editing.connectorId,
            region: editing.region.trim() || null,
            settingsJson: JSON.stringify(editing.settings),
            isDefault: editing.isDefault,
            fallbackConnectionId: editing.fallbackConnectionId || null,
            enabled: editing.enabled,
          },
        },
      );
    },
    onSuccess: () => {
      toast.success("Connection saved");
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ["system", "connections"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to save connection",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL<{ deleteConnection: boolean }>(
        `mutation DeleteConnection($id: ID!) { deleteConnection(id: $id) }`,
        { id },
      ),
    onSuccess: () => {
      toast.success("Connection removed");
      void qc.invalidateQueries({ queryKey: ["system", "connections"] });
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      if (!editing) throw new Error("No connection selected");
      const res = await systemGraphQL<{
        testConnection: { ok: boolean; message: string };
      }>(
        `mutation TestConnection($connectorId: ID!, $settingsJson: String!) {
          testConnection(connectorId: $connectorId, settingsJson: $settingsJson) {
            ok
            message
          }
        }`,
        {
          connectorId: editing.connectorId,
          settingsJson: JSON.stringify(editing.settings),
        },
      );
      return res.testConnection;
    },
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(res.message || "Connection verified");
      } else {
        toast.error(res.message || "Connection test failed");
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Test failed");
    },
  });

  const connectors = connectorsQuery.data ?? EMPTY_CONNECTORS;
  const connections = connectionsQuery.data ?? EMPTY_CONNECTIONS;

  const activeConnector = React.useMemo(
    () => connectors.find((c) => c.id === editing?.connectorId),
    [connectors, editing?.connectorId],
  );
  const activeSchema = React.useMemo(
    () =>
      activeConnector ? parseSchema(activeConnector.settingsSchemaJson) : {},
    [activeConnector],
  );
  const requiredKeys = React.useMemo(
    () => new Set(activeSchema.required ?? []),
    [activeSchema.required],
  );

  const openNew = () => {
    const first = connectors[0];
    if (!first) return;
    const schema = parseSchema(first.settingsSchemaJson);
    const defaults: Record<string, string> = {};
    for (const [k, prop] of Object.entries(schema.properties ?? {})) {
      if (prop.default !== undefined) defaults[k] = String(prop.default);
    }
    setEditing({
      connectorId: first.id,
      capability: first.provides[0] ?? "storage",
      name: first.name,
      region: "",
      settings: defaults,
      isDefault: true,
      fallbackConnectionId: "",
      enabled: true,
    });
  };

  const openRow = (row: ConnectionView) => {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(row.settingsJson) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    const strSettings: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      strSettings[k] = v == null ? "" : String(v);
    }
    setEditing({
      id: row.id,
      connectorId: row.connectorId,
      capability: row.capability,
      name: row.name,
      region: row.region,
      settings: strSettings,
      isDefault: row.isDefault,
      fallbackConnectionId: row.fallbackConnectionId,
      enabled: row.enabled,
    });
  };

  const handleToggleEnabled = (row: ConnectionView, checked: boolean) => {
    void systemGraphQL(
      `mutation SaveConnection($input: ConnectionInput!) {
        saveConnection(input: $input) { id }
      }`,
      {
        input: {
          id: row.id,
          connectorId: row.connectorId,
          capability: row.capability,
          name: row.name,
          region: row.region || null,
          settingsJson: row.settingsJson,
          isDefault: row.isDefault,
          fallbackConnectionId: row.fallbackConnectionId || null,
          enabled: checked,
        },
      },
    ).then(() => qc.invalidateQueries({ queryKey: ["system", "connections"] }));
  };

  return {
    canManage,
    editing,
    setEditing,
    connectors,
    connections,
    connectionsQuery,
    activeSchema,
    requiredKeys,
    saveMutation,
    deleteMutation,
    testMutation,
    openNew,
    openRow,
    handleToggleEnabled,
  };
}

export function ConnectionsSettingsPage() {
  const c = useConnectionsController();
  const columns = buildConnectionColumns({
    canManage: c.canManage,
    onToggleEnabled: c.handleToggleEnabled,
    onDelete: (id) => c.deleteMutation.mutate(id),
  });
  const fallbackOptions = c.connections.filter(
    (conn) =>
      conn.id !== c.editing?.id &&
      conn.capability === c.editing?.capability &&
      conn.enabled,
  );

  return (
    <SettingsTablePage<ConnectionView>
      title="Service Connections"
      description="Schema-driven file storage, email, and messaging connectors with tenant fallback routing"
      data={c.connections}
      columns={columns}
      filters={CONNECTION_FILTERS}
      getRowId={(r) => r.id}
      isLoading={c.connectionsQuery.isLoading}
      isError={Boolean(c.connectionsQuery.error)}
      errorMessage={
        c.connectionsQuery.error instanceof Error
          ? c.connectionsQuery.error.message
          : undefined
      }
      onRefresh={() => void c.connectionsQuery.refetch()}
      isRefreshing={c.connectionsQuery.isFetching}
      onRowClick={c.openRow}
      searchPlaceholder="Search connections..."
      primaryAction={
        c.canManage && c.connectors.length > 0
          ? {
              label: "Add Connection",
              icon: <AppIcon icon={PlusCircle} size="sm" color="inherit" />,
              onClick: c.openNew,
            }
          : undefined
      }
      sidePanelOpen={Boolean(c.editing)}
      sidePanel={
        <ConnectionSidePanel
          editing={c.editing}
          setEditing={c.setEditing}
          canManage={c.canManage}
          connectors={c.connectors}
          activeSchema={c.activeSchema}
          requiredKeys={c.requiredKeys}
          fallbackOptions={fallbackOptions}
          isTesting={c.testMutation.isPending}
          isSaving={c.saveMutation.isPending}
          onTest={() => c.testMutation.mutate()}
          onSave={() => c.saveMutation.mutate()}
        />
      }
    />
  );
}
