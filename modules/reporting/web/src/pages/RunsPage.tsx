import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  WorkspacePageLayout,
} from "@platform/ui";
import { ArrowClockwise, DownloadSimple } from "@phosphor-icons/react";
import { fetchReportRuns, triggerDownloadUrl } from "../api";

export function RunsPage() {
  const runsQuery = useQuery({
    queryKey: ["reporting", "runs"],
    queryFn: () => fetchReportRuns(50),
    refetchInterval: (query) => {
      const data = query.state.data ?? [];
      const hasActive = data.some(
        (r) => r.status === "pending" || r.status === "running",
      );
      return hasActive ? 3000 : false;
    },
  });

  const runs = runsQuery.data ?? [];

  return (
    <WorkspacePageLayout
      title="Downloads & Run History"
      subtitle="Background report exports and signed download links"
      contentClassName="p-4 sm:p-6"
      headerActions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={() => void runsQuery.refetch()}
        >
          <ArrowClockwise className="size-3.5" />
          <span>Refresh</span>
        </Button>
      }
    >
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Title</TableHead>
                <TableHead className="text-xs">Mode</TableHead>
                <TableHead className="text-xs">Format</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs">Rows</TableHead>
                <TableHead className="text-xs">Created</TableHead>
                <TableHead className="text-right text-xs">Download</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runsQuery.isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-xs text-muted-foreground"
                  >
                    Loading report runs...
                  </TableCell>
                </TableRow>
              ) : runs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-xs text-muted-foreground"
                  >
                    No report exports yet.
                  </TableCell>
                </TableRow>
              ) : (
                runs.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-xs font-medium">
                      <div>{r.title}</div>
                      {r.errorMessage && (
                        <div className="text-[11px] text-destructive">
                          {r.errorMessage}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs uppercase">
                      {r.mode}
                    </TableCell>
                    <TableCell className="text-xs font-mono uppercase">
                      {r.format}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r.status === "completed"
                            ? "default"
                            : r.status === "failed"
                              ? "destructive"
                              : "secondary"
                        }
                        className="text-[11px] capitalize"
                      >
                        {r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono">
                      {r.rowCount}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(r.createdAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.status === "completed" && r.downloadUrl ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 text-xs"
                          onClick={() => triggerDownloadUrl(r.downloadUrl)}
                        >
                          <DownloadSimple className="size-3.5" />
                          <span>Download</span>
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          —
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </WorkspacePageLayout>
  );
}
