import {
  AppIcon,
  Badge,
  Button,
  FormSectionCard,
  Input,
  Label,
  MasterFormLayout,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StickyActionBar,
} from "@platform/ui";
import { ArrowRight, FileArrowUp } from "@phosphor-icons/react";
import type {
  ExportFormat,
  ReportOutputConfig,
  ReportTemplate,
  TemplateInspectionResult,
} from "../../api";

interface ReportTemplateChooserStepProps {
  canManageTemplates: boolean;
  uploadFileName: string;
  inspectingTemplate: boolean;
  inspection: TemplateInspectionResult | null;
  uploadTemplateName: string;
  setUploadTemplateName: (name: string) => void;
  isUploadingTemplate: boolean;
  onFilePicked: (file?: File) => void;
  onUploadAndUse: () => void;
  templates: ReportTemplate[];
  selectedExistingTemplateId: string;
  setSelectedExistingTemplateId: (id: string) => void;
  onCompleteStep: (outputs: ReportOutputConfig[]) => void;
}

export function ReportTemplateChooserStep({
  canManageTemplates,
  uploadFileName,
  inspectingTemplate,
  inspection,
  uploadTemplateName,
  setUploadTemplateName,
  isUploadingTemplate,
  onFilePicked,
  onUploadAndUse,
  templates,
  selectedExistingTemplateId,
  setSelectedExistingTemplateId,
  onCompleteStep,
}: ReportTemplateChooserStepProps) {
  return (
    <MasterFormLayout
      maxWidth="full"
      header={
        <StickyActionBar
          title="New SQL Report — Choose Template"
          subtitle="Upload a DOCX, ODT, or Typst template (auto-inferred), pick an existing template, or skip to use CSV."
          primaryAction={{
            id: "skip-csv",
            label: "Skip (Use CSV)",
            variant: "secondary",
            icon: <AppIcon icon={ArrowRight} size="sm" />,
            onClick: () => onCompleteStep([{ format: "csv", templateId: null }]),
          }}
        />
      }
    >
      <div className="space-y-4">
        <FormSectionCard
          title="Upload Template File"
          description="Supports .docx, .odt, and .typ / .typst. Format and placeholders are inferred automatically."
        >
          <div className="space-y-3">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-border bg-muted/20 p-6 text-center transition hover:bg-muted/40">
              <AppIcon icon={FileArrowUp} size="md" color="muted" />
              <span className="mt-2 text-xs font-medium">
                {uploadFileName || "Click to choose a template file"}
              </span>
              <span className="mt-0.5 text-[11px] text-muted-foreground">
                .docx, .odt, .typ, .typst
              </span>
              <input
                type="file"
                accept=".docx,.odt,.typ,.typst"
                className="hidden"
                disabled={!canManageTemplates}
                onChange={(e) => {
                  onFilePicked(e.target.files?.[0]);
                }}
              />
            </label>

            {inspectingTemplate && (
              <p className="text-xs text-muted-foreground">
                Inspecting file format and placeholders...
              </p>
            )}

            {inspection && (
              <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Inferred Type</span>
                  <Badge
                    variant={inspection.valid ? "default" : "destructive"}
                    className="uppercase"
                  >
                    {inspection.valid ? inspection.format : "Invalid"}
                  </Badge>
                </div>
                {!inspection.valid && (
                  <p className="text-destructive">{inspection.errorMessage}</p>
                )}
                {inspection.valid && inspection.placeholders.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] text-muted-foreground">
                      Detected placeholders ({inspection.placeholders.length}):
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {inspection.placeholders.map((ph) => (
                        <Badge
                          key={ph}
                          variant="outline"
                          className="font-mono text-[10px]"
                        >
                          {ph}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {inspection?.valid && (
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-55 flex-1 space-y-1">
                  <Label className="text-xs">Template Name</Label>
                  <Input
                    value={uploadTemplateName}
                    onChange={(e) => setUploadTemplateName(e.target.value)}
                    placeholder="e.g. Monthly Statement"
                    className="h-8 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 gap-1.5"
                  disabled={isUploadingTemplate}
                  onClick={onUploadAndUse}
                >
                  <span>
                    {isUploadingTemplate
                      ? "Saving Template..."
                      : `Use ${inspection.format.toUpperCase()} Template`}
                  </span>
                  <AppIcon icon={ArrowRight} size="sm" />
                </Button>
              </div>
            )}
          </div>
        </FormSectionCard>

        <FormSectionCard
          title="Existing Saved Template"
          description="Reuse a template already saved in this workspace."
        >
          {templates.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No saved templates yet. Upload one above or skip to use CSV.
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-60 flex-1 space-y-1">
                <Label className="text-xs">Template</Label>
                <Select
                  value={selectedExistingTemplateId}
                  onValueChange={(v) => setSelectedExistingTemplateId(v ?? "")}
                >
                  <SelectTrigger className="h-8 w-full text-xs">
                    <SelectValue placeholder="Choose a saved template..." />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name} ({t.format.toUpperCase()})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                disabled={!selectedExistingTemplateId}
                onClick={() => {
                  const chosen = templates.find(
                    (t) => t.id === selectedExistingTemplateId,
                  );
                  if (!chosen) return;
                  const fmt: ExportFormat =
                    chosen.format === "typst" ? "pdf" : chosen.format;
                  onCompleteStep([{ format: fmt, templateId: chosen.id }]);
                }}
              >
                <span>Continue with Template</span>
                <AppIcon icon={ArrowRight} size="sm" />
              </Button>
            </div>
          )}
        </FormSectionCard>
      </div>
    </MasterFormLayout>
  );
}
