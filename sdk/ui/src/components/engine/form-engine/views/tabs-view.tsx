import { useState } from "react";
import {
  useWatch,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { FormFieldsetRenderer } from "../form-fieldset-renderer";
import { FormInlinesRenderer } from "../form-inlines-renderer";
import { Badge } from "@/components/ui/badge";
import { evaluateCondition } from "../conditions";
import { extractFieldsetFields } from "../schema-compiler";
import type {
  FormFieldset,
  FormInlineConfig,
  FormOrientation,
  FormDensity,
} from "../types";

export interface TabsViewProps<TFieldValues extends FieldValues = FieldValues> {
  fieldsets: FormFieldset<TFieldValues>[];
  inlines?: FormInlineConfig<TFieldValues>[];
  form: UseFormReturn<TFieldValues>;
  header?: React.ReactNode;
  orientation?: FormOrientation;
  density?: FormDensity;
  columns?: 1 | 2;
}

export function TabsView<TFieldValues extends FieldValues = FieldValues>({
  fieldsets,
  inlines,
  form,
  header,
  orientation,
  density = "relaxed",
  columns = 1,
}: TabsViewProps<TFieldValues>) {
  const watchedValues = useWatch({ control: form.control }) as TFieldValues;
  const visibleFieldsets = fieldsets.filter((fs) =>
    evaluateCondition(fs.visibleWhen, watchedValues),
  );
  const [activeTab, setActiveTab] = useState(
    visibleFieldsets[0]?.id || "general",
  );

  const effectiveActiveTab = visibleFieldsets.some((fs) => fs.id === activeTab)
    ? activeTab
    : visibleFieldsets[0]?.id || "general";

  const {
    formState: { errors },
  } = form;

  const getFieldsetErrorCount = (fieldset: FormFieldset<TFieldValues>) => {
    let count = 0;
    const fsFields = extractFieldsetFields(fieldset, watchedValues, true);
    for (const f of fsFields) {
      if ((errors as Record<string, unknown>)[String(f.name)]) count++;
    }
    return count;
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background font-sans">
      {header && <div className="shrink-0">{header}</div>}

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-4xl space-y-6">
          <Tabs
            value={effectiveActiveTab}
            onValueChange={setActiveTab}
            className="w-full"
          >
            <TabsList className="mb-4">
              {visibleFieldsets.map((fieldset) => {
                const errCount = getFieldsetErrorCount(fieldset);
                return (
                  <TabsTrigger
                    key={fieldset.id}
                    value={fieldset.id}
                    className="gap-2 text-xs font-medium cursor-pointer font-sans"
                  >
                    <span>{fieldset.title || fieldset.id}</span>
                    {errCount > 0 && (
                      <Badge
                        variant="destructive"
                        className="size-4 p-0 flex items-center justify-center font-mono text-[9px] rounded-full"
                      >
                        {errCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {visibleFieldsets.map((fieldset) => (
              <TabsContent
                key={fieldset.id}
                value={fieldset.id}
                className="space-y-4"
              >
                <FormFieldsetRenderer
                  fieldset={fieldset}
                  form={form}
                  orientation={orientation}
                  density={density}
                  columns={columns}
                />
              </TabsContent>
            ))}
          </Tabs>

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
    </div>
  );
}
