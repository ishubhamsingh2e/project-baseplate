import * as React from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  FormSectionCard,
  Input,
  Label,
  StickyActionBar,
  WorkspacePageLayout,
} from "@platform/ui";
import {
  ComponentPreview,
  DocsCallout,
  DocsCodeBlock,
  DocsPageHeader,
  DocsPageLayout,
  DocsSection,
  type TocItem,
} from "../components/docs-shell";
import { DocsApiTable, type DocsApiRow } from "../components/docs-api-table";

const TOC: TocItem[] = [
  { id: "workspace-layout", label: "WorkspacePageLayout" },
  { id: "docked-panel", label: "DockedSidePanel" },
  { id: "section-card", label: "FormSectionCard & ActionBar" },
  { id: "confirmation-dialog", label: "AlertDialog Pattern" },
  { id: "api-reference", label: "API Reference" },
];

const WORKSPACE_PROPS: DocsApiRow[] = [
  {
    prop: "title / subtitle",
    type: "ReactNode",
    description: "Page heading and subtitle displayed in StickyActionBar or editorial header.",
  },
  {
    prop: "headerVariant",
    type: '"bar" | "editorial"',
    defaultVal: '"bar"',
    description: "Pinned StickyActionBar vs borderless editorial header with right-aligned actions.",
  },
  {
    prop: "primaryAction / secondaryActions",
    type: "StickyActionBarAction",
    description: "Primary CTA and secondary action buttons rendered in the page header.",
  },
  {
    prop: "left / right / splitRatio",
    type: '"5-7" | "6-6" | "7-5" | "8-4"',
    defaultVal: '"6-6"',
    description: "Two-column split layout with sticky right rail on lg+ viewports.",
  },
  {
    prop: "sidePanel / sidePanelOpen",
    type: "ReactNode / boolean",
    description: "Docked right-hand inspector column that shrinks the main work area when open.",
  },
  {
    prop: "maxWidth",
    type: '"full" | "7xl" | "6xl" | "5xl"',
    defaultVal: '"full"',
    description: "Maximum width constraint for the inner workspace body.",
  },
];

const WORKSPACE_CODE = `import {
  WorkspacePageLayout,
  DockedSidePanel,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  DockedSidePanelBody,
  FormSectionCard,
} from "@platform/ui";

export function ExampleWorkspace() {
  const [open, setOpen] = React.useState(false);

  return (
    <WorkspacePageLayout
      title="Workspace Settings"
      subtitle="Manage configuration and inspector panels"
      primaryAction={{ id: "inspect", label: "Inspect", onClick: () => setOpen(true) }}
      sidePanelOpen={open}
      sidePanel={
        <DockedSidePanel>
          <DockedSidePanelHeader onClose={() => setOpen(false)}>
            <DockedSidePanelTitle>Inspector</DockedSidePanelTitle>
          </DockedSidePanelHeader>
          <DockedSidePanelBody className="p-4">
            Panel content...
          </DockedSidePanelBody>
        </DockedSidePanel>
      }
    >
      <FormSectionCard title="General" description="Core workspace options">
        ...
      </FormSectionCard>
    </WorkspacePageLayout>
  );
}`;

export function LayoutsDemoPage() {
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [status, setStatus] = React.useState<"Active" | "Disabled">("Active");

  return (
    <DocsPageLayout toc={TOC}>
      <DocsPageHeader
        title="Workspace & Layouts"
        description="Standardized page shells, docked inspector panels, section cards, sticky action bars, and destructive confirmation dialogs."
      />

      <DocsCallout title="Platform Layout Standard">
        All settings, admin, and operational views should compose{" "}
        <code>WorkspacePageLayout</code>, <code>DockedSidePanel</code>, and{" "}
        <code>FormSectionCard</code> rather than building ad-hoc headers or
        custom drawers.
      </DocsCallout>

      <DocsSection
        id="workspace-layout"
        title="WorkspacePageLayout & DockedSidePanel"
        description="Interactive preview of a workspace header with an inline docked inspector panel."
      >
        <ComponentPreview code={WORKSPACE_CODE} codeTitle="workspace-layout.tsx">
          <div className="overflow-hidden rounded-lg border border-border bg-background">
            <div className="flex min-h-[260px]">
              <div className="min-w-0 flex-1">
                <StickyActionBar
                  title="Connection Profile"
                  subtitle="Example workspace layout with docked inspector"
                  statusBadge={{
                    label: status,
                    variant: status === "Active" ? "secondary" : "destructive",
                  }}
                  primaryAction={{
                    id: "toggle-inspector",
                    label: panelOpen ? "Close Panel" : "Open Inspector",
                    onClick: () => setPanelOpen((v) => !v),
                  }}
                />
                <div className="p-4">
                  <FormSectionCard
                    title="Endpoint Configuration"
                    description="Grouped form fields inside FormSectionCard"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="demo-host">Host</Label>
                        <Input id="demo-host" defaultValue="api.internal.local" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="demo-port">Port</Label>
                        <Input id="demo-port" defaultValue="8080" />
                      </div>
                    </div>
                  </FormSectionCard>
                </div>
              </div>
              {panelOpen && (
                <div className="w-72 shrink-0 border-l border-border">
                  <DockedSidePanel>
                    <DockedSidePanelHeader onClose={() => setPanelOpen(false)}>
                      <DockedSidePanelTitle>Inspector</DockedSidePanelTitle>
                      <DockedSidePanelDescription>
                        Live docked side panel
                      </DockedSidePanelDescription>
                    </DockedSidePanelHeader>
                    <DockedSidePanelBody className="space-y-2 p-4 text-xs text-muted-foreground">
                      <p>
                        Use <code>DockedSidePanel</code> for editing records,
                        viewing details, or assigning roles without leaving the
                        table context.
                      </p>
                      <Badge variant="outline">Status: {status}</Badge>
                    </DockedSidePanelBody>
                  </DockedSidePanel>
                </div>
              )}
            </div>
          </div>
        </ComponentPreview>
      </DocsSection>

      <DocsSection
        id="docked-panel"
        title="DockedSidePanel"
        description="Composable header, title, description, and scrollable body for right-hand inspectors."
      >
        <p className="text-xs leading-relaxed text-muted-foreground">
          Pair <code>sidePanelOpen</code> and <code>sidePanel</code> on{" "}
          <code>WorkspacePageLayout</code> or <code>EntityPage</code> so the
          main table or form shrinks smoothly alongside the inspector.
        </p>
      </DocsSection>

      <DocsSection
        id="section-card"
        title="FormSectionCard & StickyActionBar"
        description="Consistent card framing for settings sections and pinned action headers."
      >
        <DocsCodeBlock
          language="tsx"
          title="section-card.tsx"
          code={`<FormSectionCard
  title="SMTP Relay"
  description="Outbound transactional email transport"
>
  <FormEngine fields={fields} onSubmit={save} />
</FormSectionCard>`}
        />
      </DocsSection>

      <DocsSection
        id="confirmation-dialog"
        title="AlertDialog Confirmation Pattern"
        description="Two-option destructive confirmation (Disable vs Delete) used in User Access."
      >
        <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-4">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setConfirmOpen(true)}
          >
            Trigger Remove User Dialog
          </Button>
          <span className="text-xs text-muted-foreground">
            Current simulated status: <strong>{status}</strong>
          </span>
        </div>

        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove user@company.com?</AlertDialogTitle>
              <AlertDialogDescription>
                Choose whether to disable this user account (blocking sign-in
                while preserving history) or permanently delete it.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStatus("Disabled");
                  setConfirmOpen(false);
                }}
              >
                Disable
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setStatus("Disabled");
                  setConfirmOpen(false);
                }}
              >
                Delete
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DocsSection>

      <DocsSection
        id="api-reference"
        title="API Reference"
        description="Core props for WorkspacePageLayout."
      >
        <DocsApiTable title="WorkspacePageLayoutProps" rows={WORKSPACE_PROPS} />
      </DocsSection>
    </DocsPageLayout>
  );
}
