import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Switch,
  cn,
  toast,
  type ColumnDef,
  type FilterDefinition,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type ModuleView } from "../api";

const MODULE_FILTERS: FilterDefinition[] = [
  {
    id: "enabled",
    type: "boolean",
    label: "Enabled",
    trueLabel: "Enabled modules only",
  },
];

export function ModulesSettingsPage() {
  const canManage = useCan("system.modules.manage");
  const queryClient = useQueryClient();

  const {
    data = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["system", "modules"],
    queryFn: async () => {
      const res = await systemGraphQL<{ modules: ModuleView[] }>(
        `query SystemModules {
          modules {
            id
            name
            version
            state
            enabled
            pid
            running
          }
        }`,
      );
      return res.modules;
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      systemGraphQL(
        `mutation ToggleModule($id: ID!, $enabled: Boolean!) {
          toggleModule(id: $id, enabled: $enabled)
        }`,
        { id, enabled },
      ),
    onSuccess: (_res, vars) => {
      toast.success(
        `Module "${vars.id}" ${vars.enabled ? "enabled" : "disabled"}`,
      );
      void queryClient.invalidateQueries({ queryKey: ["system", "modules"] });
      void queryClient.invalidateQueries({
        queryKey: ["system", "readyModules"],
      });
    },
    onError: (err) => {
      toast.error("Failed to update module", {
        description: err instanceof Error ? err.message : String(err),
      });
    },
  });

  const columns: ColumnDef<ModuleView>[] = [
    {
      accessorKey: "enabled",
      header: "Enabled",
      size: 64,
      meta: { className: "w-px" },
      cell: ({ row }) => (
        <div
          className="flex items-center justify-start"
          onClick={(e) => e.stopPropagation()}
        >
          <Switch
            checked={row.original.enabled}
            disabled={!canManage || toggleMutation.isPending}
            aria-label={`Toggle ${row.original.name} enabled`}
            className={"cursor-pointer"}
            onCheckedChange={(checked) =>
              toggleMutation.mutate({
                id: row.original.id,
                enabled: checked,
              })
            }
          />
        </div>
      ),
    },
    {
      accessorKey: "name",
      header: "Module",
      cell: ({ row }) => (
        <span className="font-medium text-foreground">{row.original.name}</span>
      ),
    },
    {
      accessorKey: "id",
      header: "ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.id}
        </span>
      ),
    },
    {
      accessorKey: "version",
      header: "Version",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.version}
        </Badge>
      ),
    },
    {
      accessorKey: "pid",
      header: "Process ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.pid > 0 ? row.original.pid : "—"}
        </span>
      ),
    },
    {
      accessorKey: "running",
      header: "Process",
      cell: ({ row }) => (
        <Badge variant="outline" className="gap-1.5 text-[11px] font-medium">
          <span
            className={cn(
              "size-1.5 rounded-full",
              row.original.running
                ? "bg-emerald-500"
                : "bg-muted-foreground/50",
            )}
          />
          <span>{row.original.running ? "Running" : "Stopped"}</span>
        </Badge>
      ),
    },
    {
      accessorKey: "state",
      header: "Runtime State",
      cell: ({ row }) => (
        <Badge variant="secondary" className="text-[11px]">
          {row.original.state}
        </Badge>
      ),
    },
  ];

  return (
    <SettingsTablePage<ModuleView>
      title="Installed Modules"
      description="Discovered platform modules and enablement state"
      data={data}
      columns={columns}
      filters={MODULE_FILTERS}
      getRowId={(r) => r.id}
      isLoading={isLoading}
      isError={Boolean(error)}
      errorMessage={error instanceof Error ? error.message : undefined}
      onRefresh={() => void refetch()}
      isRefreshing={isFetching}
      enableSelection={false}
      searchPlaceholder="Search modules..."
    />
  );
}
