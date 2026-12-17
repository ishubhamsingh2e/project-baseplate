import { useQuery } from "@tanstack/react-query";
import { Badge, type ColumnDef, type FilterDefinition } from "@platform/ui";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type JobsStatusResponse } from "../api";

type JobRow = JobsStatusResponse["recent"][number];

const JOB_FILTERS: FilterDefinition[] = [
  {
    id: "dispatchType",
    type: "radio",
    label: "Dispatch Type",
    options: [
      { label: "Job", value: "job" },
      { label: "Event", value: "event" },
    ],
  },
  {
    id: "createdAt",
    type: "date-range",
    label: "Date & Time",
    enableTime: true,
    placeholder: "Select date & time range...",
  },
];

export function JobsStatusPage() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["system", "jobs-status"],
    queryFn: async () => {
      const res = await systemGraphQL<{ jobsStatus: JobsStatusResponse }>(
        `query JobsStatus {
          jobsStatus {
            pendingCount
            recent {
              id
              dispatchType
              kind
              dispatchedAt
              createdAt
            }
          }
        }`,
      );
      return res.jobsStatus;
    },
  });

  const columns: ColumnDef<JobRow>[] = [
    {
      accessorKey: "createdAt",
      header: "Queued At",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.original.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      accessorKey: "dispatchedAt",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.dispatchedAt ? "secondary" : "default"}>
          {row.original.dispatchedAt ? "Dispatched" : "Pending"}
        </Badge>
      ),
    },
    {
      accessorKey: "dispatchType",
      header: "Type",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.dispatchType}
        </Badge>
      ),
    },
    {
      accessorKey: "kind",
      header: "Kind",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.kind}</span>
      ),
    },
  ];

  return (
    <SettingsTablePage<JobRow>
      title="Background Jobs & Outbox"
      description={`Transactional outbox queue (${data?.pendingCount ?? 0} pending)`}
      data={data?.recent ?? []}
      columns={columns}
      filters={JOB_FILTERS}
      getRowId={(r) => String(r.id)}
      isLoading={isLoading}
      isError={Boolean(error)}
      errorMessage={error instanceof Error ? error.message : undefined}
      onRefresh={() => void refetch()}
      isRefreshing={isFetching}
      searchPlaceholder="Search jobs..."
    />
  );
}
