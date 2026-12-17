import { defineFormSchema } from "@platform/ui";

export const jsonSchemaDefinition = defineFormSchema({
  id: "user-onboarding",
  layout: "relaxed",
  sections: [
    {
      id: "profile",
      title: "Account Profile",
      description:
        "Compiled directly from a declarative JSON object into Zod validation with TypeScript inference.",
      fields: [
        {
          name: "fullName",
          label: "Full Name",
          type: "text",
          placeholder: "Jane Doe",
          validation: {
            required: "Full name is required",
            minLength: { value: 2, message: "Enter at least 2 characters" },
          },
        },
        {
          name: "email",
          label: "Work Email",
          type: "email",
          placeholder: "jane@baseplate.io",
          validation: {
            required: true,
            email: true,
          },
        },
        {
          name: "seatCount",
          label: "Seat Allocation",
          type: "number",
          defaultValue: 5,
          validation: {
            required: true,
            integer: true,
            min: { value: 1, message: "Minimum 1 seat required" },
            max: { value: 500, message: "Maximum 500 seats per workspace" },
          },
        },
        {
          name: "website",
          label: "Organization URL",
          type: "url",
          placeholder: "https://acme.io",
          validation: { url: true },
        },
      ],
    },
  ],
});

export const JSON_SCHEMA_CODE = `import {
  FormEngine,
  defineFormSchema,
  type InferFormValues,
} from "@platform/ui";

const userSchema = defineFormSchema({
  id: "user-onboarding",
  layout: "relaxed",
  sections: [
    {
      id: "profile",
      title: "Account Profile",
      fields: [
        {
          name: "fullName",
          label: "Full Name",
          type: "text",
          placeholder: "Jane Doe",
          validation: {
            required: "Full name is required",
            minLength: { value: 2, message: "Enter at least 2 characters" },
          },
        },
        {
          name: "email",
          label: "Work Email",
          type: "email",
          validation: { required: true, email: true },
        },
        {
          name: "seatCount",
          label: "Seat Allocation",
          type: "number",
          defaultValue: 5,
          validation: { required: true, integer: true, min: 1, max: 500 },
        },
        {
          name: "website",
          label: "Organization URL",
          type: "url",
          validation: { url: true },
        },
      ],
    },
  ],
});

// Compile-time inferred values: { fullName: string; email: string; seatCount: number; website: string }
type UserFormValues = InferFormValues<typeof userSchema>;

export function OnboardingForm() {
  return (
    <FormEngine
      definition={userSchema}
      onSubmit={({ data }) => console.log(data satisfies UserFormValues)}
    />
  );
}`;

export const layoutComparisonDefinition = defineFormSchema({
  id: "layout-demo",
  layout: "relaxed",
  sections: [
    {
      id: "workspace-config",
      title: "Workspace Details",
      description:
        "Toggle between Relaxed (labels on left, default) and Compact (labels on top).",
      fields: [
        {
          name: "workspaceName",
          label: "Workspace Name",
          type: "text",
          defaultValue: "Project Baseplate Core ERP",
          validation: { required: true },
        },
        {
          name: "region",
          label: "Primary Region",
          type: "select",
          defaultValue: "us-east",
          options: [
            { label: "US East (N. Virginia)", value: "us-east" },
            { label: "EU Central (Frankfurt)", value: "eu-central" },
            { label: "AP South (Singapore)", value: "ap-south" },
          ],
          validation: { required: true },
        },
        {
          name: "supportEmail",
          label: "Support Contact",
          type: "email",
          defaultValue: "ops@baseplate.io",
        },
      ],
    },
  ],
});

export const LAYOUT_MODES_CODE = `// Relaxed (Default): Field labels render on the left
<FormEngine definition={formDef} layout="relaxed" onSubmit={handleSubmit} />

// Compact: Field labels render on top with tighter spacing
<FormEngine definition={formDef} layout="compact" onSubmit={handleSubmit} />`;

export const twoColumnDefinition = defineFormSchema({
  id: "two-column-demo",
  layout: "relaxed",
  columns: 2,
  sections: [
    {
      id: "vendor-details",
      title: "Vendor Registration",
      description:
        "Two-column responsive grid with full-width spanning for long-form fields.",
      columns: 2,
      fields: [
        {
          name: "vendorCode",
          label: "Vendor Code",
          type: "slug",
          defaultValue: "VND-4092",
          validation: { required: true },
        },
        {
          name: "legalName",
          label: "Legal Entity Name",
          type: "text",
          defaultValue: "Horizon Components Ltd.",
          validation: { required: true },
        },
        {
          name: "taxCategory",
          label: "Tax Classification",
          type: "select",
          defaultValue: "corporate",
          options: [
            { label: "Corporate / C-Corp", value: "corporate" },
            { label: "Partnership / LLC", value: "llc" },
            { label: "Sole Proprietor", value: "sole" },
          ],
        },
        {
          name: "creditLimit",
          label: "Credit Limit",
          type: "currency",
          defaultValue: 25000,
        },
        {
          name: "remittanceAddress",
          label: "Remittance Address",
          type: "textarea",
          fullWidth: true,
          rows: 2,
          placeholder: "Street, Suite, City, Postal Code",
          validation: { required: true },
        },
      ],
    },
  ],
});

export const TWO_COLUMN_CODE = `const vendorForm = defineFormSchema({
  layout: "relaxed", // works in "compact" as well
  columns: 2,
  sections: [
    {
      id: "vendor-details",
      title: "Vendor Registration",
      columns: 2,
      fields: [
        { name: "vendorCode", label: "Vendor Code", type: "slug", validation: { required: true } },
        { name: "legalName", label: "Legal Entity Name", type: "text", validation: { required: true } },
        { name: "taxCategory", label: "Tax Classification", type: "select", options: [...] },
        { name: "creditLimit", label: "Credit Limit", type: "currency" },
        {
          name: "remittanceAddress",
          label: "Remittance Address",
          type: "textarea",
          fullWidth: true, // spans both columns
        },
      ],
    },
  ],
});`;

export const conditionalSectionDefinition = defineFormSchema({
  id: "conditional-sections-demo",
  layout: "relaxed",
  sections: [
    {
      id: "entity-type-section",
      title: "1. Customer Classification",
      description:
        "Switch between Individual and Company to toggle the conditional section below.",
      fields: [
        {
          name: "customerType",
          label: "Customer Type",
          type: "radio",
          optionsLayout: "horizontal",
          defaultValue: "individual",
          options: [
            { label: "Individual", value: "individual" },
            { label: "Company / Enterprise", value: "company" },
          ],
          validation: { required: true },
        },
        {
          name: "contactName",
          label: "Primary Contact",
          type: "text",
          defaultValue: "Alex Rivera",
          validation: { required: true },
        },
      ],
    },
    {
      id: "company-tax-section",
      title: "2. Company & Tax Compliance",
      badge: "CONDITIONAL",
      description:
        "Shown only when Customer Type === 'company'. Hidden sections skip validation and are omitted on submit.",
      visibleWhen: {
        field: "customerType",
        operator: "equals",
        value: "company",
      },
      fields: [
        {
          name: "companyName",
          label: "Registered Company Name",
          type: "text",
          placeholder: "Acme Global Inc.",
          validation: { required: "Company name is required for businesses" },
        },
        {
          name: "taxId",
          label: "EIN / VAT Number",
          type: "text",
          placeholder: "US-94-2819201",
          validation: { required: "Tax ID is required for businesses" },
        },
      ],
    },
  ],
});

export const CONDITIONAL_SECTIONS_CODE = `const customerForm = defineFormSchema({
  sections: [
    {
      id: "entity-type-section",
      title: "1. Customer Classification",
      fields: [
        {
          name: "customerType",
          label: "Customer Type",
          type: "radio",
          optionsLayout: "horizontal",
          defaultValue: "individual",
          options: [
            { label: "Individual", value: "individual" },
            { label: "Company / Enterprise", value: "company" },
          ],
        },
        { name: "contactName", label: "Primary Contact", validation: { required: true } },
      ],
    },
    {
      id: "company-tax-section",
      title: "2. Company & Tax Compliance",
      // Hidden when customerType !== "company": skips validation & omitted from submit
      visibleWhen: { field: "customerType", operator: "equals", value: "company" },
      fields: [
        { name: "companyName", label: "Registered Company Name", validation: { required: true } },
        { name: "taxId", label: "EIN / VAT Number", validation: { required: true } },
      ],
    },
  ],
});`;

export const calculativeFieldsDefinition = defineFormSchema({
  id: "calculative-fields-demo",
  layout: "relaxed",
  columns: 2,
  sections: [
    {
      id: "quote-pricing",
      title: "Live Quote Calculator",
      description:
        "Fields with `compute` evaluate live on the client and are never sent in the backend payload.",
      columns: 2,
      fields: [
        {
          name: "quantity",
          label: "License Quantity",
          type: "stepper",
          defaultValue: 10,
          min: 1,
          max: 1000,
          validation: { required: true, min: 1 },
        },
        {
          name: "unitPrice",
          label: "Unit Price",
          type: "currency",
          defaultValue: 120,
          validation: { required: true, min: 0 },
        },
        {
          name: "discountPercent",
          label: "Discount",
          type: "percentage",
          defaultValue: 10,
          min: 0,
          max: 50,
        },
        {
          name: "taxRate",
          label: "Tax Rate",
          type: "percentage",
          defaultValue: 8.5,
          step: 0.5,
        },
        {
          name: "grossSubtotal",
          label: "Gross Subtotal",
          type: "computed",
          format: "currency",
          compute: "{quantity} * {unitPrice}",
        },
        {
          name: "discountAmount",
          label: "Discount Savings",
          type: "computed",
          format: "currency",
          compute: "({quantity} * {unitPrice}) * ({discountPercent} / 100)",
        },
        {
          name: "estimatedTotal",
          label: "Estimated Total (Incl. Tax)",
          type: "computed",
          format: "currency",
          fullWidth: true,
          compute:
            "round(({quantity} * {unitPrice}) * (1 - {discountPercent} / 100) * (1 + {taxRate} / 100), 2)",
        },
      ],
    },
  ],
});

export const CALCULATIVE_FIELDS_CODE = `const quoteForm = defineFormSchema({
  columns: 2,
  sections: [
    {
      id: "quote-pricing",
      title: "Live Quote Calculator",
      columns: 2,
      fields: [
        { name: "quantity", label: "License Quantity", type: "stepper", defaultValue: 10 },
        { name: "unitPrice", label: "Unit Price", type: "currency", defaultValue: 120 },
        { name: "discountPercent", label: "Discount", type: "percentage", defaultValue: 10 },
        { name: "taxRate", label: "Tax Rate", type: "percentage", defaultValue: 8.5 },

        // Calculative-only fields: live UI preview, stripped from onSubmit()
        {
          name: "grossSubtotal",
          label: "Gross Subtotal",
          type: "computed",
          format: "currency",
          compute: "{quantity} * {unitPrice}",
        },
        {
          name: "estimatedTotal",
          label: "Estimated Total (Incl. Tax)",
          type: "computed",
          format: "currency",
          fullWidth: true,
          compute: "round(({quantity} * {unitPrice}) * (1 - {discountPercent} / 100) * (1 + {taxRate} / 100), 2)",
        },
      ],
    },
  ],
});`;

export const visualGroupingDefinition = defineFormSchema({
  id: "visual-grouping-demo",
  layout: "relaxed",
  sections: [
    {
      id: "service-provisioning",
      title: "Service Account Setup",
      description:
        "Organize related fields inside Shadcn FieldSet / FieldLegend groups for clear visual hierarchy.",
      fields: [],
      groups: [
        {
          id: "identity-group",
          title: "Identity & Ownership",
          description: "Core service identifiers and owner metadata.",
          columns: 2,
          fields: [
            {
              name: "serviceName",
              label: "Service Name",
              type: "text",
              defaultValue: "billing-relay-worker",
              validation: { required: true },
            },
            {
              name: "ownerTeam",
              label: "Owner Team",
              type: "select",
              defaultValue: "platform",
              options: [
                { label: "Platform Core", value: "platform" },
                { label: "Payments & Ledger", value: "payments" },
                { label: "Security Ops", value: "secops" },
              ],
            },
          ],
        },
        {
          id: "security-group",
          title: "Security & Network Policy",
          description: "Zero-trust encryption and webhook access controls.",
          fields: [
            {
              name: "apiSecret",
              label: "Signing Secret",
              type: "password",
              isSensitive: true,
              defaultValue: "sk_live_demo_secret",
              validation: { required: true },
            },
            {
              name: "requireMtls",
              label: "Enforce Mutual TLS (mTLS)",
              type: "switch",
              defaultValue: true,
              description:
                "Reject requests without a valid client certificate.",
            },
          ],
        },
      ],
    },
  ],
});

export const VISUAL_GROUPING_CODE = `const serviceForm = defineFormSchema({
  sections: [
    {
      id: "service-provisioning",
      title: "Service Account Setup",
      fields: [],
      groups: [
        {
          id: "identity-group",
          title: "Identity & Ownership",
          description: "Core service identifiers and owner metadata.",
          columns: 2,
          fields: [
            { name: "serviceName", label: "Service Name", validation: { required: true } },
            { name: "ownerTeam", label: "Owner Team", type: "select", options: [...] },
          ],
        },
        {
          id: "security-group",
          title: "Security & Network Policy",
          description: "Zero-trust encryption and webhook access controls.",
          fields: [
            { name: "apiSecret", label: "Signing Secret", type: "password", isSensitive: true },
            { name: "requireMtls", label: "Enforce Mutual TLS", type: "switch" },
          ],
        },
      ],
    },
  ],
});`;

export const choiceLayoutsDefinition = defineFormSchema({
  id: "choice-layouts-demo",
  layout: "relaxed",
  sections: [
    {
      id: "choice-variants",
      title: "Radio & Checkbox Orientations",
      description:
        "Configure `optionsLayout` as 'horizontal' or 'vertical' on radio, radio-cards, and checkbox-group fields.",
      fields: [
        {
          name: "billingCycle",
          label: "Billing Cycle (Horizontal Radio)",
          type: "radio",
          optionsLayout: "horizontal",
          defaultValue: "annual",
          options: [
            { label: "Monthly", value: "monthly" },
            { label: "Quarterly", value: "quarterly" },
            { label: "Annual (Save 20%)", value: "annual" },
          ],
          validation: { required: true },
        },
        {
          name: "supportTier",
          label: "Support SLA (Vertical Radio)",
          type: "radio",
          optionsLayout: "vertical",
          defaultValue: "priority",
          options: [
            { label: "Standard Business Hours", value: "standard" },
            { label: "Priority 4-Hour Response", value: "priority" },
            { label: "Dedicated 24/7 SRE", value: "dedicated" },
          ],
        },
        {
          name: "enabledChannels",
          label: "Alert Channels (Horizontal Checkbox)",
          type: "checkbox-group",
          optionsLayout: "horizontal",
          defaultValue: ["email", "slack"],
          options: [
            { label: "Email", value: "email" },
            { label: "Slack", value: "slack" },
            { label: "PagerDuty", value: "pagerduty" },
            { label: "Webhook", value: "webhook" },
          ],
          validation: { required: "Select at least one alert channel" },
        },
        {
          name: "compliancePacks",
          label: "Compliance Controls (Vertical Checkbox)",
          type: "checkbox-group",
          optionsLayout: "vertical",
          defaultValue: ["soc2"],
          options: [
            {
              label: "SOC 2 Type II Audit Trail",
              value: "soc2",
              description: "Immutable SHA-256 hash-chained mutation logs.",
            },
            {
              label: "HIPAA BAA Encryption",
              value: "hipaa",
              description: "Field-level AES-256-GCM encryption at rest.",
            },
          ],
        },
        {
          name: "deploymentModel",
          label: "Deployment Tier (Radio Cards)",
          type: "radio-cards",
          optionsLayout: "horizontal",
          defaultValue: "cloud",
          options: [
            {
              label: "Managed Cloud",
              value: "cloud",
              badge: "POPULAR",
              description:
                "Multi-region HA cluster managed by Project Baseplate.",
            },
            {
              label: "Air-Gapped On-Prem",
              value: "onprem",
              badge: "ENTERPRISE",
              description: "Self-hosted single binary with offline licensing.",
            },
          ],
        },
      ],
    },
  ],
});

export const CHOICE_LAYOUTS_CODE = `const preferencesForm = defineFormSchema({
  sections: [
    {
      id: "choice-variants",
      title: "Radio & Checkbox Orientations",
      fields: [
        {
          name: "billingCycle",
          label: "Billing Cycle",
          type: "radio",
          optionsLayout: "horizontal",
          options: [
            { label: "Monthly", value: "monthly" },
            { label: "Quarterly", value: "quarterly" },
            { label: "Annual", value: "annual" },
          ],
        },
        {
          name: "supportTier",
          label: "Support SLA",
          type: "radio",
          optionsLayout: "vertical",
          options: [...],
        },
        {
          name: "enabledChannels",
          label: "Alert Channels",
          type: "checkbox-group",
          optionsLayout: "horizontal",
          options: [...],
          validation: { required: "Select at least one alert channel" },
        },
        {
          name: "compliancePacks",
          label: "Compliance Controls",
          type: "checkbox-group",
          optionsLayout: "vertical",
          options: [...],
        },
      ],
    },
  ],
});`;

export const kitchenSinkDefinition = defineFormSchema({
  id: "kitchen-sink-demo",
  layout: "relaxed",
  columns: 2,
  sections: [
    {
      id: "advanced-inputs",
      title: "Shadcn Field Controls",
      description:
        "Every control uses Shadcn UI primitives (`Input`, `InputGroup`, `Select`, `Combobox`, `Calendar`, `Slider`, `InputOTP`).",
      columns: 2,
      fields: [
        {
          name: "department",
          label: "Department (Combobox)",
          type: "combobox",
          defaultValue: "eng",
          options: [
            { label: "Platform Engineering", value: "eng", badge: "CORE" },
            { label: "Finance & Accounting", value: "fin", badge: "ERP" },
            { label: "Supply Chain", value: "scm", badge: "OPS" },
          ],
          validation: { required: true },
        },
        {
          name: "teams",
          label: "Assigned Teams (Multi-Select)",
          type: "multi-select",
          defaultValue: ["core", "sec"],
          options: [
            { label: "Core Runtime", value: "core" },
            { label: "Security & Audit", value: "sec" },
            { label: "Frontend UI", value: "ui" },
          ],
        },
        {
          name: "effectiveDate",
          label: "Effective Date",
          type: "date",
          defaultValue: "2026-12-12",
        },
        {
          name: "tags",
          label: "Routing Tags",
          type: "tags",
          defaultValue: ["erp", "production"],
        },
        {
          name: "rating",
          label: "Priority Rating",
          type: "rating",
          defaultValue: 4,
        },
        {
          name: "slaThreshold",
          label: "SLA Target (%)",
          type: "slider",
          min: 50,
          max: 100,
          defaultValue: 95,
          fullWidth: true,
        },
        {
          name: "termsAccepted",
          label: "I confirm all configuration values are production-ready",
          type: "checkbox",
          defaultValue: true,
          fullWidth: true,
          validation: { required: "Confirmation is required" },
        },
      ],
    },
  ],
});

export const KITCHEN_SINK_CODE = `// Every built-in FormEngine control renders with Shadcn UI components
const fullForm = defineFormSchema({
  columns: 2,
  sections: [
    {
      id: "advanced-inputs",
      title: "Shadcn Field Controls",
      columns: 2,
      fields: [
        { name: "department", label: "Department", type: "combobox", options: [...] },
        { name: "teams", label: "Assigned Teams", type: "multi-select", options: [...] },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
        { name: "tags", label: "Routing Tags", type: "tags" },
        { name: "rating", label: "Priority Rating", type: "rating" },
        { name: "slaThreshold", label: "SLA Target (%)", type: "slider", fullWidth: true },
        { name: "termsAccepted", label: "Confirm Settings", type: "checkbox", fullWidth: true },
      ],
    },
  ],
});`;

export const advancedInputsDefinition = defineFormSchema({
  id: "advanced-inputs-demo",
  layout: "compact",
  columns: 2,
  sections: [
    {
      id: "rich-editors-section",
      title: "Rich & Advanced Controls",
      description:
        "Upgraded inputs, @dnd-kit sortable uploads, dual-thumb range sliders, and lazy-loaded Lexical WYSIWYG & CodeMirror 6 editors.",
      columns: 2,
      fields: [
        {
          name: "adminPassword",
          label: "Admin Passphrase",
          type: "password",
          showStrengthMeter: true,
          placeholder: "Enter a strong passphrase",
          validation: { required: true, minLength: 8 },
        },
        {
          name: "supportPhone",
          label: "Escalation Phone",
          type: "tel",
          showCountryCode: true,
          placeholder: "(415) 555-0192",
        },
        {
          name: "workerConcurrency",
          label: "Worker Concurrency",
          type: "number",
          showStepper: true,
          min: 1,
          max: 64,
          step: 1,
          defaultValue: 8,
        },
        {
          name: "budgetWindow",
          label: "Monthly Budget Range ($)",
          type: "slider",
          range: true,
          min: 100,
          max: 5000,
          step: 100,
          defaultValue: [500, 2500],
        },
        {
          name: "attachments",
          label: "Policy Attachments (Drag to Reorder)",
          type: "multi-file",
          accept: ".pdf,.png,.jpg,.jpeg,image/*,application/pdf",
          maxSizeBytes: 5 * 1024 * 1024,
          fullWidth: true,
          description: "Supports PDF & image files up to 5 MB each.",
        },
        {
          name: "releaseNotes",
          label: "Release Notes (editorcn Comprehensive Preset)",
          type: "wysiwyg",
          editorPreset: "comprehensive",
          fullWidth: true,
          defaultValue:
            "<h3>Platform Release 2.4</h3><p>Includes <strong>interactive tables</strong>, <em>Mermaid diagrams</em>, callouts, and Markdown import/export.</p><table><tbody><tr><th><p>Service</p></th><th><p>Status</p></th><th><p>Latency</p></th></tr><tr><td><p>Outbox Relay</p></td><td><p>Healthy</p></td><td><p>12ms</p></td></tr><tr><td><p>Dynamic RBAC</p></td><td><p>Healthy</p></td><td><p>4ms</p></td></tr></tbody></table>",
        },
        {
          name: "webhookPayload",
          label: "Webhook Template (CodeMirror 6)",
          type: "code",
          codeLanguage: "json",
          fullWidth: true,
          defaultValue:
            '{\n  "event": "invoice.posted",\n  "retryPolicy": "exponential"\n}',
        },
      ],
    },
  ],
});

export const ADVANCED_INPUTS_CODE = `const richForm = defineFormSchema({
  layout: "compact",
  columns: 2,
  sections: [
    {
      id: "rich-editors-section",
      title: "Rich & Advanced Controls",
      columns: 2,
      fields: [
        { name: "adminPassword", label: "Admin Passphrase", type: "password", showStrengthMeter: true },
        { name: "supportPhone", label: "Escalation Phone", type: "tel", showCountryCode: true },
        { name: "workerConcurrency", label: "Worker Concurrency", type: "number", showStepper: true, min: 1, max: 64 },
        { name: "budgetWindow", label: "Monthly Budget Range ($)", type: "slider", range: true, min: 100, max: 5000, step: 100 },
        { name: "attachments", label: "Policy Attachments", type: "multi-file", accept: ".pdf,.png,.jpg", maxSizeBytes: 5 * 1024 * 1024, fullWidth: true },
        { name: "releaseNotes", label: "Release Notes", type: "wysiwyg", editorPreset: "comprehensive", fullWidth: true },
        { name: "webhookPayload", label: "Webhook Template", type: "code", codeLanguage: "json", fullWidth: true },
      ],
    },
  ],
});`;
