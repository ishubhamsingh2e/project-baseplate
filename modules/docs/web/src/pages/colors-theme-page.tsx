import * as React from "react";
import {
  AppIcon,
  Badge,
  Button,
  Input,
  MaterialSheet,
  MaterialSheetClose,
  MaterialSheetContent,
  MaterialSheetDescription,
  MaterialSheetFooter,
  MaterialSheetHeader,
  MaterialSheetTitle,
  MaterialSheetTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  WorkspacePageLayout,
  toast,
} from "@platform/ui";
import {
  ArrowCounterClockwise,
  Check,
  CheckCircle,
  Copy,
  FileCss,
  Info,
  MagnifyingGlass,
  Play,
  Warning,
  XCircle,
} from "@phosphor-icons/react";
import {
  ALL_COLOR_TOKENS,
  CONTRAST_PAIRS,
  MOTION_CSS,
  RADIUS_PRESETS,
  SHADCN_PRESETS,
  TOKEN_GROUPS,
  buildColorsCss,
  buildOverridesCss,
  buildThemeCss,
  type ShadcnThemePreset,
  type TokenGroup,
} from "./colors-theme-data";

let sharedSamplingCtx: CanvasRenderingContext2D | null = null;

function getColorSamplingContext(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!sharedSamplingCtx) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    sharedSamplingCtx = canvas.getContext("2d", {
      willReadFrequently: true,
    });
  }
  return sharedSamplingCtx;
}

function resolveCssColorToRgba(
  cssVar: string,
  canvasCtx: CanvasRenderingContext2D | null,
): [number, number, number, number] {
  if (typeof window === "undefined" || !canvasCtx) return [0, 0, 0, 1];
  const probe = document.createElement("span");
  probe.style.color = `var(${cssVar})`;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const computed = getComputedStyle(probe).color;
  probe.remove();

  canvasCtx.clearRect(0, 0, 1, 1);
  canvasCtx.fillStyle = "#000000";
  canvasCtx.fillStyle = computed;
  canvasCtx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = canvasCtx.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")
  );
}

function relativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(
  fg: [number, number, number, number],
  bg: [number, number, number, number],
): number {
  const l1 = relativeLuminance(fg[0], fg[1], fg[2]);
  const l2 = relativeLuminance(bg[0], bg[1], bg[2]);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function ratingForRatio(ratio: number): {
  label: string;
  pass: boolean;
  variant: "default" | "secondary" | "outline" | "destructive";
} {
  if (ratio >= 7) return { label: "AAA", pass: true, variant: "default" };
  if (ratio >= 4.5) return { label: "AA", pass: true, variant: "secondary" };
  if (ratio >= 3)
    return { label: "AA Large", pass: true, variant: "outline" };
  return { label: "Fail", pass: false, variant: "destructive" };
}

function CssFilesSheet({
  isDark,
  overrideCount,
  activeCssTab,
  setActiveCssTab,
  cssFiles,
  copiedKey,
  copyText,
}: {
  isDark: boolean;
  overrideCount: number;
  activeCssTab: string;
  setActiveCssTab: (tab: string) => void;
  cssFiles: {
    theme: string;
    colors: string;
    motion: string;
    overrides: string;
  };
  copiedKey: string | null;
  copyText: (text: string, key: string) => void;
}) {
  return (
    <MaterialSheet>
      <MaterialSheetTrigger
        render={
          <Button type="button" variant="outline" className="gap-1.5" />
        }
      >
        <AppIcon icon={FileCss} size="sm" color="inherit" />
        <span>CSS Files</span>
      </MaterialSheetTrigger>
      <MaterialSheetContent side="right">
        <MaterialSheetHeader>
          <MaterialSheetTitle>Platform Stylesheets</MaterialSheetTitle>
          <MaterialSheetDescription>
            Live CSS output reflecting your active in-memory edits (
            {isDark ? ".dark" : ":root"}). Copy any stylesheet directly.
          </MaterialSheetDescription>
        </MaterialSheetHeader>

        <Tabs
          value={activeCssTab}
          onValueChange={setActiveCssTab}
          className="flex min-h-0 flex-1 flex-col p-5"
        >
          <div className="pb-3">
            <TabsList>
              <TabsTrigger value="theme">theme.css</TabsTrigger>
              <TabsTrigger value="colors">colors.css</TabsTrigger>
              <TabsTrigger value="motion">motion.css</TabsTrigger>
              <TabsTrigger value="overrides">
                Overrides{overrideCount > 0 ? ` (${overrideCount})` : ""}
              </TabsTrigger>
            </TabsList>
          </div>

          {(["theme", "colors", "motion", "overrides"] as const).map(
            (tabKey) => (
              <TabsContent
                key={tabKey}
                value={tabKey}
                className="mt-0 min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-surface-sunken p-3"
              >
                <pre className="font-mono text-[11px] leading-relaxed text-foreground whitespace-pre">
                  <code>{cssFiles[tabKey]}</code>
                </pre>
              </TabsContent>
            ),
          )}
        </Tabs>

        <MaterialSheetFooter>
          <MaterialSheetClose
            render={<Button type="button" variant="outline" />}
          >
            Close
          </MaterialSheetClose>
          <Button
            type="button"
            onClick={() =>
              copyText(
                cssFiles[activeCssTab as keyof typeof cssFiles],
                `sheet-${activeCssTab}`,
              )
            }
            className="gap-1.5"
          >
            <AppIcon
              icon={copiedKey === `sheet-${activeCssTab}` ? Check : Copy}
              size="sm"
              color="inherit"
            />
            <span>Copy File</span>
          </Button>
        </MaterialSheetFooter>
      </MaterialSheetContent>
    </MaterialSheet>
  );
}

function ColorsStudioToolbar({
  basePresets,
  accentPresets,
  activeBasePreset,
  activeAccentPreset,
  onClearAccent,
  radiusOverride,
  applyPreset,
  applyRadius,
}: {
  basePresets: ShadcnThemePreset[];
  accentPresets: ShadcnThemePreset[];
  activeBasePreset: string;
  activeAccentPreset: string;
  onClearAccent: () => void;
  radiusOverride: string;
  applyPreset: (preset: ShadcnThemePreset) => void;
  applyRadius: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs">
      <div className="flex items-center gap-2">
        <span className="font-medium text-muted-foreground">Base</span>
        <Select
          value={activeBasePreset}
          onValueChange={(val) => {
            const preset = basePresets.find((p) => p.id === val);
            if (preset) applyPreset(preset);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {basePresets.map((preset) => (
              <SelectItem key={preset.id} value={preset.id}>
                <span
                  className="size-2.5 shrink-0 rounded-full border border-border/80"
                  style={{ background: preset.swatch }}
                />
                <span>{preset.name}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-2">
        <span className="font-medium text-muted-foreground">Accent</span>
        <Select
          value={activeAccentPreset || "none"}
          onValueChange={(val) => {
            if (val === "none") {
              onClearAccent();
              const base = basePresets.find((p) => p.id === activeBasePreset);
              if (base) applyPreset(base);
              return;
            }
            const preset = accentPresets.find((p) => p.id === val);
            if (preset) applyPreset(preset);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">None (Base)</SelectItem>
            {accentPresets.map((preset) => (
              <SelectItem key={preset.id} value={preset.id}>
                <span
                  className="size-2.5 shrink-0 rounded-full border border-border/80"
                  style={{ background: preset.swatch }}
                />
                <span>{preset.name}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-2">
        <span className="font-medium text-muted-foreground">Radius</span>
        <Select
          value={radiusOverride || "0.45rem"}
          onValueChange={(val) => {
            if (val) applyRadius(val);
          }}
        >
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RADIUS_PRESETS.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label} ({r.value})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function ColorTokensPanel({
  search,
  setSearch,
  groupFilter,
  setGroupFilter,
  filteredTokens,
  isDark,
  computedHexMap,
  overrides,
  applyVar,
  resetVar,
}: {
  search: string;
  setSearch: (val: string) => void;
  groupFilter: "all" | TokenGroup;
  setGroupFilter: (val: "all" | TokenGroup) => void;
  filteredTokens: typeof ALL_COLOR_TOKENS;
  isDark: boolean;
  computedHexMap: Record<string, string>;
  overrides: Record<string, string>;
  applyVar: (cssVar: string, value: string) => void;
  resetVar: (cssVar: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[200px] flex-1">
          <AppIcon
            icon={MagnifyingGlass}
            size="sm"
            color="muted"
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tokens (e.g. primary, icon, surface)..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <span className="text-[11px] text-muted-foreground">
          {filteredTokens.length} of {ALL_COLOR_TOKENS.length} tokens
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {TOKEN_GROUPS.map((grp) => (
          <Button
            key={grp.id}
            type="button"
            variant={groupFilter === grp.id ? "secondary" : "ghost"}
            onClick={() => setGroupFilter(grp.id)}
          >
            {grp.label}
          </Button>
        ))}
      </div>

      <div className="divide-y divide-border rounded-lg border border-border bg-background">
        {filteredTokens.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            No CSS color variables match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          filteredTokens.map((tok) => {
            const defaultVal = isDark ? tok.darkDefault : tok.lightDefault;
            const currentHex = computedHexMap[tok.cssVar] ?? "#000000";
            const rawVal = overrides[tok.cssVar] ?? defaultVal;
            const isModified = tok.cssVar in overrides;

            return (
              <div
                key={tok.cssVar}
                className="flex flex-wrap items-center gap-2.5 px-3 py-2 sm:flex-nowrap"
              >
                <input
                  type="color"
                  aria-label={tok.label}
                  value={currentHex}
                  onChange={(e) => applyVar(tok.cssVar, e.target.value)}
                  className="size-7 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-foreground">
                      {tok.label}
                    </span>
                    {tok.derived && !isModified && (
                      <span className="rounded bg-muted px-1 py-0.2 font-mono text-[9px] text-muted-foreground">
                        derived
                      </span>
                    )}
                    {isModified && (
                      <span className="rounded bg-primary/15 px-1 py-0.2 font-mono text-[9px] text-foreground">
                        edited
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <code className="truncate font-mono">{tok.cssVar}</code>
                    <span className="hidden truncate sm:inline">
                      &middot; {tok.usage}
                    </span>
                  </div>
                </div>

                <div className="flex w-full items-center gap-1 sm:w-52 shrink-0">
                  <Input
                    value={rawVal}
                    onChange={(e) => applyVar(tok.cssVar, e.target.value)}
                    className="h-7 font-mono text-[11px]"
                  />
                  {isModified && (
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      onClick={() => resetVar(tok.cssVar)}
                      title={`Reset ${tok.cssVar}`}
                    >
                      <AppIcon
                        icon={ArrowCounterClockwise}
                        size="xs"
                        color="inherit"
                      />
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

interface ContrastRow {
  label: string;
  fgVar: string;
  bgVar: string;
  ratio: number;
  rating: {
    label: string;
    pass: boolean;
    variant: "default" | "secondary" | "outline" | "destructive";
  };
}

function ColorStudioPreviewPanel({
  isDark,
  motionTick,
  onReplayMotion,
  contrastRows,
  passingContrastCount,
}: {
  isDark: boolean;
  motionTick: number;
  onReplayMotion: () => void;
  contrastRows: ContrastRow[];
  passingContrastCount: number;
}) {
  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-lg border border-border bg-background p-4">
        <div className="flex items-center justify-between border-b border-border pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Live Component &amp; Surface Preview
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Reflects Shadcn, Icon, Status &amp; Motion tokens in real time
            </p>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {isDark ? ".dark" : ":root"}
          </Badge>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Controls &amp; Typography
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary Action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="destructive">Destructive</Button>
            <Badge>Badge</Badge>
            <Badge variant="secondary">Muted Pill</Badge>
          </div>
          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
            <Input placeholder="Input border & ring preview" />
            <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-1.5 text-xs text-card-foreground">
              <span>Card surface</span>
              <span className="text-muted-foreground">Muted text</span>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Semantic Status &amp; Icon Variables
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div
              className="flex items-center gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs"
              style={{
                backgroundColor: "var(--success-container)",
                color: "var(--foreground)",
              }}
            >
              <AppIcon icon={CheckCircle} color="success" weight="fill" />
              <span className="truncate font-medium">Success state</span>
            </div>
            <div
              className="flex items-center gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs"
              style={{
                backgroundColor: "var(--warning-container)",
                color: "var(--foreground)",
              }}
            >
              <AppIcon icon={Warning} color="warning" weight="fill" />
              <span className="truncate font-medium">Warning alert</span>
            </div>
            <div
              className="flex items-center gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs"
              style={{
                backgroundColor: "var(--info-container)",
                color: "var(--foreground)",
              }}
            >
              <AppIcon icon={Info} color="info" weight="fill" />
              <span className="truncate font-medium">Info notice</span>
            </div>
            <div
              className="flex items-center gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs"
              style={{
                backgroundColor: "var(--danger-container)",
                color: "var(--foreground)",
              }}
            >
              <AppIcon icon={XCircle} color="danger" weight="fill" />
              <span className="truncate font-medium">Danger state</span>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Motion &amp; State Layers
            </p>
            <Button
              type="button"
              variant="ghost"
              onClick={onReplayMotion}
              className="gap-1"
            >
              <AppIcon icon={Play} size="xs" weight="fill" color="inherit" />
              <span>Replay</span>
            </Button>
          </div>
          <div
            key={motionTick}
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            <div className="rounded border border-border bg-surface-elevated p-2 font-mono text-[10px] animate-motion-enter">
              motion-enter
            </div>
            <div className="rounded border border-border bg-surface-elevated p-2 font-mono text-[10px] animate-motion-shared-axis-x">
              axis-x
            </div>
            <div className="rounded border border-border bg-surface-elevated p-2 font-mono text-[10px] animate-motion-shared-axis-y">
              axis-y
            </div>
            <div className="rounded border border-border bg-surface-elevated p-2 font-mono text-[10px] animate-motion-fade-through">
              fade-through
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              className="state-layer cursor-pointer rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              Primary State Layer
            </button>
            <button
              type="button"
              className="state-layer cursor-pointer rounded-md border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground"
            >
              Secondary State Layer
            </button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              WCAG 2.1 Contrast Ratings
            </h2>
            <p className="text-[11px] text-muted-foreground">
              AA &ge; 4.5:1 normal text &middot; &ge; 3.0:1 large/icons
              &middot; AAA &ge; 7.0:1
            </p>
          </div>
          <Badge
            variant={
              passingContrastCount === contrastRows.length
                ? "secondary"
                : "destructive"
            }
            className="text-[10px]"
          >
            {passingContrastCount}/{contrastRows.length} Passing
          </Badge>
        </div>

        <div className="divide-y divide-border">
          {contrastRows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 px-4 py-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="flex h-7 w-11 shrink-0 items-center justify-center rounded border border-border/80 text-[11px] font-semibold"
                  style={{
                    backgroundColor: `var(${row.bgVar})`,
                    color: `var(${row.fgVar})`,
                  }}
                >
                  Aa
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {row.label}
                  </p>
                  <p className="truncate font-mono text-[10px] text-muted-foreground">
                    {row.fgVar} / {row.bgVar}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-xs font-semibold text-foreground">
                  {row.ratio.toFixed(2)}:1
                </span>
                <Badge
                  variant={row.rating.variant}
                  className="min-w-14 justify-center text-[10px]"
                >
                  {row.rating.label}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ColorsThemePage() {
  const [overrides, setOverrides] = React.useState<Record<string, string>>({});
  const [radiusOverride, setRadiusOverride] = React.useState<string>("");
  const [activeBasePreset, setActiveBasePreset] = React.useState<string>("amber-default");
  const [activeAccentPreset, setActiveAccentPreset] = React.useState<string>("");
  const [isDark, setIsDark] = React.useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );
  const [search, setSearch] = React.useState("");
  const [groupFilter, setGroupFilter] = React.useState<"all" | TokenGroup>("all");
  const [motionTick, setMotionTick] = React.useState(0);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [activeCssTab, setActiveCssTab] = React.useState("theme");

  const applyVar = React.useCallback((cssVar: string, value: string) => {
    setOverrides((prev) => ({ ...prev, [cssVar]: value }));
    document.documentElement.style.setProperty(cssVar, value);
  }, []);

  const resetVar = React.useCallback((cssVar: string) => {
    document.documentElement.style.removeProperty(cssVar);
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[cssVar];
      return next;
    });
  }, []);

  const applyPreset = React.useCallback(
    (preset: ShadcnThemePreset, targetDark = isDark) => {
      const vars = targetDark ? preset.dark : preset.light;
      if (preset.kind === "base") {
        setActiveBasePreset(preset.id);
      } else {
        setActiveAccentPreset(preset.id);
      }
      setOverrides((prev) => ({ ...prev, ...vars }));
      Object.entries(vars).forEach(([k, v]) => {
        document.documentElement.style.setProperty(k, v);
      });
    },
    [isDark],
  );

  const applyRadius = React.useCallback((value: string) => {
    setRadiusOverride(value);
    document.documentElement.style.setProperty("--radius", value);
  }, []);

  const resetAll = React.useCallback(() => {
    Object.keys(overrides).forEach((k) => {
      document.documentElement.style.removeProperty(k);
    });
    document.documentElement.style.removeProperty("--radius");
    setOverrides({});
    setRadiusOverride("");
    setActiveBasePreset("amber-default");
    setActiveAccentPreset("");
    toast.success("Reverted all in-memory color overrides");
  }, [overrides]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const copyText = React.useCallback((text: string, key: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
    toast.success("Copied to clipboard");
  }, []);

  const computedHexMap = React.useMemo(() => {
    const ctx = getColorSamplingContext();
    const map: Record<string, string> = {};
    ALL_COLOR_TOKENS.forEach((t) => {
      const [r, g, b] = resolveCssColorToRgba(t.cssVar, ctx);
      map[t.cssVar] = rgbToHex(r, g, b);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrides, isDark]);

  const contrastRows = React.useMemo(() => {
    const ctx = getColorSamplingContext();
    return CONTRAST_PAIRS.map((pair) => {
      const fg = resolveCssColorToRgba(pair.fgVar, ctx);
      const bg = resolveCssColorToRgba(pair.bgVar, ctx);
      const ratio = contrastRatio(fg, bg);
      return {
        ...pair,
        ratio,
        rating: ratingForRatio(ratio),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrides, isDark]);

  const filteredTokens = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_COLOR_TOKENS.filter((tok) => {
      if (groupFilter !== "all" && tok.group !== groupFilter) return false;
      if (!q) return true;
      return (
        tok.label.toLowerCase().includes(q) ||
        tok.cssVar.toLowerCase().includes(q) ||
        tok.usage.toLowerCase().includes(q)
      );
    });
  }, [search, groupFilter]);

  const cssFiles = React.useMemo(
    () => ({
      theme: buildThemeCss(overrides, radiusOverride, isDark),
      colors: buildColorsCss(overrides, isDark),
      motion: MOTION_CSS,
      overrides: buildOverridesCss(overrides, radiusOverride, isDark),
    }),
    [overrides, radiusOverride, isDark],
  );

  const overrideCount =
    Object.keys(overrides).length + (radiusOverride ? 1 : 0);
  const passingContrastCount = contrastRows.filter((r) => r.rating.pass).length;
  const basePresets = SHADCN_PRESETS.filter((p) => p.kind === "base");
  const accentPresets = SHADCN_PRESETS.filter((p) => p.kind === "accent");

  return (
    <WorkspacePageLayout
      title="Colors & Motion Studio"
      subtitle="Modify any Shadcn, icon, status, or derived CSS variable live. Edits stay in memory only and reset on reload."
      contentClassName="p-4 sm:p-6"
      statusBadge={
        overrideCount > 0
          ? { label: `${overrideCount} modified`, variant: "secondary" }
          : { label: "In-Memory", variant: "secondary" }
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <CssFilesSheet
            isDark={isDark}
            overrideCount={overrideCount}
            activeCssTab={activeCssTab}
            setActiveCssTab={setActiveCssTab}
            cssFiles={cssFiles}
            copiedKey={copiedKey}
            copyText={copyText}
          />

          <Button
            type="button"
            variant="ghost"
            onClick={resetAll}
            disabled={overrideCount === 0}
            className="gap-1.5"
          >
            <AppIcon icon={ArrowCounterClockwise} size="sm" color="inherit" />
            <span>Reset</span>
          </Button>
        </div>
      }
      toolbar={
        <ColorsStudioToolbar
          basePresets={basePresets}
          accentPresets={accentPresets}
          activeBasePreset={activeBasePreset}
          activeAccentPreset={activeAccentPreset}
          onClearAccent={() => setActiveAccentPreset("")}
          radiusOverride={radiusOverride}
          applyPreset={applyPreset}
          applyRadius={applyRadius}
        />
      }
      splitRatio="6-6"
      left={
        <ColorTokensPanel
          search={search}
          setSearch={setSearch}
          groupFilter={groupFilter}
          setGroupFilter={setGroupFilter}
          filteredTokens={filteredTokens}
          isDark={isDark}
          computedHexMap={computedHexMap}
          overrides={overrides}
          applyVar={applyVar}
          resetVar={resetVar}
        />
      }
      right={
        <ColorStudioPreviewPanel
          isDark={isDark}
          motionTick={motionTick}
          onReplayMotion={() => setMotionTick((t) => t + 1)}
          contrastRows={contrastRows}
          passingContrastCount={passingContrastCount}
        />
      }
    />
  );
}
