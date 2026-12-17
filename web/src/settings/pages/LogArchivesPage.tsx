import { useQuery } from "@tanstack/react-query";
import { Badge, type ColumnDef, type FilterDefinition } from "@platform/ui";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type LogArchiveEntry } from "../api";

const ARCHIVE_FILTERS: FilterDefinition[] = [
  {
    id: "category",
    type: "select",
    label: "Category",
    options: [
      { label: "Security", value: "security" },
      { label: "Audit", value: "audit" },
      { label: "App", value: "app" },
      { label: "HTTP", value: "http" },
      { label: "GraphQL", value: "graphql" },
      { label: "Job", value: "job" },
      { label: "Module", value: "module" },
    ],
  },
];

export function LogArchivesPage() {
  const { data = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["system", "logArchives"],
    queryFn: async () => {
      const res = await systemGraphQL<{ logArchives: LogArchiveEntry[] }>(
        `query LogArchives {
          logArchives(limit: 100) {
            id
            category
            source
            startTs
            endTs
            recordCount
            sizeBytes
            compression
            sha256
            storageUri
            createdAt
          }
        }`,
      );
      return res.logArchives;
    },
  });

  const columns: ColumnDef<LogArchiveEntry>[] = [
    {
      accessorKey: "createdAt",
      header: "Archived At",
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {new Date(row.original.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      accessorKey: "category",
      header: "Category",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.category}
        </Badge>
      ),
    },
    {
      accessorKey: "compression",
      header: "Format",
      cell: ({ row }) => (
        <Badge variant="secondary" className="font-mono text-[11px]">
          {row.original.compression}
        </Badge>
      ),
    },
    {
      accessorKey: "sizeBytes",
      header: "Size",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-foreground">
          {(row.original.sizeBytes / 1024).toFixed(1)} KB
        </span>
      ),
    },
    {
      accessorKey: "sha256",
      header: "SHA-256",
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.original.sha256.slice(0, 14)}…
        </span>
      ),
    },
    {
      accessorKey: "storageUri",
      header: "Storage URI",
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.original.storageUri}
        </span>
      ),
    },
  ];

  return (
    <SettingsTablePage<LogArchiveEntry>
      title="Stashed Archives"
      description="Compressed and stashed cold log archives"
      data={data}
      columns={columns}
      filters={ARCHIVE_FILTERS}
      getRowId={(r) => r.id}
      isLoading={isLoading}
      isError={Boolean(error)}
      errorMessage={error instanceof Error ? error.message : undefined}
      onRefresh={() => void refetch()}
      isRefreshing={isFetching}
      searchPlaceholder="Search archives..."
    />
  );
}
