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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@platform/ui";
import { CalendarBlank, Trash } from "@phosphor-icons/react";
import type {
  DbTable,
  ReportOutputConfig,
  ReportParamDef,
  ReportParamType,
  ReportTemplate,
} from "../../api";
import { ReportParamInput } from "../ReportParamInput";

export type EditorSidePanelTab = "schema" | "inputs" | "outputs" | "details";

const PARAM_TYPE_OPTIONS: { value: ReportParamType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "date_range", label: "Date Range" },
  { value: "boolean", label: "Boolean" },
  { value: "select", label: "Select (Options)" },
  { value: "sql_select", label: "SQL Lookup" },
  { value: "user", label: "User Picker" },
];

const OUTPUT_FORMAT_OPTIONS = [
  { format: "csv", label: "CSV (.csv)", tmplFmt: null },
  { format: "xlsx", label: "Excel (.xlsx)", tmplFmt: null },
  { format: "ods", label: "ODS (.ods)", tmplFmt: null },
  { format: "pdf", label: "PDF (.pdf)", tmplFmt: "typst" },
  { format: "docx", label: "Word (.docx)", tmplFmt: "docx" },
  { format: "odt", label: "ODT (.odt)", tmplFmt: "odt" },
] as const;

const TAB_META: Record<
  EditorSidePanelTab,
  { title: string; description: string }
> = {
  schema: {
    title: "Database Schema",
    description: "Click a table or column to insert into your SQL query.",
  },
  inputs: {
    title: "Report Inputs",
    description: "Configure :param input types and test values.",
  },
  outputs: {
    title: "Output Formats & Templates",
    description: "Enable output formats and assign a template for each.",
  },
  details: {
    title: "Report Details",
    description: "Set report name, description, and tags.",
  },
};

function SchemaTabContent({
  schemaSearch,
  setSchemaSearch,
  loadingCatalog,
  filteredCatalog,
  onInsertSnippet,
}: {
  schemaSearch: string;
  setSchemaSearch: (val: string) => void;
  loadingCatalog: boolean;
  filteredCatalog: DbTable[];
  onInsertSnippet: (snippet: string, separator?: "\n" | " ") => void;
}) {
  return (
    <>
      <Input
        value={schemaSearch}
        onChange={(e) => setSchemaSearch(e.target.value)}
        placeholder="Filter tables or columns..."
        className="h-8 text-xs"
      />
      {loadingCatalog ? (
        <p className="text-xs text-muted-foreground">Loading database schema...</p>
      ) : filteredCatalog.length === 0 ? (
        <p className="text-xs text-muted-foreground">No matching tables found.</p>
      ) : (
        <div className="space-y-2">
          {filteredCatalog.map((t) => (
            <div
              key={`${t.schema}.${t.name}`}
              className="rounded-md border border-border bg-card p-2.5 text-xs"
            >
              <button
                type="button"
                className="text-left font-mono font-semibold text-foreground hover:text-primary"
                title="Insert table name at cursor"
                onClick={() => onInsertSnippet(`${t.schema}.${t.name}`, "\n")}
              >
                {t.schema}.{t.name}
              </button>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {t.columns.map((c) => (
                  <Badge
                    key={c.name}
                    variant="outline"
                    className="cursor-pointer font-mono text-[10px] hover:bg-muted"
                    title={`${c.name} (${c.dataType})`}
                    onClick={() => onInsertSnippet(c.name, " ")}
                  >
                    {c.name}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function ParamTypeConfigFields({
  param,
  idx,
  onUpdate,
}: {
  param: ReportParamDef;
  idx: number;
  onUpdate: (idx: number, patch: Partial<ReportParamDef>) => void;
}) {
  if (param.type === "select") {
    return (
      <div className="space-y-1">
        <Label className="text-[11px]">Options (comma-separated)</Label>
        <Input
          value={(param.options ?? []).join(", ")}
          onChange={(e) =>
            onUpdate(idx, {
              options: e.target.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          placeholder="open, closed, pending"
          className="h-7 text-xs"
        />
      </div>
    );
  }
  if (param.type === "sql_select") {
    return (
      <div className="space-y-1">
        <Label className="text-[11px]">
          Lookup SQL (col 1 = value, col 2 = label)
        </Label>
        <Input
          value={param.lookupSql ?? ""}
          onChange={(e) => onUpdate(idx, { lookupSql: e.target.value })}
          placeholder="SELECT DISTINCT service, service FROM platform.system_logs ORDER BY 1"
          className="h-7 font-mono text-xs"
        />
      </div>
    );
  }
  if (param.type === "user") {
    return (
      <div className="space-y-1">
        <Label className="text-[11px]">Bind SQL Value As</Label>
        <Select
          value={param.userValueField || "id"}
          onValueChange={(v) =>
            onUpdate(idx, {
              userValueField: v === "email" ? "email" : "id",
            })
          }
        >
          <SelectTrigger className="h-7 w-full text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="id">User ID (UUID)</SelectItem>
            <SelectItem value="email">User Email</SelectItem>
          </SelectContent>
        </Select>
      </div>
    );
  }
  if (param.type === "date_range") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[11px]">Start SQL Param</Label>
          <Input
            value={param.startParam || `${param.key}_start`}
            onChange={(e) => onUpdate(idx, { startParam: e.target.value })}
            className="h-7 font-mono text-xs"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px]">End SQL Param</Label>
          <Input
            value={param.endParam || `${param.key}_end`}
            onChange={(e) => onUpdate(idx, { endParam: e.target.value })}
            className="h-7 font-mono text-xs"
          />
        </div>
      </div>
    );
  }
  return null;
}

function InputsTabContent({
  paramDefs,
  testValues,
  onAddDateRange,
  onUpdateParamDef,
  onRemoveParamDef,
  onUpdateTestValue,
}: {
  paramDefs: ReportParamDef[];
  testValues: Record<string, string>;
  onAddDateRange: () => void;
  onUpdateParamDef: (idx: number, patch: Partial<ReportParamDef>) => void;
  onRemoveParamDef: (idx: number) => void;
  onUpdateTestValue: (key: string, idx: number, val: string) => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">
          Auto-detected from <code>:param</code>
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          onClick={onAddDateRange}
        >
          <AppIcon icon={CalendarBlank} size="sm" />
          <span>+ Date Range</span>
        </Button>
      </div>

      {paramDefs.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
          Add <code>:param</code> or <code>{"{{param}}"}</code> placeholders in
          your SQL to configure user inputs here.
        </div>
      ) : (
        paramDefs.map((param, idx) => (
          <div
            key={param.key}
            className="space-y-2 rounded-md border border-border bg-card p-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-primary">
                :{param.key}
              </span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span>Req</span>
                  <Switch
                    checked={Boolean(param.required)}
                    onCheckedChange={(checked) =>
                      onUpdateParamDef(idx, { required: checked })
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1 text-destructive"
                  onClick={() => onRemoveParamDef(idx)}
                >
                  <AppIcon icon={Trash} size="sm" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Label</Label>
                <Input
                  value={param.label}
                  onChange={(e) =>
                    onUpdateParamDef(idx, { label: e.target.value })
                  }
                  className="h-7 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Type</Label>
                <Select
                  value={param.type}
                  onValueChange={(v) =>
                    onUpdateParamDef(idx, {
                      type: (v || "text") as ReportParamType,
                    })
                  }
                >
                  <SelectTrigger className="h-7 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PARAM_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <ParamTypeConfigFields
              param={param}
              idx={idx}
              onUpdate={onUpdateParamDef}
            />

            <div className="border-t border-border/60 pt-2">
              <ReportParamInput
                param={{
                  ...param,
                  label: `Test (${param.label || param.key})`,
                }}
                value={testValues[param.key] ?? ""}
                onChange={(val) => onUpdateTestValue(param.key, idx, val)}
              />
            </div>
          </div>
        ))
      )}
    </>
  );
}

function OutputsTabContent({
  outputFormats,
  setOutputFormats,
  templates,
  onUploadTemplate,
}: {
  outputFormats: ReportOutputConfig[];
  setOutputFormats: React.Dispatch<React.SetStateAction<ReportOutputConfig[]>>;
  templates: ReportTemplate[];
  onUploadTemplate: () => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">
          Assign templates per format
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11px]"
          onClick={onUploadTemplate}
        >
          Upload Template
        </Button>
      </div>
      {OUTPUT_FORMAT_OPTIONS.map((opt) => {
        const existing = outputFormats.find((o) => o.format === opt.format);
        const enabled = Boolean(existing);
        const matchingTemplates = opt.tmplFmt
          ? templates.filter((t) => t.format === opt.tmplFmt)
          : [];
        return (
          <div
            key={opt.format}
            className="space-y-2 rounded-md border border-border bg-card p-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{opt.label}</span>
              <Switch
                checked={enabled}
                onCheckedChange={(checked) => {
                  setOutputFormats((prev) => {
                    if (checked) {
                      if (prev.some((o) => o.format === opt.format)) return prev;
                      return [
                        ...prev,
                        {
                          format: opt.format,
                          templateId: matchingTemplates[0]?.id ?? null,
                        },
                      ];
                    }
                    const next = prev.filter((o) => o.format !== opt.format);
                    return next.length > 0 ? next : prev;
                  });
                }}
              />
            </div>
            {enabled && opt.tmplFmt && (
              <Select
                value={existing?.templateId || "__none__"}
                onValueChange={(v) => {
                  const tid = !v || v === "__none__" ? null : v;
                  setOutputFormats((prev) =>
                    prev.map((o) =>
                      o.format === opt.format ? { ...o, templateId: tid } : o,
                    ),
                  );
                }}
              >
                <SelectTrigger className="h-7 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {opt.format === "pdf" && (
                    <SelectItem value="__none__">
                      Built-in Typst Table
                    </SelectItem>
                  )}
                  {matchingTemplates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        );
      })}
    </>
  );
}

function DetailsTabContent({
  name,
  setName,
  description,
  setDescription,
  tags,
  setTags,
  tagDraft,
  setTagDraft,
}: {
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  tags: string[];
  setTags: React.Dispatch<React.SetStateAction<string[]>>;
  tagDraft: string;
  setTagDraft: (v: string) => void;
}) {
  return (
    <div className="space-y-3 text-xs">
      <div className="space-y-1">
        <Label className="text-[11px]">Report Name</Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Report name"
          className="h-8 text-xs"
        />
      </div>
      <div className="space-y-1">
        <Label className="text-[11px]">Description</Label>
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description (optional)"
          className="h-8 text-xs"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-[11px]">Tags</Label>
        <Input
          value={tagDraft}
          onChange={(e) => setTagDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              const nextTag = tagDraft.replace(/,/g, "").trim();
              if (nextTag && !tags.includes(nextTag)) {
                setTags((prev) => [...prev, nextTag]);
              }
              setTagDraft("");
            }
          }}
          placeholder="Type tag & press Enter"
          className="h-8 text-xs"
        />
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {tags.map((t) => (
              <Badge
                key={t}
                variant="secondary"
                className="cursor-pointer gap-1 px-2 text-[11px]"
                onClick={() =>
                  setTags((prev) => prev.filter((item) => item !== t))
                }
              >
                <span>{t}</span>
                <span className="text-muted-foreground">×</span>
              </Badge>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export interface ReportEditorSidePanelProps {
  activeSidePanel: EditorSidePanelTab;
  setActiveSidePanel: (tab: EditorSidePanelTab) => void;
  schemaSearch: string;
  setSchemaSearch: (v: string) => void;
  loadingCatalog: boolean;
  filteredCatalog: DbTable[];
  onInsertSnippet: (snippet: string, separator?: "\n" | " ") => void;
  paramDefs: ReportParamDef[];
  testValues: Record<string, string>;
  onAddDateRange: () => void;
  onUpdateParamDef: (idx: number, patch: Partial<ReportParamDef>) => void;
  onRemoveParamDef: (idx: number) => void;
  onUpdateTestValue: (key: string, idx: number, val: string) => void;
  outputFormats: ReportOutputConfig[];
  setOutputFormats: React.Dispatch<React.SetStateAction<ReportOutputConfig[]>>;
  templates: ReportTemplate[];
  onOpenTemplateStep: () => void;
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  tags: string[];
  setTags: React.Dispatch<React.SetStateAction<string[]>>;
  tagDraft: string;
  setTagDraft: (v: string) => void;
}

export function ReportEditorSidePanel(props: ReportEditorSidePanelProps) {
  const { activeSidePanel, setActiveSidePanel, paramDefs, outputFormats } =
    props;
  const meta = TAB_META[activeSidePanel];

  return (
    <DockedSidePanel>
      <DockedSidePanelHeader>
        <DockedSidePanelTitle>{meta.title}</DockedSidePanelTitle>
        <DockedSidePanelDescription>
          {meta.description}
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>

      <div className="border-b border-border px-3 py-2">
        <Tabs
          value={activeSidePanel}
          onValueChange={(v) => setActiveSidePanel(v as EditorSidePanelTab)}
        >
          <TabsList className="grid h-8 w-full grid-cols-4">
            <TabsTrigger value="schema" className="px-1 text-[11px]">
              Schema
            </TabsTrigger>
            <TabsTrigger value="inputs" className="px-1 text-[11px]">
              Inputs ({paramDefs.length})
            </TabsTrigger>
            <TabsTrigger value="outputs" className="px-1 text-[11px]">
              Outputs ({outputFormats.length})
            </TabsTrigger>
            <TabsTrigger value="details" className="px-1 text-[11px]">
              Details
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <DockedSidePanelBody className="space-y-3">
        {activeSidePanel === "schema" && (
          <SchemaTabContent
            schemaSearch={props.schemaSearch}
            setSchemaSearch={props.setSchemaSearch}
            loadingCatalog={props.loadingCatalog}
            filteredCatalog={props.filteredCatalog}
            onInsertSnippet={props.onInsertSnippet}
          />
        )}
        {activeSidePanel === "inputs" && (
          <InputsTabContent
            paramDefs={props.paramDefs}
            testValues={props.testValues}
            onAddDateRange={props.onAddDateRange}
            onUpdateParamDef={props.onUpdateParamDef}
            onRemoveParamDef={props.onRemoveParamDef}
            onUpdateTestValue={props.onUpdateTestValue}
          />
        )}
        {activeSidePanel === "outputs" && (
          <OutputsTabContent
            outputFormats={props.outputFormats}
            setOutputFormats={props.setOutputFormats}
            templates={props.templates}
            onUploadTemplate={props.onOpenTemplateStep}
          />
        )}
        {activeSidePanel === "details" && (
          <DetailsTabContent
            name={props.name}
            setName={props.setName}
            description={props.description}
            setDescription={props.setDescription}
            tags={props.tags}
            setTags={props.setTags}
            tagDraft={props.tagDraft}
            setTagDraft={props.setTagDraft}
          />
        )}
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}
