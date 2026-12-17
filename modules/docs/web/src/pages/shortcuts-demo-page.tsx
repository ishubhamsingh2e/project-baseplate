import * as React from "react";
import { Badge, toast } from "@platform/ui";
import { Button } from "@platform/ui";
import { Input } from "@platform/ui";
import {
  ShortcutScope,
  KbdShortcut,
  ShortcutCheatSheetDialog,
} from "@platform/ui";
import { useShortcut, useShortcutInspector } from "@platform/ui";
import {
  validateShortcutDefinitions,
  type ValidatableShortcutSpec,
} from "@platform/ui";
import {
  ComponentPreview,
  DocsCallout,
  DocsCodeBlock,
  DocsPageHeader,
  DocsPageLayout,
  DocsPager,
  DocsSection,
  DocsStep,
  DocsSteps,
  type TocItem,
} from "../components/docs-shell";
import { DocsApiTable, type DocsApiRow } from "../components/docs-api-table";
import {
  Keyboard,
  ShieldWarning as ShieldAlert,
  CheckCircle as CheckCircle2,
  Stack as Layers,
  Plus,
  Trash as Trash2,
  Lock,
  LockOpen as Unlock,
} from "@phosphor-icons/react";

const TOC_ITEMS: TocItem[] = [
  { id: "quick-start", label: "Quick Start" },
  { id: "scoped-overrides", label: "Scoped Overrides" },
  { id: "exclusive-trap", label: "Exclusive Scope & Cheat Sheet" },
  { id: "overlap-validator", label: "Overlap & Shadow Validator" },
  { id: "api-reference", label: "API Reference" },
];

const QUICK_START_IMPORTS = `import { ShortcutScope, KbdShortcut } from "@platform/ui";
import { useShortcut } from "@platform/ui";`;

const QUICK_START_REGISTER = `useShortcut({
  id: "invoice.save-draft",
  combo: "mod+s", // Supports "mod+k", ["alt+w", "mod+w"], "g i", "?"
  label: "Save Invoice Draft",
  category: "Accounting",
  scope: "form:invoice",
  enableOnFormTags: true,
  handler: () => handleSave(),
});`;

const QUICK_START_SCOPE = `<ShortcutScope name="form:invoice" priority={40} activateOn="focus">
  <div className="flex items-center justify-between">
    <span>Invoice Editor</span>
    <KbdShortcut combo="mod+s" size="xs" />
  </div>
  <InvoiceForm />
</ShortcutScope>`;

const SCOPED_CODE = `<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
  <ShortcutScope name="table-zone" priority={30} activateOn="focus">
    {/* Clicking inside focuses this scope and binds Mod+S to Export */}
  </ShortcutScope>

  <ShortcutScope name="form-zone" priority={40} activateOn="focus">
    {/* Clicking inside binds Mod+S to Commit Draft cleanly */}
  </ShortcutScope>
</div>`;

const EXCLUSIVE_CODE = `<ShortcutScope
  name="modal-trap"
  priority={90}
  exclusive={trapActive}
  active={trapActive}
>
  {/* Blocks lower-priority global shortcuts while active */}
</ShortcutScope>

<ShortcutCheatSheetDialog open={cheatOpen} onOpenChange={setCheatOpen} />`;

const VALIDATOR_CODE = `import { validateShortcutDefinitions } from "@platform/ui";

const report = validateShortcutDefinitions(shortcuts, {
  platform: "any",
  scopePriorities: new Map([
    ["global", 0],
    ["table-zone", 30],
    ["peek-drawer", 100],
  ]),
});

if (!report.valid) {
  console.error("Same-scope shortcut collisions:", report.conflicts);
}`;

const INITIAL_VALIDATOR_ROWS: ValidatableShortcutSpec[] = [
  {
    id: "shell.search",
    combo: "mod+k",
    label: "Open Quick Launcher",
    scope: "global",
  },
  {
    id: "plugin.search",
    combo: "meta+k",
    label: "Custom Plugin Search",
    scope: "global",
  },
  { id: "nav.prefix", combo: "g", label: "Open Go Menu", scope: "global" },
  {
    id: "nav.inventory",
    combo: "g i",
    label: "Go to Inventory",
    scope: "global",
  },
  {
    id: "shell.close",
    combo: "escape",
    label: "Close Background Overlay",
    scope: "global",
  },
  {
    id: "drawer.close",
    combo: "escape",
    label: "Close Peek Drawer",
    scope: "peek-drawer",
  },
];

const SHORTCUT_HOOK_ROWS: DocsApiRow[] = [
  {
    prop: "id",
    type: "string",
    defaultVal: "required",
    description:
      "Unique registry identifier used for conflict detection and cheat sheet grouping.",
  },
  {
    prop: "combo",
    type: "string | string[]",
    defaultVal: "required",
    description:
      'Key combo or chord (e.g. "mod+s", "g i", "?", ["mod+k", "alt+k"]).',
  },
  {
    prop: "label / category",
    type: "string / string",
    defaultVal: "required",
    description:
      "Human-readable description and section shown inside the ShortcutCheatSheetDialog.",
  },
  {
    prop: "scope",
    type: "string",
    defaultVal: '"global"',
    description:
      "Scope name matching an enclosing <ShortcutScope> or global root.",
  },
  {
    prop: "enableOnFormTags",
    type: "boolean",
    defaultVal: "false",
    description:
      "Allows firing even when focus is inside <input>, <textarea>, or <select>.",
  },
  {
    prop: "enabled",
    type: "boolean",
    defaultVal: "true",
    description:
      "Dynamically enables or disables the binding without unmounting.",
  },
];

const SCOPE_AND_KBD_ROWS: DocsApiRow[] = [
  {
    prop: "ShortcutScope.name",
    type: "string",
    defaultVal: "required",
    description: "Scope identifier referenced by useShortcut({ scope }).",
  },
  {
    prop: "ShortcutScope.priority",
    type: "number",
    defaultVal: "0",
    description:
      "Higher priority scopes shadow lower scopes when sharing the same combo.",
  },
  {
    prop: "ShortcutScope.activateOn",
    type: '"mount" | "focus"',
    defaultVal: '"mount"',
    description:
      '"focus" activates the scope only while DOM focus is inside its subtree.',
  },
  {
    prop: "ShortcutScope.exclusive",
    type: "boolean",
    defaultVal: "false",
    description:
      "Blocks all lower-priority scopes when active (ideal for modals/drawers).",
  },
  {
    prop: "KbdShortcut",
    type: 'combo: string, size?: "xs" | "sm" | "md"',
    defaultVal: '"sm"',
    description:
      "Renders OS-aware keycaps (⌘ on macOS, Ctrl on Windows/Linux).",
  },
];

function ScopedOverridesPreview() {
  const [lastTrigger, setLastTrigger] = React.useState<string>(
    "Click a zone below and press Mod+S",
  );

  useShortcut({
    id: "demo.table-zone.save",
    combo: "mod+s",
    label: "Export Table Snapshot",
    category: "Shortcut Demo",
    scope: "demo-table-zone",
    enableOnFormTags: true,
    handler: () => {
      setLastTrigger("demo-table-zone handled Mod+S -> Export Table Snapshot");
      toast.info("Scoped Handler: demo-table-zone (Mod+S)");
    },
  });

  useShortcut({
    id: "demo.form-zone.save",
    combo: "mod+s",
    label: "Commit Invoice Draft",
    category: "Shortcut Demo",
    scope: "demo-form-zone",
    enableOnFormTags: true,
    handler: () => {
      setLastTrigger("demo-form-zone handled Mod+S -> Commit Invoice Draft");
      toast.success("Scoped Handler: demo-form-zone (Mod+S)");
    },
  });

  return (
    <ComponentPreview
      code={SCOPED_CODE}
      codeTitle="scoped-overrides.tsx"
      toolbar={
        <Badge variant="outline" className="font-mono text-[10px]">
          {lastTrigger}
        </Badge>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
        <ShortcutScope
          name="demo-table-zone"
          priority={30}
          activateOn="focus"
          description="DataGrid focus scope"
        >
          <button
            type="button"
            className="w-full text-left rounded-lg border border-border/80 bg-card p-4 space-y-2.5 outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer transition-shadow"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs">
                Table Zone (priority: 30)
              </span>
              <KbdShortcut combo="mod+s" size="xs" />
            </div>
            <p className="text-xs text-muted-foreground">
              Click here to focus, then press{" "}
              <KbdShortcut combo="mod+s" size="xs" /> to run{" "}
              <strong>Export Table Snapshot</strong>.
            </p>
          </button>
        </ShortcutScope>

        <ShortcutScope
          name="demo-form-zone"
          priority={40}
          activateOn="focus"
          description="Form editor focus scope"
        >
          <button
            type="button"
            className="w-full text-left rounded-lg border border-border/80 bg-card p-4 space-y-2.5 outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer transition-shadow"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs">
                Form Zone (priority: 40)
              </span>
              <KbdShortcut combo="mod+s" size="xs" />
            </div>
            <p className="text-xs text-muted-foreground">
              Click here to focus, then press{" "}
              <KbdShortcut combo="mod+s" size="xs" /> to run{" "}
              <strong>Commit Invoice Draft</strong>.
            </p>
          </button>
        </ShortcutScope>
      </div>
    </ComponentPreview>
  );
}

function ExclusiveTrapPreview() {
  const inspector = useShortcutInspector();
  const [cheatOpen, setCheatOpen] = React.useState(false);
  const [exclusiveTrapActive, setExclusiveTrapActive] = React.useState(false);

  useShortcut({
    id: "demo.exclusive-trap.ping",
    combo: "escape",
    label: "Exit Exclusive Demo Lock",
    category: "Shortcut Demo",
    scope: "demo-exclusive-trap",
    enableOnFormTags: true,
    enabled: exclusiveTrapActive,
    handler: () => {
      setExclusiveTrapActive(false);
      toast.info("Unlocked lower scopes via Escape");
    },
  });

  return (
    <ComponentPreview
      code={EXCLUSIVE_CODE}
      codeTitle="exclusive-trap.tsx"
      toolbar={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant={exclusiveTrapActive ? "destructive" : "outline"}
            onClick={() => setExclusiveTrapActive((v) => !v)}
            className="gap-1.5 cursor-pointer"
          >
            {exclusiveTrapActive ? (
              <Lock className="size-3.5" />
            ) : (
              <Unlock className="size-3.5" />
            )}
            <span>{exclusiveTrapActive ? "Unlock Trap" : "Lock Scope"}</span>
          </Button>
          <Button
            type="button"
            size="xs"
            onClick={() => setCheatOpen(true)}
            className="gap-1.5 cursor-pointer"
          >
            <Keyboard className="size-3.5" />
            <span>Open Cheat Sheet</span>
          </Button>
        </div>
      }
    >
      <div className="p-4 space-y-3">
        <ShortcutScope
          name="demo-exclusive-trap"
          priority={90}
          exclusive={exclusiveTrapActive}
          active={exclusiveTrapActive}
          description="Exclusive modal trap demo"
          className={`rounded-lg border p-4 text-xs flex items-center justify-between gap-4 transition-colors ${
            exclusiveTrapActive
              ? "border-amber-500/50 bg-amber-500/10"
              : "border-border/80 bg-card"
          }`}
        >
          <div className="space-y-1">
            <div className="font-semibold flex items-center gap-2">
              <span>Exclusive Modal Trap (priority: 90)</span>
              <Badge
                variant={exclusiveTrapActive ? "destructive" : "secondary"}
                className="font-mono text-[10px]"
              >
                {exclusiveTrapActive ? "LOCKED" : "INACTIVE"}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              {exclusiveTrapActive
                ? "Lower-priority scopes are blocked. Press Esc to unlock."
                : "Enable Lock Scope to simulate a modal trapping all lower-priority bindings."}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono text-muted-foreground">
              Active Scopes: {inspector.activeScopes.length}
            </span>
          </div>
        </ShortcutScope>

        <ShortcutCheatSheetDialog
          open={cheatOpen}
          onOpenChange={setCheatOpen}
        />
      </div>
    </ComponentPreview>
  );
}

function ShortcutValidationCard() {
  const [testRows, setTestRows] = React.useState<ValidatableShortcutSpec[]>(
    INITIAL_VALIDATOR_ROWS,
  );
  const [draftCombo, setDraftCombo] = React.useState("mod+b");
  const [draftScope, setDraftScope] = React.useState("global");
  const [draftLabel, setDraftLabel] = React.useState("Custom Action");

  const validation = React.useMemo(
    () =>
      validateShortcutDefinitions(testRows, {
        platform: "any",
        scopePriorities: new Map([
          ["global", 0],
          ["table-zone", 30],
          ["form-zone", 40],
          ["peek-drawer", 100],
        ]),
      }),
    [testRows],
  );

  const handleAddValidationRule = () => {
    if (!draftCombo.trim() || !draftLabel.trim()) return;
    setTestRows((prev) => [
      ...prev,
      {
        id: `custom.${Date.now()}`,
        combo: draftCombo.trim(),
        label: draftLabel.trim(),
        scope: draftScope.trim() || "global",
      },
    ]);
  };

  return (
    <ComponentPreview
      code={VALIDATOR_CODE}
      codeTitle="validate-shortcuts.ts"
      toolbar={
        <div className="flex items-center gap-2">
          <Badge
            variant={validation.valid ? "secondary" : "destructive"}
            className="font-mono text-[10px]"
          >
            {validation.valid
              ? "VALID"
              : `${validation.conflicts.length} CONFLICTS`}
          </Badge>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => setTestRows(INITIAL_VALIDATOR_ROWS)}
            className="font-mono text-[10px] cursor-pointer"
          >
            Reset Samples
          </Button>
        </div>
      }
    >
      <div className="p-4 space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={draftCombo}
            onChange={(e) => setDraftCombo(e.target.value)}
            placeholder="Combo (e.g. mod+k, g i)"
            className="h-8 w-44 font-mono text-xs"
          />
          <Input
            value={draftScope}
            onChange={(e) => setDraftScope(e.target.value)}
            placeholder="Scope (e.g. global)"
            className="h-8 w-36 font-mono text-xs"
          />
          <Input
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            placeholder="Action Label"
            className="h-8 flex-1 min-w-40 text-xs"
          />
          <Button
            type="button"
            size="sm"
            onClick={handleAddValidationRule}
            className="h-8 gap-1 text-xs cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Add &amp; Validate</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-border/80 divide-y divide-border/60 bg-card">
            {testRows.map((row) => (
              <div
                key={row.id}
                className="px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-medium truncate">{row.label}</span>
                  <Badge variant="outline" className="font-mono text-[9px]">
                    {row.scope}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <KbdShortcut
                    combo={Array.isArray(row.combo) ? row.combo[0] : row.combo}
                    size="xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${row.label}`}
                    onClick={() =>
                      setTestRows((prev) => prev.filter((r) => r.id !== row.id))
                    }
                    className="text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-destructive">
                <ShieldAlert className="size-4" />
                <span>
                  Same-Scope Conflicts ({validation.conflicts.length})
                </span>
              </div>
              {validation.conflicts.length === 0 ? (
                <p className="text-[11px] text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="size-3.5" /> Zero same-scope overlaps
                  detected.
                </p>
              ) : (
                validation.conflicts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded bg-background/80 border border-destructive/20 p-2 font-mono text-[10px]"
                  >
                    <Badge variant="destructive" className="text-[9px] mr-1.5">
                      {c.kind}
                    </Badge>
                    {c.message}
                  </div>
                ))
              )}
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                <Layers className="size-4" />
                <span>
                  Cross-Scope Overrides / Shadows ({validation.shadows.length})
                </span>
              </div>
              {validation.shadows.map((s) => (
                <p
                  key={`${s.activeId}-${s.shadowedId}`}
                  className="font-mono text-[10px] text-muted-foreground"
                >
                  [{s.combo}] <strong>{s.activeScope}</strong> (p=
                  {s.activePriority}) overrides{" "}
                  <strong>{s.shadowedScope}</strong> (p={s.shadowedPriority})
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ComponentPreview>
  );
}

export function ShortcutsDemoPage() {
  return (
    <DocsPageLayout toc={TOC_ITEMS}>
      <DocsPageHeader
        category="Interaction Engine"
        title="Keyboard Shortcuts"
        description="Centralized hotkey registry with chord support, compile/runtime overlap detection, focus-scoped overrides, exclusive modal traps, and OS-aware keycaps."
        badges={[
          "useShortcut",
          "ShortcutScope",
          "KbdShortcut",
          "validateShortcutDefinitions",
        ]}
      />

      <DocsSection
        id="quick-start"
        title="Quick Start"
        description="Register scoped keyboard shortcuts with automatic cheat sheet discovery and OS-aware keycap rendering."
      >
        <DocsSteps>
          <DocsStep
            step={1}
            title="Import hooks and scope primitives"
            description="Shortcut registration hooks live in @/hooks/use-shortcut while UI primitives live in @/components/engine/shortcuts."
          >
            <DocsCodeBlock
              code={QUICK_START_IMPORTS}
              language="tsx"
              title="imports.tsx"
              lineNumbers={false}
            />
          </DocsStep>
          <DocsStep
            step={2}
            title="Register a shortcut with useShortcut()"
            description="Bindings automatically clean up on unmount and register in the global cheat sheet."
          >
            <DocsCodeBlock
              code={QUICK_START_REGISTER}
              language="tsx"
              title="shortcuts.ts"
            />
          </DocsStep>
          <DocsStep
            step={3}
            title="Define a ShortcutScope boundary"
            description="Wrap panels, forms, or drawers in ShortcutScope so identical key combos resolve cleanly by focus and priority."
          >
            <DocsCodeBlock
              code={QUICK_START_SCOPE}
              language="tsx"
              title="editor.tsx"
              lineNumbers={false}
            />
          </DocsStep>
        </DocsSteps>
      </DocsSection>

      <DocsSection
        id="scoped-overrides"
        title="Scoped Overrides"
        description="Two adjacent zones can safely share the exact same key combo (Mod+S) using focus-activated ShortcutScope containers."
      >
        <ScopedOverridesPreview />
      </DocsSection>

      <DocsSection
        id="exclusive-trap"
        title="Exclusive Scope & Cheat Sheet"
        description="Modals and drawers can lock lower-priority scopes with exclusive={true}, while ShortcutCheatSheetDialog lists all active bindings."
      >
        <ExclusiveTrapPreview />
      </DocsSection>

      <DocsSection
        id="overlap-validator"
        title="Overlap & Shadow Validator"
        description="Detects EXACT, MODIFIER_ALIAS (mod+k vs meta+k), and CHORD_PREFIX (g vs g i) collisions versus intentional cross-scope shadows."
      >
        <ShortcutValidationCard />
        <DocsCallout title="Static CI Validation">
          Run <code>validateShortcutDefinitions()</code> in unit tests or build
          checks to catch accidental same-scope key collisions before shipping.
        </DocsCallout>
      </DocsSection>

      <DocsSection
        id="api-reference"
        title="API Reference"
        description="Props and options for useShortcut, ShortcutScope, and KbdShortcut."
      >
        <div className="space-y-8">
          <DocsApiTable
            title="useShortcut(options)"
            subtitle="Registers a reactive keyboard binding in the global ShortcutRegistry."
            rows={SHORTCUT_HOOK_ROWS}
          />
          <DocsApiTable
            title="ShortcutScope & KbdShortcut Props"
            subtitle="Scope boundary container and OS-aware keycap components."
            rows={SCOPE_AND_KBD_ROWS}
          />
        </div>
      </DocsSection>

      <DocsPager
        prev={{ label: "Charts & Streaming", to: "/docs/realtime-charts" }}
      />
    </DocsPageLayout>
  );
}
