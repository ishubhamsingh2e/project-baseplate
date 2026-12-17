import {
  useFieldArray,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Trash as Trash2 } from "@phosphor-icons/react";
import { FormFieldRenderer } from "./form-field-renderer";
import { cn } from "@/lib/utils";
import type { FormInlineConfig, FormOrientation, FormDensity } from "./types";

const INLINE_COL_SPAN_CLASSES: Record<number, string> = {
  1: "sm:col-span-1",
  2: "sm:col-span-2",
  3: "sm:col-span-3",
  4: "sm:col-span-4",
  5: "sm:col-span-5",
  6: "sm:col-span-6",
  7: "sm:col-span-7",
  8: "sm:col-span-8",
  9: "sm:col-span-9",
  10: "sm:col-span-10",
  11: "sm:col-span-11",
  12: "sm:col-span-12",
};

export interface FormInlinesRendererProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  inline: FormInlineConfig<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density?: FormDensity;
}

export function FormInlinesRenderer<
  TFieldValues extends FieldValues = FieldValues,
>({
  inline,
  form,
  orientation,
  density = "relaxed",
}: FormInlinesRendererProps<TFieldValues>) {
  const { control } = form;
  const { fields, append, remove } = useFieldArray({
    control,
    name: inline.name as any,
  });

  const isTabular = inline.type === "tabular";
  const isCompact = density === "compact";

  const handleAddRow = () => {
    const newRow = inline.defaultRowValue ? { ...inline.defaultRowValue } : {};
    append(newRow as any);
  };

  return (
    <Card size={isCompact ? "sm" : "default"} className="font-sans">
      <CardHeader className="border-b border-border/50">
        <div className="flex items-center gap-2">
          <CardTitle className="text-sm font-semibold text-foreground">
            {inline.title}
          </CardTitle>
          <Badge variant="secondary" className="font-mono text-[10px]">
            {fields.length} {fields.length === 1 ? "RECORD" : "RECORDS"}
          </Badge>
          {inline.badge && (
            <Badge variant="outline" className="font-mono text-[10px]">
              {inline.badge}
            </Badge>
          )}
        </div>
        {inline.description && (
          <CardDescription>{inline.description}</CardDescription>
        )}
        {inline.canAdd !== false && (
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={handleAddRow}
              className="gap-1 cursor-pointer font-sans"
            >
              <Plus className="size-3" />
              <span>Add {inline.title}</span>
            </Button>
          </CardAction>
        )}
      </CardHeader>

      <CardContent className={cn(isTabular && "p-0")}>
        {isTabular ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="w-10 text-center font-mono">#</TableHead>
                {inline.fields.map((f) => (
                  <TableHead key={String(f.name)}>
                    {f.label}
                    {(f.required || f.validation?.required) && (
                      <span
                        className="text-destructive ml-0.5"
                        aria-hidden="true"
                      >
                        *
                      </span>
                    )}
                  </TableHead>
                ))}
                {inline.canDelete !== false && <TableHead className="w-10" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {fields.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={inline.fields.length + 2}
                    className="py-6 text-center text-xs text-muted-foreground italic"
                  >
                    No records added yet. Click &quot;Add {inline.title}&quot;
                    above to insert a row.
                  </TableCell>
                </TableRow>
              ) : (
                fields.map((item, index) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-center font-mono text-[11px] text-muted-foreground">
                      {index + 1}
                    </TableCell>
                    {inline.fields.map((f) => {
                      const indexedField = {
                        ...f,
                        name: `${String(inline.name)}.${index}.${String(f.name)}` as any,
                        hideLabel: true,
                      };
                      return (
                        <TableCell key={String(f.name)} className="align-top">
                          <FormFieldRenderer
                            field={indexedField}
                            form={form}
                            orientation="vertical"
                            density={density}
                          />
                        </TableCell>
                      );
                    })}
                    {inline.canDelete !== false && (
                      <TableCell className="text-center align-middle">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => remove(index)}
                          aria-label={`Delete row ${index + 1}`}
                          className="text-muted-foreground hover:text-destructive cursor-pointer"
                          title="Delete row"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        ) : (
          <div className={cn(isCompact ? "space-y-3" : "space-y-4")}>
            {fields.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-4 italic">
                No records added yet. Click &quot;Add {inline.title}&quot; to
                insert an item.
              </p>
            ) : (
              fields.map((item, index) => (
                <Card key={item.id} size="sm" className="bg-muted/20">
                  <CardHeader className="border-b border-border/40">
                    <CardTitle className="font-mono text-xs font-semibold">
                      #{index + 1} • {inline.title}
                    </CardTitle>
                    {inline.canDelete !== false && (
                      <CardAction>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Remove ${inline.title} #${index + 1}`}
                          onClick={() => remove(index)}
                          className="text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </CardAction>
                    )}
                  </CardHeader>
                  <CardContent className="grid grid-cols-12 gap-3">
                    {inline.fields.map((f) => {
                      const indexedField = {
                        ...f,
                        name: `${String(inline.name)}.${index}.${String(f.name)}` as any,
                      };
                      return (
                        <div
                          key={String(f.name)}
                          className={cn(
                            "col-span-12",
                            f.colSpan ? INLINE_COL_SPAN_CLASSES[f.colSpan] : "",
                          )}
                        >
                          <FormFieldRenderer
                            field={indexedField}
                            form={form}
                            orientation={orientation}
                            density={density}
                          />
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
