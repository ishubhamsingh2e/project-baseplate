import type { ReactNode } from "react";
import type { UseFormReturn, FieldValues } from "react-hook-form";
import { MasterFormLayout } from "@/components/engine/layouts";
import { FormFieldsetRenderer } from "../form-fieldset-renderer";
import { FormInlinesRenderer } from "../form-inlines-renderer";
import type {
  FormFieldset,
  FormInlineConfig,
  FormOrientation,
  FormDensity,
} from "../types";

export interface MasterViewProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  fieldsets: FormFieldset<TFieldValues>[];
  sidebarFieldsets?: FormFieldset<TFieldValues>[];
  inlines?: FormInlineConfig<TFieldValues>[];
  form: UseFormReturn<TFieldValues>;
  sidebar?: ReactNode;
  header?: ReactNode;
  orientation?: FormOrientation;
  density?: FormDensity;
  columns?: 1 | 2;
}

export function MasterView<TFieldValues extends FieldValues = FieldValues>({
  fieldsets,
  sidebarFieldsets,
  inlines,
  form,
  sidebar,
  header,
  orientation,
  density = "relaxed",
  columns = 1,
}: MasterViewProps<TFieldValues>) {
  return (
    <MasterFormLayout
      header={header}
      sidebar={
        sidebar || (sidebarFieldsets && sidebarFieldsets.length > 0) ? (
          <div className="space-y-4">
            {sidebar}
            {sidebarFieldsets?.map((fieldset) => (
              <FormFieldsetRenderer
                key={fieldset.id}
                fieldset={fieldset}
                form={form}
                orientation={orientation}
                density={density}
                columns={1}
              />
            ))}
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {fieldsets.map((fieldset) => (
          <FormFieldsetRenderer
            key={fieldset.id}
            fieldset={fieldset}
            form={form}
            orientation={orientation}
            density={density}
            columns={columns}
          />
        ))}

        {inlines?.map((inline) => (
          <FormInlinesRenderer
            key={inline.id}
            inline={inline}
            form={form}
            orientation={orientation}
            density={density}
          />
        ))}
      </div>
    </MasterFormLayout>
  );
}
