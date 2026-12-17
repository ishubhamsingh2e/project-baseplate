import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  type ColumnDef,
  type FilterDefinition,
} from "@platform/ui";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type TaskRunView } from "../api";

const RUN_FILTERS: FilterDefinition[] = [
  {
    id: "status",
    type: "select",
    label: "Status",
    options: [
      { label: "Succeeded", value: "succeeded" },
      { label: "Failed", value: "failed" },
      { label: "Skipped (Locked)", value: "skipped_locked" },
      { label: "Running", value: "running" },
    ],
  },
  {
    id: "triggeredBy",
    type: "select",
    label: "Trigger",
    options: [
      { label: "OS Timer", value: "os_timer" },
      { label: "Manual", value: "manual" },
    ],
  },
];

export function TaskRunsPage() {
  const [selectedRun, setSelectedRun] = React.useState<TaskRunView | null>(
    null,
  );

  const { data = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["system", "taskRuns"],
    queryFn: async () => {
      const res = await systemGraphQL<{ taskRuns: TaskRunView[] }>(
        `query TaskRuns {
          taskRuns(limit: 150) {
            id
            taskId
            startedAt
            finishedAt
            status
            exitCode
            output
            triggeredBy
          }
        }`,
      );
      return res.taskRuns;
    },
  });

  const columns: ColumnDef<TaskRunView>[] = [
    {
      accessorKey: "startedAt",
      header: "Started",
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {new Date(row.original.startedAt).toLocaleString()}
        </span>
      ),
    },
    {
      accessorKey: "taskId",
      header: "Task ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium text-foreground">
          {row.original.taskId}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.status === "failed" ? "destructive" : "secondary"
          }
          className="text-[11px]"
        >
          {row.original.status}
        </Badge>
      ),
    },
    {
      accessorKey: "triggeredBy",
      header: "Trigger",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.triggeredBy}
        </Badge>
      ),
    },
    {
      accessorKey: "exitCode",
      header: "Exit",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.exitCode}
        </span>
      ),
    },
    {
      accessorKey: "output",
      header: "Output",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.output || "—"}
        </span>
      ),
    },
  ];

  return (
    <SettingsTablePage<TaskRunView>
      title="Task Run History"
      description="Execution history and exit status for native OS scheduled tasks"
      data={data}
      columns={columns}
      filters={RUN_FILTERS}
      getRowId={(r) => r.id}
      isLoading={isLoading}
      isError={Boolean(error)}
      errorMessage={error instanceof Error ? error.message : undefined}
      onRefresh={() => void refetch()}
      isRefreshing={isFetching}
      searchPlaceholder="Search task runs..."
      onRowClick={(row) => setSelectedRun(row)}
      sidePanelOpen={Boolean(selectedRun)}
      sidePanel={
        <DockedSidePanel>
          <DockedSidePanelHeader onClose={() => setSelectedRun(null)}>
            <DockedSidePanelTitle>
              {selectedRun?.taskId ?? "Task Run"}
            </DockedSidePanelTitle>
            <DockedSidePanelDescription>
              {selectedRun
                ? new Date(selectedRun.startedAt).toLocaleString()
                : ""}
            </DockedSidePanelDescription>
          </DockedSidePanelHeader>
          <DockedSidePanelBody className="p-4 space-y-3 text-xs">
            {selectedRun && (
              <>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div>
                    <span className="text-muted-foreground">Status: </span>
                    <span className="text-foreground">
                      {selectedRun.status}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Exit Code: </span>
                    <span className="text-foreground">
                      {selectedRun.exitCode}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Trigger: </span>
                    <span className="text-foreground">
                      {selectedRun.triggeredBy}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Finished: </span>
                    <span className="text-foreground">
                      {selectedRun.finishedAt
                        ? new Date(selectedRun.finishedAt).toLocaleTimeString()
                        : "—"}
                    </span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Output
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-2.5 font-mono text-[11px] text-foreground">
                    {selectedRun.output || "No output recorded."}
                  </pre>
                </div>
              </>
            )}
          </DockedSidePanelBody>
        </DockedSidePanel>
      }
    />
  );
}
