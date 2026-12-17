import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Badge,
  ScrollArea,
} from "@platform/ui";

interface ApiRow {
  prop: string;
  type: string;
  defaultVal: string;
  description: string;
}

const FORM_ENGINE_PROPS: ApiRow[] = [
  {
    prop: "definition",
    type: "FormDefinition",
    defaultVal: "—",
    description:
      "Declarative JSON form schema created via defineFormSchema(). Automatically compiles Zod validation and default values.",
  },
  {
    prop: "layout",
    type: '"relaxed" | "compact"',
    defaultVal: '"relaxed"',
    description:
      '"relaxed" renders labels on the left with generous spacing; "compact" renders labels on top with dense spacing.',
  },
  {
    prop: "columns",
    type: "1 | 2",
    defaultVal: "1",
    description:
      "Form-wide column count override. Can also be configured per section or group.",
  },
  {
    prop: "schema",
    type: "z.ZodTypeAny",
    defaultVal: "compiled",
    description:
      "Optional explicit Zod schema override when passing manual fieldsets instead of definition.",
  },
  {
    prop: "syncWithUrl",
    type: "boolean",
    defaultVal: "true",
    description:
      "Persists non-sensitive, non-computed field values into URL search parameters.",
  },
  {
    prop: "onSubmit",
    type: "(result: FormSubmitResult) => void",
    defaultVal: "required",
    description:
      "Receives validated payload with hidden conditional fields and calculative-only fields automatically stripped.",
  },
  {
    prop: "id",
    type: "string",
    defaultVal: "—",
    description:
      'HTML form id so developer-managed header or toolbar buttons can submit natively via <Button type="submit" form={id}>.',
  },
  {
    prop: "formRef",
    type: "Ref<FormEngineHandle>",
    defaultVal: "—",
    description:
      "Imperative handle exposing submit(), reset(), and the underlying React Hook Form instance for external toolbars.",
  },
];

const FIELD_CONFIG_PROPS: ApiRow[] = [
  {
    prop: "name",
    type: "string",
    defaultVal: "required",
    description: "Unique field key inferred into InferFormValues<TDef>.",
  },
  {
    prop: "label",
    type: "string",
    defaultVal: "required",
    description:
      "Human-readable field name; shows a red asterisk (*) when required.",
  },
  {
    prop: "type",
    type: "FormFieldType",
    defaultVal: '"text"',
    description:
      "Shadcn input primitive: text, email, url, tel, password, textarea, number, currency, percentage, stepper, select, combobox, multi-select, checkbox, checkbox-group, switch, radio, radio-cards, slider, rating, date, date-range, time, otp, tags, file, multi-file, wysiwyg, code, computed.",
  },
  {
    prop: "showStepper / showStrengthMeter / showCountryCode",
    type: "boolean",
    defaultVal: "false",
    description:
      "Enables -/+ stepper buttons on number, strength bar on password, or world country code selector + formatting on tel.",
  },
  {
    prop: "countryCodes / defaultCountryCode",
    type: "string[] / string",
    defaultVal: "all countries / 'US'",
    description:
      "Optional allowlist of ISO codes (e.g. ['US','GB','IN']) or dial codes (e.g. ['+1','+44']) to limit the tel country code selector.",
  },
  {
    prop: "range",
    type: "boolean",
    defaultVal: "false",
    description:
      "Turns slider into a dual-thumb [min, max] range slider with Badge readout.",
  },
  {
    prop: "maxSizeBytes",
    type: "number",
    defaultVal: "—",
    description:
      "Maximum per-file size in bytes enforced alongside accept MIME/extension checks on file and multi-file.",
  },
  {
    prop: "uploadMode / onUpload",
    type: '"on-submit" | "on-select"',
    defaultVal: '"on-submit"',
    description:
      "Defaults to uploading files when the form submits; set uploadMode: 'on-select' with optional onUpload(file) to upload immediately when selected.",
  },
  {
    prop: "editorPreset",
    type: '"minimal" | "standard" | "comprehensive"',
    defaultVal: '"standard"',
    description:
      "Controls editorcn toolbar & extensions for type: 'wysiwyg' / 'richtext' (minimal formatting, standard rich text, or comprehensive with tables, Mermaid diagrams, callouts, and embeds).",
  },
  {
    prop: "codeLanguage",
    type: '"json" | "javascript" | "html" | "css" | "sql" | "markdown"',
    defaultVal: '"json"',
    description:
      "Initial CodeMirror 6 syntax highlighting mode for type: 'code' fields.",
  },
  {
    prop: "validation",
    type: "FormFieldValidation",
    defaultVal: "—",
    description:
      "JSON rules compiled to Zod: required, min, max, minLength, maxLength, pattern, email, url, integer, minItems, maxItems, refine.",
  },
  {
    prop: "visibleWhen",
    type: "FormCondition",
    defaultVal: "—",
    description:
      "Declarative rule or predicate. Hidden fields/sections skip validation, preserve draft values, and are omitted on submit.",
  },
  {
    prop: "compute",
    type: "string | ((values) => string | number)",
    defaultVal: "—",
    description:
      "Safe formula (e.g. '{qty} * {price}') or callback for calculative frontend-only fields excluded from backend submit.",
  },
  {
    prop: "optionsLayout",
    type: '"vertical" | "horizontal"',
    defaultVal: '"vertical"',
    description:
      "Orientation for radio, radio-cards, and checkbox-group option lists.",
  },
  {
    prop: "fullWidth",
    type: "boolean",
    defaultVal: "false",
    description:
      "Spans across both columns when the parent section or group uses columns: 2.",
  },
];

function ApiReferenceTable({ title, rows }: { title: string; rows: ApiRow[] }) {
  return (
    <div className="space-y-2.5">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <ScrollArea
        orientation="horizontal"
        maskHeight={16}
        className="w-full rounded-lg border border-border bg-card"
      >
        <Table className="min-w-[680px]">
          <TableHeader>
            <TableRow className="bg-muted/30">
              <TableHead className="w-40">Property</TableHead>
              <TableHead className="w-56">Type</TableHead>
              <TableHead className="w-28">Default</TableHead>
              <TableHead>Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.prop}>
                <TableCell className="whitespace-nowrap font-mono text-xs font-semibold text-foreground">
                  {row.prop}
                </TableCell>
                <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                  <Badge variant="outline" className="whitespace-nowrap font-mono text-[10px]">
                    {row.type}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                  {row.defaultVal}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground leading-relaxed">
                  {row.description}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  );
}

export const FormApiReference = React.memo(function FormApiReference() {
  return (
    <div className="p-6 space-y-6">
      <ApiReferenceTable title="FormEngine Props" rows={FORM_ENGINE_PROPS} />
      <ApiReferenceTable
        title="FormFieldConfig (JSON Field Schema)"
        rows={FIELD_CONFIG_PROPS}
      />
    </div>
  );
});
