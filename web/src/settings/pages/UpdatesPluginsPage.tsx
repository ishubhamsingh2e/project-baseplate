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
  toast,
  type ColumnDef,
  type FilterDefinition,
} from "@platform/ui";
import { getCSRFCookie, useCan } from "@platform/web-sdk";
import {
  ArrowCounterClockwise,
  CloudArrowUp,
} from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type ReleaseRecordView } from "../api";

const RELEASE_FILTERS: FilterDefinition[] = [
  {
    id: "targetKind",
    type: "select",
    label: "Target Kind",
    options: [
      { label: "Platform", value: "platform" },
      { label: "Module", value: "module" },
      { label: "Plugin", value: "plugin" },
    ],
  },
  {
    id: "status",
    type: "select",
    label: "Status",
    options: [
      { label: "Active", value: "active" },
      { label: "Superseded", value: "superseded" },
      { label: "Rolled Back", value: "rolled_back" },
      { label: "Failed", value: "failed" },
    ],
  },
];

function statusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "active":
      return "default";
    case "failed":
      return "destructive";
    case "rolled_back":
      return "secondary";
    default:
      return "outline";
  }
}

const RELEASE_COLUMNS: ColumnDef<ReleaseRecordView>[] = [
  {
    accessorKey: "targetId",
    header: "Target",
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="font-mono text-[10px]">
          {row.original.targetKind}
        </Badge>
        <span className="font-mono text-xs font-medium">
          {row.original.targetId}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "version",
    header: "Version",
    cell: ({ row }) => (
      <span className="font-mono text-xs text-foreground">
        {row.original.version}
      </span>
    ),
  },
  {
    accessorKey: "previousVersion",
    header: "Previous",
    cell: ({ row }) => (
      <span className="font-mono text-xs text-muted-foreground">
        {row.original.previousVersion || "—"}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <Badge variant={statusVariant(row.original.status)} className="text-[11px]">
        {row.original.status}
      </Badge>
    ),
  },
  {
    accessorKey: "installedAt",
    header: "Installed At",
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground">
        {new Date(row.original.installedAt).toLocaleString()}
      </span>
    ),
  },
];

function InstallPluginSidePanel({
  pluginFile,
  setPluginFile,
  releaseNotes,
  setReleaseNotes,
  isPending,
  onClose,
  onInstall,
}: {
  pluginFile: File | null;
  setPluginFile: (f: File | null) => void;
  releaseNotes: string;
  setReleaseNotes: (v: string) => void;
  isPending: boolean;
  onClose: () => void;
  onInstall: () => void;
}) {
  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={onClose}>
        <DockedSidePanelTitle>Install Signed Plugin</DockedSidePanelTitle>
        <DockedSidePanelDescription>
          Verifies Ed25519 signature and SHA-256 checksum before atomic swap
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="plugin-archive" className="text-xs font-medium">
            Plugin Archive (.plugin)
          </Label>
          <Input
            id="plugin-archive"
            type="file"
            accept=".plugin,.tar.gz,.tgz"
            onChange={(e) => setPluginFile(e.target.files?.[0] ?? null)}
            className="text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="release-notes" className="text-xs font-medium">
            Release Notes (Optional)
          </Label>
          <textarea
            id="release-notes"
            rows={5}
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
            placeholder="Summary of changes, breaking notes, or rollback guidance..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!pluginFile || isPending}
            onClick={onInstall}
          >
            {isPending ? "Installing..." : "Verify & Install"}
          </Button>
        </div>
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}

function ReleaseDetailsSidePanel({
  selected,
  canManage,
  isRollbackPending,
  onClose,
  onRollback,
}: {
  selected: ReleaseRecordView | null;
  canManage: boolean;
  isRollbackPending: boolean;
  onClose: () => void;
  onRollback: (id: string) => void;
}) {
  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={onClose}>
        <DockedSidePanelTitle>
          {selected
            ? `${selected.targetId} ${selected.version}`
            : "Release Details"}
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          {selected ? `${selected.targetKind} · ${selected.status}` : ""}
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4 space-y-4 text-xs">
        {selected && (
          <>
            <div className="space-y-1.5 font-mono text-[11px]">
              <div>
                <span className="text-muted-foreground">Previous: </span>
                <span>{selected.previousVersion || "—"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">SHA-256: </span>
                <span className="break-all">{selected.sha256 || "—"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Installed By: </span>
                <span>{selected.installedBy || "system"}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                Release Notes
              </div>
              <div className="rounded-md border border-border bg-muted/30 p-3 whitespace-pre-wrap text-xs text-foreground">
                {selected.releaseNotes || "No release notes provided."}
              </div>
            </div>

            {canManage && selected.status !== "active" && (
              <div className="pt-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isRollbackPending}
                  onClick={() => onRollback(selected.id)}
                  className="w-full gap-1.5 cursor-pointer"
                >
                  <AppIcon
                    icon={ArrowCounterClockwise}
                    size="sm"
                    color="inherit"
                  />
                  <span>
                    {isRollbackPending
                      ? "Rolling back..."
                      : `Rollback to ${selected.version}`}
                  </span>
                </Button>
              </div>
            )}
          </>
        )}
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}

export function UpdatesPluginsPage() {
  const canManage = useCan("system.updates.manage");
  const queryClient = useQueryClient();
  const [selected, setSelected] = React.useState<ReleaseRecordView | null>(
    null,
  );
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [pluginFile, setPluginFile] = React.useState<File | null>(null);
  const [releaseNotes, setReleaseNotes] = React.useState("");

  const historyQuery = useQuery({
    queryKey: ["system", "releaseHistory"],
    queryFn: async () => {
      const res = await systemGraphQL<{ releaseHistory: ReleaseRecordView[] }>(
        `query ReleaseHistory {
          releaseHistory(limit: 100) {
            id
            targetKind
            targetId
            version
            previousVersion
            sha256
            releaseNotes
            status
            errorMsg
            installedBy
            installedAt
            rolledBackAt
          }
        }`,
      );
      return res.releaseHistory;
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!pluginFile) throw new Error("Please choose a .plugin archive");
      const formData = new FormData();
      formData.set("file", pluginFile);
      if (releaseNotes.trim()) {
        formData.set("releaseNotes", releaseNotes.trim());
      }
      const csrf = getCSRFCookie();
      const res = await fetch("/api/system/updates/upload", {
        method: "POST",
        credentials: "include",
        headers: csrf ? { "X-CSRF-Token": csrf } : undefined,
        body: formData,
      });
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || `Upload failed (${res.status})`);
      }
      return (await res.json()) as ReleaseRecordView;
    },
    onSuccess: (rec) => {
      toast.success(`Installed ${rec.targetId} ${rec.version}`);
      setUploadOpen(false);
      setPluginFile(null);
      setReleaseNotes("");
      void queryClient.invalidateQueries({
        queryKey: ["system", "releaseHistory"],
      });
      void queryClient.invalidateQueries({ queryKey: ["system", "modules"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to install plugin",
      );
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL<{ rollbackRelease: ReleaseRecordView }>(
        `mutation RollbackRelease($id: ID!) {
          rollbackRelease(id: $id) {
            id
            targetKind
            targetId
            version
          }
        }`,
        { id },
      ),
    onSuccess: (res) => {
      const r = res.rollbackRelease;
      toast.success(`Rolled back ${r.targetId} to ${r.version}`);
      setSelected(null);
      void queryClient.invalidateQueries({
        queryKey: ["system", "releaseHistory"],
      });
      void queryClient.invalidateQueries({ queryKey: ["system", "modules"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to roll back release",
      );
    },
  });

  const panelOpen = uploadOpen || Boolean(selected);

  return (
    <SettingsTablePage<ReleaseRecordView>
      title="Plugins & Updates"
      description="Signed platform, module, and plugin releases, optional release notes, and rollbacks"
      data={historyQuery.data ?? []}
      columns={RELEASE_COLUMNS}
      filters={RELEASE_FILTERS}
      getRowId={(r) => r.id}
      isLoading={historyQuery.isLoading}
      isError={Boolean(historyQuery.error)}
      errorMessage={
        historyQuery.error instanceof Error
          ? historyQuery.error.message
          : undefined
      }
      onRefresh={() => void historyQuery.refetch()}
      isRefreshing={historyQuery.isFetching}
      searchPlaceholder="Search releases..."
      onRowClick={(row) => {
        setUploadOpen(false);
        setSelected(row);
      }}
      primaryAction={
        canManage
          ? {
              label: "Install Plugin",
              icon: <AppIcon icon={CloudArrowUp} size="sm" color="inherit" />,
              onClick: () => {
                setSelected(null);
                setUploadOpen(true);
              },
            }
          : undefined
      }
      sidePanelOpen={panelOpen}
      sidePanel={
        uploadOpen ? (
          <InstallPluginSidePanel
            pluginFile={pluginFile}
            setPluginFile={setPluginFile}
            releaseNotes={releaseNotes}
            setReleaseNotes={setReleaseNotes}
            isPending={uploadMutation.isPending}
            onClose={() => setUploadOpen(false)}
            onInstall={() => uploadMutation.mutate()}
          />
        ) : (
          <ReleaseDetailsSidePanel
            selected={selected}
            canManage={canManage}
            isRollbackPending={rollbackMutation.isPending}
            onClose={() => setSelected(null)}
            onRollback={(id) => rollbackMutation.mutate(id)}
          />
        )
      }
    />
  );
}
