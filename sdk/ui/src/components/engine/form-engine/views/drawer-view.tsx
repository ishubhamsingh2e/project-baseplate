import type { UseFormReturn, FieldValues } from "react-hook-form";
import { FormFieldsetRenderer } from "../form-fieldset-renderer";
import { FormInlinesRenderer } from "../form-inlines-renderer";
import type {
  FormFieldset,
  FormInlineConfig,
  FormOrientation,
  FormDensity,
} from "../types";

export interface DrawerViewProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  fieldsets: FormFieldset<TFieldValues>[];
  inlines?: FormInlineConfig<TFieldValues>[];
  form: UseFormReturn<TFieldValues>;
  header?: React.ReactNode;
  orientation?: FormOrientation;
  density?: FormDensity;
  columns?: 1 | 2;
}

export function DrawerView<TFieldValues extends FieldValues = FieldValues>({
  fieldsets,
  inlines,
  form,
  header,
  orientation,
  density = "relaxed",
  columns = 1,
}: DrawerViewProps<TFieldValues>) {
  return (
    <div className="flex flex-col h-full overflow-hidden bg-background font-sans">
      {header && <div className="shrink-0">{header}</div>}

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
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
    </div>
  );
}
