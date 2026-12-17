import * as React from "react";
import {
  Badge,
  LazyCodeEditorField,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@platform/ui";
import type { QueryPreviewResult } from "../../api";
import { PreviewGrid } from "../PreviewGrid";

function EditorPdfPane({
  isPending,
  hasError,
  pdfPreviewUrl,
}: {
  isPending: boolean;
  hasError: boolean;
  pdfPreviewUrl: string | null;
}) {
  if (isPending) {
    return (
      <div className="m-3 rounded-md border border-border p-8 text-center text-xs text-muted-foreground">
        Compiling Typst PDF preview...
      </div>
    );
  }
  if (hasError) {
    return (
      <div className="m-3 rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        PDF preview failed. Adjust your query or template and try again.
      </div>
    );
  }
  if (!pdfPreviewUrl) {
    return (
      <div className="m-3 rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        Click Run Query (or Cmd/Ctrl+Enter) to compile PDF preview.
      </div>
    );
  }
  return (
    <object
      data={pdfPreviewUrl}
      type="application/pdf"
      aria-label="Editor PDF Preview"
      className="h-full w-full bg-white"
    >
      <div className="p-6 text-center text-xs text-muted-foreground">
        PDF preview unavailable in this browser.
      </div>
    </object>
  );
}

interface ReportEditorWorkspaceProps {
  expectedPlaceholders: string[];
  sqlText: string;
  sqlSchema: Record<string, string[]>;
  onSqlChange: (val: string) => void;
  onRunPreview: () => void;
  insertSqlRef: React.MutableRefObject<((snippet: string) => void) | null>;
  hasPdfOutput: boolean;
  resultTab: "data" | "pdf";
  setResultTab: (tab: "data" | "pdf") => void;
  pdfPending: boolean;
  pdfHasError: boolean;
  pdfPreviewUrl: string | null;
  previewData?: QueryPreviewResult;
  previewLoading: boolean;
  previewError: Error | null;
}

export function ReportEditorWorkspace({
  expectedPlaceholders,
  sqlText,
  sqlSchema,
  onSqlChange,
  onRunPreview,
  insertSqlRef,
  hasPdfOutput,
  resultTab,
  setResultTab,
  pdfPending,
  pdfHasError,
  pdfPreviewUrl,
  previewData,
  previewLoading,
  previewError,
}: ReportEditorWorkspaceProps) {
  return (
    <div className="h-[calc(100vh-11.75rem)] min-h-105 overflow-hidden rounded-lg border border-border bg-card">
      <ResizablePanelGroup orientation="vertical">
        <ResizablePanel defaultSize="55%" minSize="25%">
          <div className="flex h-full min-h-0 flex-col">
            {expectedPlaceholders.length > 0 && (
              <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border bg-muted/20 px-3 py-1.5">
                <span className="text-[11px] text-muted-foreground">
                  Template fields:
                </span>
                {expectedPlaceholders.map((ph) => (
                  <Badge
                    key={ph}
                    variant="outline"
                    className="font-mono text-[10px]"
                  >
                    {ph}
                  </Badge>
                ))}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-hidden">
              <LazyCodeEditorField
                value={sqlText}
                onChange={onSqlChange}
                language="sql"
                sqlSchema={sqlSchema}
                height="100%"
                hideToolbar
                onRunShortcut={onRunPreview}
                onInsertReady={(fn) => {
                  insertSqlRef.current = fn;
                }}
                className="h-full rounded-none border-0"
              />
            </div>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel defaultSize="45%" minSize="20%">
          <div className="flex h-full min-h-0 flex-col overflow-hidden">
            {hasPdfOutput && (
              <div className="flex shrink-0 items-center justify-end border-b border-border bg-muted/20 px-3 py-1">
                <Tabs
                  value={resultTab}
                  onValueChange={(v) => setResultTab(v as "data" | "pdf")}
                >
                  <TabsList className="h-7">
                    <TabsTrigger value="data" className="h-6 px-2 text-xs">
                      Data Table
                    </TabsTrigger>
                    <TabsTrigger value="pdf" className="h-6 px-2 text-xs">
                      PDF Preview
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-hidden">
              {hasPdfOutput && resultTab === "pdf" ? (
                <EditorPdfPane
                  isPending={pdfPending}
                  hasError={pdfHasError}
                  pdfPreviewUrl={pdfPreviewUrl}
                />
              ) : (
                <PreviewGrid
                  data={previewData}
                  isLoading={previewLoading}
                  error={previewError}
                />
              )}
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
