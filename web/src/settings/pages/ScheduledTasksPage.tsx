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
  FormEngine,
  Input,
  Label,
  Switch,
  cn,
  toast,
  type ColumnDef,
  type FilterDefinition,
  type FormEngineHandle,
  type FormFieldConfig,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import { Play, PlusCircle, Trash } from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type ScheduledTask, type TaskRunView } from "../api";

const TASK_FILTERS: FilterDefinition[] = [
  {
    id: "enabled",
    type: "boolean",
    label: "Enabled",
    trueLabel: "Enabled tasks only",
  },
];

const TASK_KIND_OPTIONS = [
  { label: "Database Backup (pg_dump)", value: "db_backup" },
  { label: "Files Backup (.tar.gz)", value: "files_backup" },
  { label: "Log Maintenance (Compress/Stash/Prune)", value: "log_maintenance" },
  { label: "Health Sweep", value: "health_sweep" },
];

interface TaskFormValues {
  id: string;
  name: string;
  taskKind: ScheduledTask["taskKind"];
  schedule: string;
  enabled: boolean;
}

type ScheduleUnit = "days" | "hours";

interface ScheduleConfig {
  time: string;
  interval: number;
  unit: ScheduleUnit;
}

function padTwo(n: number): string {
  return String(Math.max(0, Math.min(59, n))).padStart(2, "0");
}

function parseScheduleToConfig(expr: string): ScheduleConfig {
  const trimmed = expr.trim();
  if (trimmed === "@hourly") {
    return { time: "00:00", interval: 1, unit: "hours" };
  }
  if (trimmed === "@daily" || trimmed === "@midnight" || trimmed === "") {
    return { time: "00:00", interval: 1, unit: "days" };
  }
  if (trimmed === "@weekly") {
    return { time: "00:00", interval: 7, unit: "days" };
  }
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5) {
    return { time: "02:00", interval: 1, unit: "days" };
  }
  const [minPart, hourPart, dayPart] = parts;
  const minute = Number.parseInt(minPart ?? "0", 10);
  const safeMin = Number.isFinite(minute) ? Math.max(0, Math.min(59, minute)) : 0;

  if (hourPart === "*") {
    return { time: `00:${padTwo(safeMin)}`, interval: 1, unit: "hours" };
  }
  if (hourPart?.startsWith("*/")) {
    const interval = Number.parseInt(hourPart.slice(2), 10);
    return {
      time: `00:${padTwo(safeMin)}`,
      interval: Number.isFinite(interval) && interval > 0 ? interval : 1,
      unit: "hours",
    };
  }

  const hour = Number.parseInt(hourPart ?? "0", 10);
  const safeHour = Number.isFinite(hour) ? Math.max(0, Math.min(23, hour)) : 0;

  if (dayPart?.startsWith("*/")) {
    const interval = Number.parseInt(dayPart.slice(2), 10);
    return {
      time: `${padTwo(safeHour)}:${padTwo(safeMin)}`,
      interval: Number.isFinite(interval) && interval > 0 ? interval : 1,
      unit: "days",
    };
  }

  return {
    time: `${padTwo(safeHour)}:${padTwo(safeMin)}`,
    interval: 1,
    unit: "days",
  };
}

function buildScheduleFromConfig(cfg: ScheduleConfig): string {
  const [hRaw, mRaw] = cfg.time.split(":");
  const hour = Math.max(0, Math.min(23, Number.parseInt(hRaw ?? "0", 10) || 0));
  const minute = Math.max(0, Math.min(59, Number.parseInt(mRaw ?? "0", 10) || 0));
  const interval = Math.max(1, Math.floor(cfg.interval || 1));

  if (cfg.unit === "hours") {
    const safeHours = Math.min(23, interval);
    return safeHours <= 1
      ? `${minute} * * * *`
      : `${minute} */${safeHours} * * *`;
  }

  const safeDays = Math.min(31, interval);
  return safeDays <= 1
    ? `${minute} ${hour} * * *`
    : `${minute} ${hour} */${safeDays} * *`;
}

function ScheduleFieldInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const config = React.useMemo(() => parseScheduleToConfig(value), [value]);

  const updateConfig = (patch: Partial<ScheduleConfig>) => {
    const next: ScheduleConfig = { ...config, ...patch };
    onChange(buildScheduleFromConfig(next));
  };

  const minuteLabel = config.time.split(":")[1] ?? "00";
  const summaryText =
    config.unit === "hours"
      ? `Every ${config.interval} ${config.interval === 1 ? "hour" : "hours"} at :${minuteLabel}`
      : `Every ${config.interval} ${config.interval === 1 ? "day" : "days"} at ${config.time}`;

  return (
    <div className="space-y-3 rounded-md border border-border/80 bg-muted/20 p-3">
      <div className="space-y-1.5">
        <Label
          htmlFor="task-schedule-time"
          className="text-xs font-medium text-foreground"
        >
          Execution Time
        </Label>
        <Input
          id="task-schedule-time"
          type="time"
          value={config.time}
          disabled={disabled}
          onChange={(e) => updateConfig({ time: e.target.value || "00:00" })}
          className="h-8 font-mono text-xs"
        />
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="task-schedule-interval"
          className="text-xs font-medium text-foreground"
        >
          Execution Interval
        </Label>
        <div className="flex items-center justify-between gap-3">
          <Input
            id="task-schedule-interval"
            type="number"
            min={1}
            max={config.unit === "days" ? 31 : 23}
            value={config.interval}
            disabled={disabled}
            onChange={(e) => {
              const parsed = Number.parseInt(e.target.value, 10);
              updateConfig({
                interval: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
              });
            }}
            className="h-8 w-24 font-mono text-xs"
          />

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={disabled}
              onClick={() => updateConfig({ unit: "days" })}
              className={cn(
                "cursor-pointer transition-colors",
                config.unit === "days"
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              Days
            </button>
            <Switch
              checked={config.unit === "hours"}
              disabled={disabled}
              aria-label="Toggle interval unit between days and hours"
              onCheckedChange={(checked) =>
                updateConfig({ unit: checked ? "hours" : "days" })
              }
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => updateConfig({ unit: "hours" })}
              className={cn(
                "cursor-pointer transition-colors",
                config.unit === "hours"
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              Hours
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
        <span>{summaryText}</span>
        <span className="font-mono text-foreground">{value}</span>
      </div>
    </div>
  );
}

function buildScheduledTaskColumns({
  canManage,
  isTogglePending,
  isRunPending,
  onToggle,
  onRunNow,
  onDelete,
}: {
  canManage: boolean;
  isTogglePending: boolean;
  isRunPending: boolean;
  onToggle: (id: string, enabled: boolean) => void;
  onRunNow: (id: string) => void;
  onDelete: (id: string) => void;
}): ColumnDef<ScheduledTask>[] {
  return [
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
            disabled={!canManage || isTogglePending}
            aria-label={`Toggle ${row.original.name}`}
            onCheckedChange={(checked) => onToggle(row.original.id, checked)}
          />
        </div>
      ),
    },
    {
      accessorKey: "name",
      header: "Task",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">
            {row.original.name}
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {row.original.id}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "taskKind",
      header: "Kind",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.taskKind}
        </Badge>
      ),
    },
    {
      accessorKey: "schedule",
      header: "Schedule",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-foreground">
          {row.original.schedule}
        </span>
      ),
    },
    {
      accessorKey: "osStatus",
      header: "OS Timer",
      cell: ({ row }) => {
        const os = row.original.osStatus;
        return (
          <Badge variant="outline" className="gap-1.5 text-[11px] font-mono">
            <span
              className={cn(
                "size-1.5 rounded-full",
                os.active
                  ? "bg-emerald-500"
                  : os.installed
                    ? "bg-amber-500"
                    : "bg-muted-foreground/50",
              )}
            />
            <span>
              {os.backend}: {os.active ? "active" : os.detail}
            </span>
          </Badge>
        );
      },
    },
    {
      accessorKey: "lastStatus",
      header: "Last Run",
      cell: ({ row }) =>
        row.original.lastStatus ? (
          <Badge
            variant={
              row.original.lastStatus === "failed" ? "destructive" : "secondary"
            }
            className="text-[11px]"
          >
            {row.original.lastStatus}
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    ...(canManage
      ? [
          {
            id: "actions",
            header: "",
            cell: ({ row }: { row: { original: ScheduledTask } }) => (
              <div
                className="flex items-center justify-end gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  title="Run Now"
                  disabled={isRunPending}
                  onClick={() => onRunNow(row.original.id)}
                >
                  <AppIcon icon={Play} size="sm" color="primary" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  title="Delete Task"
                  onClick={() => onDelete(row.original.id)}
                >
                  <AppIcon icon={Trash} size="sm" color="danger" />
                </Button>
              </div>
            ),
          } satisfies ColumnDef<ScheduledTask>,
        ]
      : []),
  ];
}

function validateScheduledTaskValues(
  values: TaskFormValues,
  form: FormEngineHandle<TaskFormValues>["form"] | undefined,
): { valid: boolean; id: string; name: string; schedule: string } {
  const id = values.id.trim();
  const name = values.name.trim();
  const schedule = values.schedule.trim();
  let valid = true;

  if (!id) {
    form?.setError("id", { message: "Task ID is required" });
    valid = false;
  } else if (!/^[a-z][a-z0-9_-]{1,48}$/.test(id)) {
    form?.setError("id", {
      message:
        "Must start with a lowercase letter and be 2-49 chars of a-z, 0-9, _, or -",
    });
    valid = false;
  }

  if (!name) {
    form?.setError("name", { message: "Display Name is required" });
    valid = false;
  } else if (name.length < 2) {
    form?.setError("name", {
      message: "Display Name must be at least 2 characters",
    });
    valid = false;
  }

  if (!values.taskKind) {
    form?.setError("taskKind", { message: "Task Kind is required" });
    valid = false;
  }

  if (!schedule) {
    form?.setError("schedule", { message: "Schedule is required" });
    valid = false;
  }

  return { valid, id, name, schedule };
}

function ScheduledTaskSidePanel({
  editing,
  isNew,
  canManage,
  taskFormRef,
  fields,
  isSaving,
  onClose,
  onSubmit,
}: {
  editing: TaskFormValues | null;
  isNew: boolean;
  canManage: boolean;
  taskFormRef: React.RefObject<FormEngineHandle<TaskFormValues> | null>;
  fields: FormFieldConfig<TaskFormValues>[];
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (values: TaskFormValues) => Promise<void>;
}) {
  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={onClose}>
        <DockedSidePanelTitle>
          {isNew ? "Add Scheduled Task" : (editing?.name ?? "Edit Task")}
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          Syncs a native OS timer executing dist/pluginctl ops run
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4">
        {editing && (
          <FormEngine<any, TaskFormValues>
            key={editing.id || "new-task"}
            formRef={taskFormRef}
            fields={fields}
            defaultValues={editing}
            view="plain"
            orientation="vertical"
            density="compact"
            syncWithUrl={false}
            onSubmit={async ({ data: values }) => onSubmit(values)}
            footer={({ isSubmitting }) =>
              canManage ? (
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onClose}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSubmitting || isSaving}
                  >
                    {isSaving ? "Syncing..." : "Save & Sync"}
                  </Button>
                </div>
              ) : null
            }
          />
        )}
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}

function useScheduledTasksController() {
  const canManage = useCan("platform.scheduler.manage");
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<TaskFormValues | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  const taskFormRef = React.useRef<FormEngineHandle<TaskFormValues> | null>(
    null,
  );

  const tasksQuery = useQuery({
    queryKey: ["system", "scheduledTasks"],
    queryFn: async () => {
      const res = await systemGraphQL<{ scheduledTasks: ScheduledTask[] }>(
        `query ScheduledTasks {
          scheduledTasks {
            id
            name
            taskKind
            schedule
            enabled
            argsJson
            lastRunAt
            lastStatus
            lastError
            osStatus {
              backend
              installed
              active
              unitPath
              detail
            }
          }
        }`,
      );
      return res.scheduledTasks;
    },
  });

  const upsertMutation = useMutation({
    mutationFn: (input: TaskFormValues) =>
      systemGraphQL(
        `mutation UpsertScheduledTask($input: ScheduledTaskInput!) {
          upsertScheduledTask(input: $input) { id }
        }`,
        { input },
      ),
    onSuccess: () => {
      toast.success("Scheduled task synced with native OS scheduler");
      void queryClient.invalidateQueries({
        queryKey: ["system", "scheduledTasks"],
      });
      setEditing(null);
      setIsNew(false);
    },
    onError: (err) => {
      toast.error("Failed to save scheduled task", {
        description: err instanceof Error ? err.message : String(err),
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      systemGraphQL(
        `mutation ToggleScheduledTask($id: ID!, $enabled: Boolean!) {
          toggleScheduledTask(id: $id, enabled: $enabled) { id enabled }
        }`,
        { id, enabled },
      ),
    onSuccess: (_res, vars) => {
      toast.success(
        `Task "${vars.id}" ${vars.enabled ? "enabled" : "disabled"} in OS scheduler`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["system", "scheduledTasks"],
      });
    },
    onError: (err) => {
      toast.error("Failed to toggle task", {
        description: err instanceof Error ? err.message : String(err),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL(
        `mutation DeleteScheduledTask($id: ID!) {
          deleteScheduledTask(id: $id)
        }`,
        { id },
      ),
    onSuccess: () => {
      toast.success("Scheduled task removed");
      void queryClient.invalidateQueries({
        queryKey: ["system", "scheduledTasks"],
      });
    },
    onError: (err) => {
      toast.error("Failed to delete task", {
        description: err instanceof Error ? err.message : String(err),
      });
    },
  });

  const runNowMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL<{ runScheduledTaskNow: TaskRunView }>(
        `mutation RunScheduledTaskNow($id: ID!) {
          runScheduledTaskNow(id: $id) {
            id
            status
            output
          }
        }`,
        { id },
      ),
    onSuccess: (res, id) => {
      const r = res.runScheduledTaskNow;
      if (r.status === "failed") {
        toast.error(`Task "${id}" failed`, { description: r.output });
      } else {
        toast.success(`Task "${id}" ${r.status}`, { description: r.output });
      }
      void queryClient.invalidateQueries({
        queryKey: ["system", "scheduledTasks"],
      });
      void queryClient.invalidateQueries({ queryKey: ["system", "taskRuns"] });
    },
    onError: (err) => {
      toast.error("Execution failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    },
  });

  const fields = React.useMemo<FormFieldConfig<TaskFormValues>[]>(
    () => [
      {
        name: "id",
        label: "Task ID",
        type: "text",
        disabled: !isNew,
        required: true,
        placeholder: "nightly-db-backup",
        description:
          "Lowercase identifier (2–49 chars: a-z, 0-9, _, -) used for native OS unit/plist names.",
      },
      {
        name: "name",
        label: "Display Name",
        type: "text",
        required: true,
        placeholder: "Nightly Database Backup",
      },
      {
        name: "taskKind",
        label: "Task Kind",
        type: "select",
        required: true,
        options: TASK_KIND_OPTIONS,
      },
      {
        name: "schedule",
        label: "Schedule",
        type: "custom",
        required: true,
        render: ({ value, onChange }) => (
          <ScheduleFieldInput
            value={typeof value === "string" ? value : "0 0 * * *"}
            onChange={onChange}
            disabled={!canManage}
          />
        ),
      },
      {
        name: "enabled",
        label: "Enabled in OS Scheduler",
        type: "switch",
      },
    ],
    [canManage, isNew],
  );

  const closePanel = () => {
    setEditing(null);
    setIsNew(false);
  };

  return {
    canManage,
    editing,
    setEditing,
    isNew,
    setIsNew,
    taskFormRef,
    tasksQuery,
    upsertMutation,
    toggleMutation,
    deleteMutation,
    runNowMutation,
    fields,
    closePanel,
  };
}

export function ScheduledTasksPage() {
  const c = useScheduledTasksController();
  const taskColumns = buildScheduledTaskColumns({
    canManage: c.canManage,
    isTogglePending: c.toggleMutation.isPending,
    isRunPending: c.runNowMutation.isPending,
    onToggle: (id, enabled) => c.toggleMutation.mutate({ id, enabled }),
    onRunNow: (id) => c.runNowMutation.mutate(id),
    onDelete: (id) => c.deleteMutation.mutate(id),
  });

  return (
    <SettingsTablePage<ScheduledTask>
      title="Scheduled Tasks"
      description="Native OS timers (launchd / systemd) independent of the host process"
      data={c.tasksQuery.data ?? []}
      columns={taskColumns}
      filters={TASK_FILTERS}
      getRowId={(r) => r.id}
      isLoading={c.tasksQuery.isLoading}
      isError={Boolean(c.tasksQuery.error)}
      errorMessage={
        c.tasksQuery.error instanceof Error
          ? c.tasksQuery.error.message
          : undefined
      }
      onRefresh={() => void c.tasksQuery.refetch()}
      isRefreshing={c.tasksQuery.isFetching}
      searchPlaceholder="Search tasks..."
      onRowClick={(row) => {
        c.setIsNew(false);
        c.setEditing({
          id: row.id,
          name: row.name,
          taskKind: row.taskKind,
          schedule: row.schedule,
          enabled: row.enabled,
        });
      }}
      primaryAction={
        c.canManage
          ? {
              label: "Add Task",
              icon: <AppIcon icon={PlusCircle} size="sm" color="inherit" />,
              onClick: () => {
                c.setIsNew(true);
                c.setEditing({
                  id: "",
                  name: "",
                  taskKind: "db_backup",
                  schedule: "@daily",
                  enabled: true,
                });
              },
            }
          : undefined
      }
      sidePanelOpen={Boolean(c.editing)}
      sidePanel={
        <ScheduledTaskSidePanel
          editing={c.editing}
          isNew={c.isNew}
          canManage={c.canManage}
          taskFormRef={c.taskFormRef}
          fields={c.fields}
          isSaving={c.upsertMutation.isPending}
          onClose={c.closePanel}
          onSubmit={async (values) => {
            if (!c.canManage) return;
            const check = validateScheduledTaskValues(
              values,
              c.taskFormRef.current?.form,
            );
            if (!check.valid) return;
            await c.upsertMutation.mutateAsync({
              ...values,
              id: check.id,
              name: check.name,
              schedule: check.schedule,
            });
          }}
        />
      }
    />
  );
}
