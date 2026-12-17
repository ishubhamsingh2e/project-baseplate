import * as React from "react";
import { parseAsBoolean, useQueryState } from "nuqs";
import {
  AppIcon,
  Badge,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelFooter,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  FormEngine,
  Input,
  KbdShortcut,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  WorkspacePageLayout,
  toast,
  useShortcuts,
  type FormEngineHandle,
  type FormFieldConfig,
} from "@platform/ui";
import { executeGraphQL, getCSRFCookie } from "@platform/web-sdk";
import {
  ArrowClockwise,
  Check,
  Copy,
  FileCode,
  MagnifyingGlass,
  Play,
  ShieldCheck,
} from "@phosphor-icons/react";
import {
  HighlightedCode,
  HighlightedCodeEditor,
} from "../components/highlighted-code";

interface ArgDoc {
  name: string;
  type: string;
  description?: string;
  defaultValue?: string;
}

interface FieldDoc {
  name: string;
  type: string;
  description?: string;
  permission?: string;
  args?: ArgDoc[];
}

interface TypeDoc {
  name: string;
  kind: string;
  description?: string;
  fields?: FieldDoc[];
  enumValues?: string[];
}

interface ModuleSchemaDoc {
  moduleId: string;
  endpoint: string;
  queries: FieldDoc[];
  mutations: FieldDoc[];
  subscriptions: FieldDoc[];
  types: TypeDoc[];
  sdl: string;
}

function buildOperationTemplate(
  opType: "query" | "mutation" | "subscription",
  field: FieldDoc,
  types: TypeDoc[],
): { query: string; variables: string } {
  const args = field.args ?? [];
  const varDefs = args.map((a) => `$${a.name}: ${a.type}`).join(", ");
  const argPass = args.map((a) => `${a.name}: $${a.name}`).join(", ");

  const baseTypeName = field.type.replace(/[[\]!]/g, "");
  const matchedType = types.find((t) => t.name === baseTypeName);
  let selectionSet = "";
  if (matchedType?.fields && matchedType.fields.length > 0) {
    const scalarFields = matchedType.fields
      .filter((f) => {
        const inner = f.type.replace(/[[\]!]/g, "");
        return !types.some(
          (t) => t.name === inner && t.fields && t.fields.length > 0,
        );
      })
      .slice(0, 8)
      .map((f) => `    ${f.name}`);
    if (scalarFields.length > 0) {
      selectionSet = ` {\n${scalarFields.join("\n")}\n  }`;
    }
  }

  const header = varDefs ? `${opType} (${varDefs})` : opType;
  const call = argPass ? `${field.name}(${argPass})` : field.name;
  const query = `${header} {\n  ${call}${selectionSet}\n}`;

  const varsObj: Record<string, unknown> = {};
  args.forEach((a) => {
    const raw = a.type.replace(/[[\]!]/g, "");
    if (a.type.startsWith("[")) varsObj[a.name] = [];
    else if (raw === "Int" || raw === "Float") varsObj[a.name] = 0;
    else if (raw === "Boolean") varsObj[a.name] = false;
    else varsObj[a.name] = "";
  });

  return {
    query,
    variables: JSON.stringify(varsObj, null, 2),
  };
}

function GraphqlSdlSidePanel({
  activeModule,
  copiedKey,
  onCopy,
  onClose,
}: {
  activeModule: ModuleSchemaDoc;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  onClose: () => void;
}) {
  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={onClose}>
        <DockedSidePanelTitle>
          {activeModule.moduleId}.graphqls
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          Endpoint: POST {activeModule.endpoint}
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody>
        <div className="overflow-auto rounded-lg border border-border bg-surface-sunken p-3">
          <HighlightedCode code={activeModule.sdl} language="graphql" />
        </div>
      </DockedSidePanelBody>
      <DockedSidePanelFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button
          type="button"
          onClick={() => onCopy(activeModule.sdl, "graphql-sdl")}
          className="gap-1.5"
        >
          <AppIcon
            icon={copiedKey === "graphql-sdl" ? Check : Copy}
            size="sm"
            color="inherit"
          />
          <span>Copy SDL</span>
        </Button>
      </DockedSidePanelFooter>
    </DockedSidePanel>
  );
}

function GraphqlOperationsList({
  section,
  selectedModuleId,
  visibleOperations,
  visibleTypes,
  onLoadField,
}: {
  section: "queries" | "mutations" | "subscriptions" | "types";
  selectedModuleId: string;
  visibleOperations: Array<{ module: ModuleSchemaDoc; field: FieldDoc }>;
  visibleTypes: Array<{ module: ModuleSchemaDoc; type: TypeDoc }>;
  onLoadField: (
    mod: ModuleSchemaDoc,
    opType: "query" | "mutation" | "subscription",
    field: FieldDoc,
  ) => void;
}) {
  if (section === "types") {
    if (visibleTypes.length === 0) {
      return (
        <div className="p-6 text-center text-xs text-muted-foreground">
          No types found.
        </div>
      );
    }
    return visibleTypes.map(({ module: mod, type: t }) => (
      <div key={`${mod.moduleId}:${t.name}`} className="space-y-1 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {selectedModuleId === "all" && (
              <Badge variant="secondary" className="font-mono text-[10px]">
                {mod.moduleId}
              </Badge>
            )}
            <code className="font-mono text-xs font-semibold text-foreground">
              {t.name}
            </code>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {t.kind}
          </Badge>
        </div>
        {t.fields && t.fields.length > 0 && (
          <div className="space-y-0.5 pl-2 border-l border-border">
            {t.fields.map((f) => (
              <div
                key={f.name}
                className="font-mono text-[11px] text-muted-foreground"
              >
                <span className="text-foreground">{f.name}</span>: {f.type}
              </div>
            ))}
          </div>
        )}
        {t.enumValues && t.enumValues.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {t.enumValues.map((ev) => (
              <code
                key={ev}
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground"
              >
                {ev}
              </code>
            ))}
          </div>
        )}
      </div>
    ));
  }

  if (visibleOperations.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-muted-foreground">
        No {section} defined.
      </div>
    );
  }

  const opType =
    section === "queries"
      ? "query"
      : section === "mutations"
        ? "mutation"
        : "subscription";

  return visibleOperations.map(({ module: mod, field }) => (
    <div key={`${mod.moduleId}:${field.name}`} className="px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          {selectedModuleId === "all" && (
            <Badge
              variant="secondary"
              className="mr-1.5 font-mono text-[10px]"
            >
              {mod.moduleId}
            </Badge>
          )}
          <code className="font-mono text-xs font-semibold text-foreground break-all">
            {field.name}
            {field.args && field.args.length > 0
              ? `(${field.args.map((a) => `${a.name}: ${a.type}`).join(", ")})`
              : ""}
          </code>
          <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
            : {field.type}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => onLoadField(mod, opType, field)}
        >
          Load
        </Button>
      </div>
      {field.description && (
        <p className="text-[11px] text-muted-foreground">{field.description}</p>
      )}
      {field.permission && (
        <div className="flex items-center gap-1 pt-0.5">
          <AppIcon icon={ShieldCheck} size="xs" color="primary" />
          <code className="font-mono text-[10px] text-muted-foreground">
            @requires(&quot;{field.permission}&quot;)
          </code>
        </div>
      )}
    </div>
  ));
}

function GraphqlOperationsCatalog({
  searchInputRef,
  search,
  setSearch,
  modules,
  selectedModuleId,
  onSelectModule,
  section,
  setSection,
  sectionCounts,
  loading,
  activeModule,
  visibleOperations,
  visibleTypes,
  onLoadField,
}: {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  search: string;
  setSearch: (val: string) => void;
  modules: ModuleSchemaDoc[];
  selectedModuleId: string;
  onSelectModule: (val: string) => void;
  section: "queries" | "mutations" | "subscriptions" | "types";
  setSection: (val: "queries" | "mutations" | "subscriptions" | "types") => void;
  sectionCounts: {
    queries: number;
    mutations: number;
    subscriptions: number;
    types: number;
  };
  loading: boolean;
  activeModule: ModuleSchemaDoc | undefined;
  visibleOperations: Array<{ module: ModuleSchemaDoc; field: FieldDoc }>;
  visibleTypes: Array<{ module: ModuleSchemaDoc; type: TypeDoc }>;
  onLoadField: (
    mod: ModuleSchemaDoc,
    opType: "query" | "mutation" | "subscription",
    field: FieldDoc,
  ) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <AppIcon
            icon={MagnifyingGlass}
            size="sm"
            color="muted"
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
          />
          <Input
            ref={searchInputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search operations, types, permissions..."
            className="h-8 pl-8 pr-9 text-xs"
          />
          <KbdShortcut
            combo="/"
            size="xs"
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
          />
        </div>
        {modules.length > 0 && (
          <Select
            value={selectedModuleId}
            onValueChange={(val) => {
              if (val) onSelectModule(val);
            }}
          >
            <SelectTrigger className="h-8! data-[size=default]:h-8 w-full sm:w-36 shrink-0 font-mono">
              <SelectValue placeholder="Module" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="font-mono">
                all
              </SelectItem>
              {modules.map((m) => (
                <SelectItem
                  key={m.moduleId}
                  value={m.moduleId}
                  className="font-mono"
                >
                  {m.moduleId}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <Tabs
        value={section}
        onValueChange={(v) =>
          setSection(v as "queries" | "mutations" | "subscriptions" | "types")
        }
      >
        <TabsList className="justify-start max-w-full overflow-x-auto no-scrollbar">
          <TabsTrigger value="queries">
            Queries ({sectionCounts.queries})
          </TabsTrigger>
          <TabsTrigger value="mutations">
            Mutations ({sectionCounts.mutations})
          </TabsTrigger>
          <TabsTrigger value="subscriptions">
            Subs ({sectionCounts.subscriptions})
          </TabsTrigger>
          <TabsTrigger value="types">Types ({sectionCounts.types})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="divide-y divide-border rounded-lg border border-border bg-background">
        {loading && !activeModule ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            Loading GraphQL schemas...
          </div>
        ) : (
          <GraphqlOperationsList
            section={section}
            selectedModuleId={selectedModuleId}
            visibleOperations={visibleOperations}
            visibleTypes={visibleTypes}
            onLoadField={onLoadField}
          />
        )}
      </div>
    </div>
  );
}

function GraphqlPlaygroundRightPanel({
  activeModule,
  formRef,
  graphqlFields,
  initialTemplate,
  responseState,
  copiedKey,
  onCopy,
  onExecute,
}: {
  activeModule: ModuleSchemaDoc | undefined;
  formRef: React.RefObject<FormEngineHandle<{
    query: string;
    variables: string;
  }> | null>;
  graphqlFields: FormFieldConfig<{ query: string; variables: string }>[];
  initialTemplate: { query: string; variables: string };
  responseState: { status: number; durationMs: number; body: string } | null;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  onExecute: (values: { query: string; variables: string }) => Promise<void>;
}) {
  return (
    <div className="space-y-4 rounded-lg border border-border bg-background p-4">
      <FormEngine<any, { query: string; variables: string }>
        key={activeModule?.moduleId ?? "default"}
        formRef={formRef}
        view="plain"
        density="compact"
        columns={1}
        syncWithUrl={false}
        fields={graphqlFields}
        defaultValues={initialTemplate}
        onSubmit={async ({ data }) => onExecute(data)}
        footer={() => null}
      />

      {responseState && (
        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Response
              </span>
              <Badge
                variant={
                  responseState.status >= 200 && responseState.status < 300
                    ? "secondary"
                    : "destructive"
                }
                className="font-mono text-[10px]"
              >
                HTTP {responseState.status}
              </Badge>
              <span className="font-mono text-[11px] text-muted-foreground">
                {responseState.durationMs}ms
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onCopy(responseState.body, "gql-response")}
              className="gap-1"
            >
              <AppIcon
                icon={copiedKey === "gql-response" ? Check : Copy}
                size="xs"
                color="inherit"
              />
              <span>Copy</span>
            </Button>
          </div>
          <div className="max-h-96 overflow-auto rounded-lg border border-border bg-surface-sunken p-3">
            <HighlightedCode
              code={responseState.body}
              language="json"
              className="whitespace-pre-wrap wrap-break-word"
            />
          </div>
        </div>
      )}
    </div>
  );
}

const GRAPHQL_DOCS_QUERY = `query GraphQLDocs {
  graphqlDocs {
    moduleId
    endpoint
    sdl
    queries {
      name
      type
      description
      permission
      args {
        name
        type
        description
        defaultValue
      }
    }
    mutations {
      name
      type
      description
      permission
      args {
        name
        type
        description
        defaultValue
      }
    }
    subscriptions {
      name
      type
      description
      permission
      args {
        name
        type
        description
        defaultValue
      }
    }
    types {
      name
      kind
      description
      enumValues
      fields {
        name
        type
        description
        permission
        args {
          name
          type
          description
          defaultValue
        }
      }
    }
  }
}`;

function useGraphqlExplorerState() {
  const [modules, setModules] = React.useState<ModuleSchemaDoc[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedModuleId, setSelectedModuleId] = React.useState<string>("all");
  const [targetModuleId, setTargetModuleId] = React.useState<string>("");
  const [section, setSection] = React.useState<
    "queries" | "mutations" | "subscriptions" | "types"
  >("queries");
  const [search, setSearch] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  useShortcuts([
    {
      id: "graphql-explorer-search",
      combo: "/",
      label: "Focus GraphQL schema search",
      category: "GraphQL Explorer",
      scope: "page",
      handler: () => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      },
    },
  ]);

  const formRef =
    React.useRef<FormEngineHandle<{ query: string; variables: string }>>(null);
  const [responseState, setResponseState] = React.useState<{
    status: number;
    durationMs: number;
    body: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [executing, setExecuting] = React.useState(false);
  const [showSdl, setShowSdl] = useQueryState(
    "sdl",
    parseAsBoolean.withDefault(false),
  );

  const loadSchemas = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await executeGraphQL<{ graphqlDocs: ModuleSchemaDoc[] }>(
        "system",
        GRAPHQL_DOCS_QUERY,
      );
      const list = data.graphqlDocs ?? [];
      setModules(list);
      if (list.length > 0) {
        setSelectedModuleId((prev) =>
          prev === "all" || (prev && list.some((m) => m.moduleId === prev))
            ? prev
            : "all",
        );
        setTargetModuleId((prev) =>
          prev && list.some((m) => m.moduleId === prev)
            ? prev
            : list[0].moduleId,
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load GraphQL docs";
      toast.error(msg, { id: "graphql-docs-error" });
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadSchemas();
  }, [loadSchemas]);

  const activeModule = React.useMemo(() => {
    const id = selectedModuleId === "all" ? targetModuleId : selectedModuleId;
    return modules.find((m) => m.moduleId === id) ?? modules[0];
  }, [modules, selectedModuleId, targetModuleId]);

  const scopedModules = React.useMemo(() => {
    if (selectedModuleId === "all") return modules;
    return modules.filter((m) => m.moduleId === selectedModuleId);
  }, [modules, selectedModuleId]);

  const initialTemplate = React.useMemo(() => {
    if (activeModule && activeModule.queries.length > 0) {
      return buildOperationTemplate(
        "query",
        activeModule.queries[0],
        activeModule.types,
      );
    }
    return { query: "query {\n  __typename\n}", variables: "{}" };
  }, [activeModule]);

  React.useEffect(() => {
    if (!activeModule) return;
    setResponseState(null);
  }, [activeModule]);

  const handleLoadField = (
    mod: ModuleSchemaDoc,
    opType: "query" | "mutation" | "subscription",
    field: FieldDoc,
  ) => {
    setTargetModuleId(mod.moduleId);
    const tpl = buildOperationTemplate(opType, field, mod.types);
    window.setTimeout(() => {
      formRef.current?.reset({ query: tpl.query, variables: tpl.variables });
    }, 0);
  };

  const graphqlFields = React.useMemo<
    FormFieldConfig<{ query: string; variables: string }>[]
  >(
    () => [
      {
        name: "query",
        label: "Operation (Query)",
        labelAction: activeModule ? (
          <code className="font-mono text-[11px] font-normal text-muted-foreground">
            POST {activeModule.endpoint}
          </code>
        ) : undefined,
        type: "custom",
        render: ({ value, onChange }) => (
          <HighlightedCodeEditor
            value={String(value ?? "")}
            onChange={onChange}
            language="graphql"
            rows={10}
          />
        ),
      },
      {
        name: "variables",
        label: "Variables (JSON)",
        type: "custom",
        render: ({ value, onChange }) => (
          <HighlightedCodeEditor
            value={String(value ?? "")}
            onChange={onChange}
            language="json"
            rows={4}
          />
        ),
      },
    ],
    [activeModule],
  );

  const handleExecute = async (values: {
    query: string;
    variables: string;
  }) => {
    if (!activeModule) return;
    setExecuting(true);
    const start = performance.now();
    try {
      let parsedVars: Record<string, unknown> = {};
      if (values.variables.trim()) {
        parsedVars = JSON.parse(values.variables) as Record<string, unknown>;
      }
      const headers = new Headers({ "Content-Type": "application/json" });
      const csrf = getCSRFCookie();
      if (csrf) headers.set("X-CSRF-Token", csrf);

      const res = await fetch(activeModule.endpoint, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          query: values.query,
          variables: parsedVars,
        }),
      });

      const raw = res.ok
        ? await res.text()
        : (await res.text()) || `HTTP ${res.status} ${res.statusText}`;
      let formatted = raw;
      try {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } catch {
        // leave plain text
      }

      setResponseState({
        status: res.status,
        durationMs: Math.round(performance.now() - start),
        body: formatted,
      });
    } catch (err) {
      setResponseState({
        status: 0,
        durationMs: Math.round(performance.now() - start),
        body: err instanceof Error ? err.message : "Execution failed",
      });
    } finally {
      setExecuting(false);
    }
  };

  const copyText = (text: string, key: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
    toast.success("Copied to clipboard");
  };

  const q = search.trim().toLowerCase();
  const sectionCounts = React.useMemo(
    () => ({
      queries: scopedModules.reduce((n, m) => n + m.queries.length, 0),
      mutations: scopedModules.reduce((n, m) => n + m.mutations.length, 0),
      subscriptions: scopedModules.reduce(
        (n, m) => n + m.subscriptions.length,
        0,
      ),
      types: scopedModules.reduce((n, m) => n + m.types.length, 0),
    }),
    [scopedModules],
  );

  const visibleOperations = React.useMemo(() => {
    if (section === "types") return [];
    const items: Array<{ module: ModuleSchemaDoc; field: FieldDoc }> = [];
    for (const mod of scopedModules) {
      const list =
        section === "queries"
          ? mod.queries
          : section === "mutations"
            ? mod.mutations
            : mod.subscriptions;
      for (const field of list) {
        if (
          !q ||
          field.name.toLowerCase().includes(q) ||
          field.type.toLowerCase().includes(q) ||
          (field.permission ?? "").toLowerCase().includes(q) ||
          mod.moduleId.toLowerCase().includes(q)
        ) {
          items.push({ module: mod, field });
        }
      }
    }
    return items;
  }, [scopedModules, section, q]);

  const visibleTypes = React.useMemo(() => {
    if (section !== "types") return [];
    const items: Array<{ module: ModuleSchemaDoc; type: TypeDoc }> = [];
    for (const mod of scopedModules) {
      for (const t of mod.types) {
        if (
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.kind.toLowerCase().includes(q) ||
          mod.moduleId.toLowerCase().includes(q)
        ) {
          items.push({ module: mod, type: t });
        }
      }
    }
    return items;
  }, [scopedModules, section, q]);

  return {
    modules,
    loading,
    selectedModuleId,
    setSelectedModuleId,
    setTargetModuleId,
    section,
    setSection,
    search,
    setSearch,
    searchInputRef,
    formRef,
    responseState,
    copiedKey,
    executing,
    showSdl,
    setShowSdl,
    loadSchemas,
    activeModule,
    initialTemplate,
    handleLoadField,
    graphqlFields,
    handleExecute,
    copyText,
    sectionCounts,
    visibleOperations,
    visibleTypes,
  };
}

export function GraphqlApiPage() {
  const {
    modules,
    loading,
    selectedModuleId,
    setSelectedModuleId,
    setTargetModuleId,
    section,
    setSection,
    search,
    setSearch,
    searchInputRef,
    formRef,
    responseState,
    copiedKey,
    executing,
    showSdl,
    setShowSdl,
    loadSchemas,
    activeModule,
    initialTemplate,
    handleLoadField,
    graphqlFields,
    handleExecute,
    copyText,
    sectionCounts,
    visibleOperations,
    visibleTypes,
  } = useGraphqlExplorerState();

  return (
    <WorkspacePageLayout
      title="GraphQL Explorer & Playground"
      subtitle="Automatically introspected from registered module SDL schemas and @requires permission directives."
      contentClassName="p-4 sm:p-6"
      sidePanelOpen={showSdl && Boolean(activeModule)}
      sidePanel={
        activeModule ? (
          <GraphqlSdlSidePanel
            activeModule={activeModule}
            copiedKey={copiedKey}
            onCopy={copyText}
            onClose={() => void setShowSdl(false)}
          />
        ) : undefined
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadSchemas()}
            disabled={loading}
            className="gap-1.5"
          >
            <AppIcon icon={ArrowClockwise} size="sm" color="inherit" />
            <span>Refresh</span>
          </Button>

          {activeModule && (
            <Button
              type="button"
              variant={showSdl ? "secondary" : "outline"}
              onClick={() => void setShowSdl((v) => !v)}
              className="gap-1.5"
            >
              <AppIcon icon={FileCode} size="sm" color="inherit" />
              <span>View SDL</span>
            </Button>
          )}

          <Button
            type="button"
            disabled={executing || !activeModule}
            onClick={() => formRef.current?.submit()}
            className="gap-1.5"
          >
            <AppIcon icon={Play} size="sm" weight="fill" color="inherit" />
            <span>{executing ? "Running..." : "Execute"}</span>
          </Button>
        </div>
      }
      splitRatio="7-5"
      left={
        <GraphqlOperationsCatalog
          searchInputRef={searchInputRef}
          search={search}
          setSearch={setSearch}
          modules={modules}
          selectedModuleId={selectedModuleId}
          onSelectModule={(val) => {
            setSelectedModuleId(val);
            if (val !== "all") {
              setTargetModuleId(val);
            }
          }}
          section={section}
          setSection={setSection}
          sectionCounts={sectionCounts}
          loading={loading}
          activeModule={activeModule}
          visibleOperations={visibleOperations}
          visibleTypes={visibleTypes}
          onLoadField={handleLoadField}
        />
      }
      right={
        <GraphqlPlaygroundRightPanel
          activeModule={activeModule}
          formRef={formRef}
          graphqlFields={graphqlFields}
          initialTemplate={initialTemplate}
          responseState={responseState}
          copiedKey={copiedKey}
          onCopy={copyText}
          onExecute={handleExecute}
        />
      }
    />
  );
}
