import type { FieldValues, UseFormReturn } from "react-hook-form";
import { FormFieldsetRenderer } from "../form-fieldset-renderer";
import { FormInlinesRenderer } from "../form-inlines-renderer";
import type {
  FormDensity,
  FormFieldset,
  FormInlineConfig,
  FormOrientation,
} from "../types";

export interface PlainViewProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  fieldsets: FormFieldset<TFieldValues>[];
  inlines?: FormInlineConfig<TFieldValues>[];
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density?: FormDensity;
  columns?: 1 | 2;
  showRequiredIndicator?: boolean;
}

export function PlainView<TFieldValues extends FieldValues = FieldValues>({
  fieldsets,
  inlines,
  form,
  orientation,
  density = "compact",
  columns = 1,
  showRequiredIndicator = true,
}: PlainViewProps<TFieldValues>) {
  return (
    <div className="space-y-5">
      {fieldsets.map((fieldset) => (
        <FormFieldsetRenderer
          key={fieldset.id}
          fieldset={fieldset}
          form={form}
          orientation={orientation}
          density={density}
          columns={columns}
          bare
          showRequiredIndicator={showRequiredIndicator}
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
  );
}
