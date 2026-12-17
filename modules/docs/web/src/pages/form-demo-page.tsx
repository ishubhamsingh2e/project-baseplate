import * as React from "react";
import {
  FormEngine,
  toast,
  type FormLayoutMode,
  type FormSubmitResult,
} from "@platform/ui";
import { Button } from "@platform/ui";
import { Label } from "@platform/ui";
import { RadioGroup, RadioGroupItem } from "@platform/ui";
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
import {
  ADVANCED_INPUTS_CODE,
  CALCULATIVE_FIELDS_CODE,
  CHOICE_LAYOUTS_CODE,
  CONDITIONAL_SECTIONS_CODE,
  JSON_SCHEMA_CODE,
  KITCHEN_SINK_CODE,
  LAYOUT_MODES_CODE,
  TWO_COLUMN_CODE,
  VISUAL_GROUPING_CODE,
  advancedInputsDefinition,
  calculativeFieldsDefinition,
  choiceLayoutsDefinition,
  conditionalSectionDefinition,
  jsonSchemaDefinition,
  kitchenSinkDefinition,
  layoutComparisonDefinition,
  twoColumnDefinition,
  visualGroupingDefinition,
} from "./form-examples";
import { FormApiReference } from "./form-api-reference";

const TOC_ITEMS: TocItem[] = [
  { id: "quick-start", label: "Quick Start" },
  { id: "json-schema", label: "JSON Schema & Validation" },
  { id: "layouts", label: "Relaxed vs. Compact" },
  { id: "two-columns", label: "Two-Column Grid" },
  { id: "conditional-sections", label: "Conditional Sections" },
  { id: "calculative-fields", label: "Calculative Fields" },
  { id: "visual-grouping", label: "Visual Grouping" },
  { id: "choice-layouts", label: "Radio & Checkbox Layouts" },
  { id: "kitchen-sink", label: "Shadcn Field Controls" },
  { id: "advanced-inputs", label: "Rich & Advanced Controls" },
  { id: "api-reference", label: "API Reference" },
];

const QUICK_START_IMPORTS = `import {
  FormEngine,
  defineFormSchema,
  type InferFormValues,
} from "@platform/ui";`;

const QUICK_START_SCHEMA = `const invoiceForm = defineFormSchema({
  layout: "relaxed", // default (labels left); use "compact" for labels on top
  columns: 2,
  sections: [
    {
      id: "details",
      title: "Invoice Details",
      fields: [
        { name: "customer", label: "Customer", validation: { required: true } },
        { name: "qty", label: "Quantity", type: "number", defaultValue: 1 },
        { name: "total", label: "Total", type: "computed", compute: "{qty} * 100", format: "currency" },
      ],
    },
  ],
});`;

const QUICK_START_RENDER = `<div className="space-y-4">
  <div className="flex items-center justify-end gap-2">
    <Button type="submit" form="invoice-form" size="sm">
      Save Invoice
    </Button>
  </div>
  <FormEngine
    id="invoice-form"
    definition={invoiceForm}
    onSubmit={({ data }) => saveInvoice(data)}
  />
</div>`;

function ExampleFormCard({
  definition,
  code,
  codeTitle,
  layout,
  columns,
  toolbar,
}: {
  definition: any;
  code: string;
  codeTitle: string;
  layout?: FormLayoutMode;
  columns?: 1 | 2;
  toolbar?: React.ReactNode;
}) {
  const formId = React.useId();
  const [submitted, setSubmitted] = React.useState<unknown>(null);

  const handleSubmit = (res: FormSubmitResult<Record<string, unknown>>) => {
    setSubmitted(res.data);
    toast.success("Form validated & submitted", {
      description: `${Object.keys(res.data).length} fields serialized for backend.`,
    });
  };

  return (
    <ComponentPreview
      code={code}
      codeTitle={codeTitle}
      toolbar={toolbar}
      submittedPayload={submitted}
    >
      <FormEngine
        id={formId}
        definition={definition}
        layout={layout}
        columns={columns}
        syncWithUrl={false}
        onSubmit={handleSubmit}
        className="h-auto"
        footer={({ isSubmitting }) => (
          <div className="flex justify-end pt-3">
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="cursor-pointer"
            >
              Submit Form
            </Button>
          </div>
        )}
      />
    </ComponentPreview>
  );
}

function LayoutRadioSelector({
  value,
  onChange,
  relaxedLabel = "Relaxed",
  compactLabel = "Compact",
}: {
  value: FormLayoutMode;
  onChange: (next: FormLayoutMode) => void;
  relaxedLabel?: string;
  compactLabel?: string;
}) {
  const groupId = React.useId();
  const relaxedId = `${groupId}-relaxed`;
  const compactId = `${groupId}-compact`;

  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => {
        if (next === "relaxed" || next === "compact") {
          onChange(next);
        }
      }}
      aria-label="Form layout mode"
      className="flex w-auto items-center gap-4"
    >
      <div className="flex items-center gap-1.5">
        <RadioGroupItem id={relaxedId} value="relaxed" />
        <Label
          htmlFor={relaxedId}
          className="cursor-pointer text-xs font-medium"
        >
          {relaxedLabel}
        </Label>
      </div>
      <div className="flex items-center gap-1.5">
        <RadioGroupItem id={compactId} value="compact" />
        <Label
          htmlFor={compactId}
          className="cursor-pointer text-xs font-medium"
        >
          {compactLabel}
        </Label>
      </div>
    </RadioGroup>
  );
}

export function FormDemoPage() {
  const [demoLayout, setDemoLayout] = React.useState<FormLayoutMode>("relaxed");
  const [twoColLayout, setTwoColLayout] =
    React.useState<FormLayoutMode>("relaxed");

  return (
    <DocsPageLayout toc={TOC_ITEMS}>
      <DocsPageHeader
        category="Form Engine"
        title="Form Builder"
        description="Declarative JSON-driven form engine compiled to Zod validation with TypeScript inference, conditional sections, client-only calculative fields, relaxed/compact layouts, and Shadcn UI primitives."
        badges={[
          "defineFormSchema()",
          "Zod Compiler",
          "React Hook Form",
          "Shadcn UI",
        ]}
      />

      <DocsSection
        id="quick-start"
        title="Quick Start"
        description="Define a form as a typed JSON object, compile Zod validation automatically, and render with Shadcn UI primitives."
      >
        <DocsSteps>
          <DocsStep
            step={1}
            title="Import FormEngine and defineFormSchema"
            description="All form primitives, Zod compiler helpers, and TypeScript inference utilities are exported from the Tier 2 engine."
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
            title="Declare your JSON form definition"
            description="defineFormSchema() preserves literal field names for compile-time InferFormValues<TDef> type safety."
          >
            <DocsCodeBlock
              code={QUICK_START_SCHEMA}
              language="tsx"
              title="schema.ts"
            />
          </DocsStep>
          <DocsStep
            step={3}
            title="Render FormEngine"
            description="Validation, required red stars, conditional sections, and stripping calculative-only fields happen automatically."
          >
            <DocsCodeBlock
              code={QUICK_START_RENDER}
              language="tsx"
              title="page.tsx"
              lineNumbers={false}
            />
          </DocsStep>
        </DocsSteps>
      </DocsSection>

      <DocsSection
        id="json-schema"
        title="JSON Schema & Validation"
        description="Pass a JSON-serializable definition to defineFormSchema() and FormEngine compiles Zod validation rules, default values, required red-star indicators, and TypeScript value types automatically."
      >
        <ExampleFormCard
          definition={jsonSchemaDefinition}
          code={JSON_SCHEMA_CODE}
          codeTitle="onboarding-form.tsx"
        />
      </DocsSection>

      <DocsSection
        id="layouts"
        title="Layouts: Relaxed vs. Compact"
        description="Relaxed is the default layout with field labels aligned to the left. Compact mode stacks field labels on top for higher vertical density."
      >
        <ExampleFormCard
          definition={layoutComparisonDefinition}
          code={LAYOUT_MODES_CODE}
          codeTitle="form-layouts.tsx"
          layout={demoLayout}
          toolbar={
            <LayoutRadioSelector
              value={demoLayout}
              onChange={setDemoLayout}
              relaxedLabel="Relaxed (Label Left)"
              compactLabel="Compact (Label Top)"
            />
          }
        />
      </DocsSection>

      <DocsSection
        id="two-columns"
        title="Two-Column Grid"
        description="Enable columns: 2 at the form, section, or group level. Use fullWidth: true on individual fields such as textareas to span across both columns."
      >
        <ExampleFormCard
          definition={twoColumnDefinition}
          code={TWO_COLUMN_CODE}
          codeTitle="two-column-form.tsx"
          layout={twoColLayout}
          columns={2}
          toolbar={
            <LayoutRadioSelector
              value={twoColLayout}
              onChange={setTwoColLayout}
            />
          }
        />
      </DocsSection>

      <DocsSection
        id="conditional-sections"
        title="Conditional Sections"
        description="Attach visibleWhen rules to any section, group, or field. Hidden sections skip validation on submit, omit their keys from the backend payload, and preserve draft values if shown again."
      >
        <DocsCallout title="Draft Preservation & Validation">
          Switching a section from visible to hidden skips Zod validation for
          its fields and strips them from <code>onSubmit</code>, while keeping
          draft values in React Hook Form state if the condition becomes true
          again.
        </DocsCallout>
        <ExampleFormCard
          definition={conditionalSectionDefinition}
          code={CONDITIONAL_SECTIONS_CODE}
          codeTitle="conditional-sections.tsx"
        />
      </DocsSection>

      <DocsSection
        id="calculative-fields"
        title="Calculative-Only Fields"
        description="Use compute formulas or callbacks to render live calculated values in the frontend. Calculative fields are automatically excluded from validation and stripped before onSubmit."
      >
        <ExampleFormCard
          definition={calculativeFieldsDefinition}
          code={CALCULATIVE_FIELDS_CODE}
          codeTitle="calculative-fields.tsx"
        />
      </DocsSection>

      <DocsSection
        id="visual-grouping"
        title="Visual Field Grouping"
        description="Nest groups inside a section using Shadcn FieldSet, FieldLegend, FieldDescription, and FieldSeparator to create clear visual hierarchy."
      >
        <ExampleFormCard
          definition={visualGroupingDefinition}
          code={VISUAL_GROUPING_CODE}
          codeTitle="visual-grouping.tsx"
        />
      </DocsSection>

      <DocsSection
        id="choice-layouts"
        title="Radio & Checkbox Layouts"
        description="Set optionsLayout to 'horizontal' or 'vertical' on radio, radio-cards, and checkbox-group fields."
      >
        <ExampleFormCard
          definition={choiceLayoutsDefinition}
          code={CHOICE_LAYOUTS_CODE}
          codeTitle="choice-layouts.tsx"
        />
      </DocsSection>

      <DocsSection
        id="kitchen-sink"
        title="Shadcn Field Controls"
        description="All FormEngine controls compose Shadcn UI primitives exclusively (Combobox, Select, Checkbox, RadioGroup, Switch, Slider, InputOTP, Calendar, InputGroup)."
      >
        <ExampleFormCard
          definition={kitchenSinkDefinition}
          code={KITCHEN_SINK_CODE}
          codeTitle="shadcn-controls.tsx"
        />
      </DocsSection>

      <DocsSection
        id="advanced-inputs"
        title="Rich & Advanced Controls"
        description="Upgraded password strength meters, country-code phone inputs, number steppers, dual-thumb range sliders, @dnd-kit sortable uploads, and lazy-loaded Lexical WYSIWYG & CodeMirror 6 editors."
      >
        <ExampleFormCard
          definition={advancedInputsDefinition}
          code={ADVANCED_INPUTS_CODE}
          codeTitle="rich-controls.tsx"
        />
      </DocsSection>

      <DocsSection
        id="api-reference"
        title="API Reference"
        description="Configuration reference for FormEngine, declarative JSON form schemas, conditional visibility, and validation rules."
      >
        <FormApiReference />
      </DocsSection>

      <DocsPager next={{ label: "Data Table", to: "/docs/table" }} />
    </DocsPageLayout>
  );
}
