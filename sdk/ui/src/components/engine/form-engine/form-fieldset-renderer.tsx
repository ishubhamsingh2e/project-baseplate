import { useState } from "react";
import {
  useWatch,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  FieldDescription,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CaretDown as ChevronDown,
  CaretUp as ChevronUp,
} from "@phosphor-icons/react";
import { FormFieldRenderer } from "./form-field-renderer";
import { evaluateCondition } from "./conditions";
import { cn } from "@/lib/utils";
import type {
  FormFieldset,
  FormFieldGroup,
  FormOrientation,
  FormDensity,
  FormRowItem,
  FormFieldConfig,
} from "./types";

export interface FormFieldsetRendererProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  fieldset: FormFieldset<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density?: FormDensity;
  columns?: 1 | 2;
  bare?: boolean;
  showRequiredIndicator?: boolean;
  className?: string;
}

const COL_SPAN_CLASSES: Record<number, string> = {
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

function getFieldsetGridClass(isColumns2: boolean): string {
  if (isColumns2) {
    return "grid grid-cols-1 md:grid-cols-2 gap-0";
  }
  return "flex flex-col gap-0";
}

interface RowLayoutMeta {
  colSlot: "full" | "left" | "right";
  desktopRow: number;
}

function computeRowLayouts<TFieldValues extends FieldValues>(
  items: FormRowItem<TFieldValues>[],
  isColumns2: boolean,
): { layouts: RowLayoutMeta[]; maxDesktopRow: number } {
  if (!isColumns2) {
    return {
      layouts: items.map((_, idx) => ({ colSlot: "full", desktopRow: idx })),
      maxDesktopRow: Math.max(0, items.length - 1),
    };
  }

  const layouts: RowLayoutMeta[] = [];
  let desktopRow = 0;
  let col: 0 | 1 = 0;

  for (const item of items) {
    const spansFull =
      Array.isArray(item) ||
      Boolean(item.fullWidth || item.colSpan === 2 || item.colSpan === 12);

    if (spansFull) {
      if (col === 1) {
        desktopRow += 1;
        col = 0;
      }
      layouts.push({ colSlot: "full", desktopRow });
      desktopRow += 1;
    } else {
      const colSlot = col === 0 ? "left" : "right";
      layouts.push({ colSlot, desktopRow });
      if (col === 1) {
        desktopRow += 1;
        col = 0;
      } else {
        col = 1;
      }
    }
  }

  const maxDesktopRow =
    layouts.length > 0 ? layouts[layouts.length - 1].desktopRow : 0;
  return { layouts, maxDesktopRow };
}

function getRowCellClass(
  meta: RowLayoutMeta,
  index: number,
  total: number,
  maxDesktopRow: number,
  isColumns2: boolean,
  isCompact: boolean,
): string {
  const padTop = isCompact ? "pt-2" : "pt-2.5";
  const padBottom = isCompact ? "pb-2" : "pb-2.5";
  const mdPadTop = isCompact ? "md:pt-2" : "md:pt-2.5";
  const mdPadBottom = isCompact ? "md:pb-2" : "md:pb-2.5";

  const isFirstMobile = index === 0;
  const isLastMobile = index === total - 1;
  const isFirstDesktop = meta.desktopRow === 0;
  const isLastDesktop = meta.desktopRow === maxDesktopRow;

  return cn(
    "min-w-0",
    isFirstMobile ? "pt-0" : padTop,
    isLastMobile
      ? "pb-0"
      : cn(padBottom, "border-b border-dotted border-border/75"),
    isColumns2 && [
      isFirstDesktop ? "md:pt-0" : mdPadTop,
      isLastDesktop
        ? "md:pb-0 md:border-b-0"
        : cn(mdPadBottom, "md:border-b md:border-dotted md:border-border/75"),
      meta.colSlot === "full" && "md:col-span-2",
      meta.colSlot === "left" &&
        "md:pr-5 md:border-r md:border-dotted md:border-border/75",
      meta.colSlot === "right" && "md:pl-5",
    ],
  );
}

function getDefaultColSpan(count: number): number {
  if (count === 2) return 6;
  if (count === 3) return 4;
  if (count === 4) return 3;
  return 12;
}

function getRowKey<TFieldValues extends FieldValues>(
  rowItem: FormRowItem<TFieldValues>,
): string {
  return Array.isArray(rowItem)
    ? rowItem.map((f) => String(f.name)).join("|")
    : String(rowItem.name);
}

function ConditionalFieldsetRow<TFieldValues extends FieldValues>({
  rowItem,
  form,
  orientation,
  density,
  showRequiredIndicator,
  cellClassName,
}: {
  rowItem: FormFieldConfig<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density: FormDensity;
  showRequiredIndicator?: boolean;
  cellClassName: string;
}) {
  const values = useWatch({ control: form.control }) as TFieldValues;
  if (!evaluateCondition(rowItem.visibleWhen, values)) {
    return null;
  }
  return (
    <div className={cellClassName}>
      <FormFieldRenderer
        field={rowItem}
        form={form}
        orientation={orientation}
        density={density}
        showRequiredIndicator={showRequiredIndicator}
      />
    </div>
  );
}

function FieldsetRow<TFieldValues extends FieldValues>({
  rowItem,
  form,
  orientation,
  density,
  showRequiredIndicator,
  cellClassName,
}: {
  rowItem: FormRowItem<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density: FormDensity;
  showRequiredIndicator?: boolean;
  cellClassName: string;
}) {
  if (!Array.isArray(rowItem)) {
    if (rowItem.visibleWhen) {
      return (
        <ConditionalFieldsetRow
          rowItem={rowItem}
          form={form}
          orientation={orientation}
          density={density}
          showRequiredIndicator={showRequiredIndicator}
          cellClassName={cellClassName}
        />
      );
    }
    return (
      <div className={cellClassName}>
        <FormFieldRenderer
          field={rowItem}
          form={form}
          orientation={orientation}
          density={density}
          showRequiredIndicator={showRequiredIndicator}
        />
      </div>
    );
  }

  const defaultColSpan = getDefaultColSpan(rowItem.length);
  return (
    <div
      className={cn(
        cellClassName,
        "grid grid-cols-1 sm:grid-cols-12 gap-0 items-start",
      )}
    >
      {rowItem.map(
        (fieldConfig: FormFieldConfig<TFieldValues>, idx: number) => {
          const colSpan = fieldConfig.colSpan || defaultColSpan;
          const spanClass = COL_SPAN_CLASSES[colSpan] || "sm:col-span-6";
          const isFirst = idx === 0;
          const isLast = idx === rowItem.length - 1;
          return (
            <div
              key={String(fieldConfig.name)}
              className={cn(
                "col-span-12 min-w-0",
                spanClass,
                !isFirst && "pt-2 sm:pt-0 sm:pl-4",
                !isLast &&
                  "pb-2 border-b border-dotted border-border/75 sm:pb-0 sm:border-b-0 sm:pr-4 sm:border-r sm:border-dotted sm:border-border/75",
              )}
            >
              <FormFieldRenderer
                field={fieldConfig}
                form={form}
                orientation={orientation}
                density={density}
                showRequiredIndicator={showRequiredIndicator}
              />
            </div>
          );
        },
      )}
    </div>
  );
}

function renderFieldsetRows<TFieldValues extends FieldValues>({
  items,
  form,
  orientation,
  density,
  isColumns2,
  isCompact,
  bare,
  showRequiredIndicator,
}: {
  items: FormRowItem<TFieldValues>[];
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density: FormDensity;
  isColumns2: boolean;
  isCompact: boolean;
  bare?: boolean;
  showRequiredIndicator?: boolean;
}) {
  const { layouts, maxDesktopRow } = computeRowLayouts(items, isColumns2);
  return items.map((rowItem, idx) => (
    <FieldsetRow
      key={getRowKey(rowItem)}
      rowItem={rowItem}
      form={form}
      orientation={orientation}
      density={density}
      showRequiredIndicator={showRequiredIndicator}
      cellClassName={
        bare
          ? cn(
              "min-w-0",
              isColumns2 && layouts[idx]?.colSlot === "full" && "md:col-span-2",
            )
          : getRowCellClass(
              layouts[idx],
              idx,
              items.length,
              maxDesktopRow,
              isColumns2,
              isCompact,
            )
      }
    />
  ));
}

function VisualFieldGroupInner<TFieldValues extends FieldValues>({
  group,
  form,
  orientation,
  density,
  parentColumns,
}: {
  group: FormFieldGroup<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density: FormDensity;
  parentColumns: 1 | 2;
}) {
  const isCompact = density === "compact";
  const groupCols = group.columns ?? parentColumns;
  const isColumns2 = groupCols === 2;
  const gridClass = getFieldsetGridClass(isColumns2);

  return (
    <FieldSet className={cn("gap-3", isCompact ? "pt-3" : "pt-4")}>
      {(group.title || group.description) && (
        <div className="space-y-0.5">
          {group.title && (
            <FieldLegend variant="label" className="mb-0 font-semibold">
              {group.title}
            </FieldLegend>
          )}
          {group.description && (
            <FieldDescription>{group.description}</FieldDescription>
          )}
        </div>
      )}
      <FieldGroup className={gridClass}>
        {renderFieldsetRows({
          items: group.fields,
          form,
          orientation,
          density,
          isColumns2,
          isCompact,
        })}
      </FieldGroup>
    </FieldSet>
  );
}

function ConditionalGroupGuard<TFieldValues extends FieldValues>(props: {
  group: FormFieldGroup<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density: FormDensity;
  parentColumns: 1 | 2;
}) {
  const values = useWatch({ control: props.form.control }) as TFieldValues;
  if (!evaluateCondition(props.group.visibleWhen, values)) {
    return null;
  }
  return <VisualFieldGroupInner {...props} />;
}

function VisualFieldGroup<TFieldValues extends FieldValues>(props: {
  group: FormFieldGroup<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density: FormDensity;
  parentColumns: 1 | 2;
}) {
  if (props.group.visibleWhen) {
    return <ConditionalGroupGuard {...props} />;
  }
  return <VisualFieldGroupInner {...props} />;
}

function FieldsetCardHeader<TFieldValues extends FieldValues>({
  fieldset,
  collapsed,
  onToggle,
}: {
  fieldset: FormFieldset<TFieldValues>;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <CardHeader className="border-b border-border/50">
      <div className="flex items-center gap-2 min-w-0">
        {fieldset.icon}
        {fieldset.title && (
          <CardTitle className="text-sm font-semibold text-foreground">
            {fieldset.title}
          </CardTitle>
        )}
        {fieldset.badge && (
          <Badge variant="secondary" className="font-mono text-[10px]">
            {fieldset.badge}
          </Badge>
        )}
      </div>
      {fieldset.description && (
        <CardDescription>{fieldset.description}</CardDescription>
      )}
      {fieldset.collapsible && (
        <CardAction>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand section" : "Collapse section"}
            onClick={onToggle}
            className="text-muted-foreground cursor-pointer"
          >
            {collapsed ? (
              <ChevronDown className="size-3.5" />
            ) : (
              <ChevronUp className="size-3.5" />
            )}
          </Button>
        </CardAction>
      )}
    </CardHeader>
  );
}

function BareFieldsetBody<TFieldValues extends FieldValues = FieldValues>({
  fieldset,
  form,
  orientation,
  density = "relaxed",
  isColumns2,
  isCompact,
  showRequiredIndicator,
  className,
}: {
  fieldset: FormFieldset<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density?: FormDensity;
  isColumns2: boolean;
  isCompact: boolean;
  showRequiredIndicator: boolean;
  className?: string;
}) {
  return (
    <div className={cn("font-sans space-y-4", className)}>
      {(fieldset.title || fieldset.description) && (
        <div className="space-y-1">
          {fieldset.title && (
            <h2 className="text-sm font-semibold text-foreground">
              {fieldset.title}
            </h2>
          )}
          {fieldset.description && (
            <p className="text-xs text-muted-foreground">
              {fieldset.description}
            </p>
          )}
        </div>
      )}
      {fieldset.fields.length > 0 && (
        <FieldGroup
          className={cn(
            isColumns2
              ? "grid grid-cols-1 md:grid-cols-2 gap-4"
              : "flex flex-col gap-5",
          )}
        >
          {renderFieldsetRows({
            items: fieldset.fields,
            form,
            orientation,
            density,
            isColumns2,
            isCompact,
            bare: true,
            showRequiredIndicator,
          })}
        </FieldGroup>
      )}
    </div>
  );
}

function FormFieldsetRendererInner<
  TFieldValues extends FieldValues = FieldValues,
>({
  fieldset,
  form,
  orientation,
  density = "relaxed",
  columns = 1,
  bare = false,
  showRequiredIndicator = true,
  className,
}: FormFieldsetRendererProps<TFieldValues>) {
  const [collapsed, setCollapsed] = useState(
    fieldset.defaultCollapsed ?? false,
  );

  const effectiveColumns = fieldset.columns ?? columns;
  const isColumns2 = effectiveColumns === 2;
  const isCompact = density === "compact";
  const gridClass = getFieldsetGridClass(isColumns2);

  if (bare) {
    return (
      <BareFieldsetBody
        fieldset={fieldset}
        form={form}
        orientation={orientation}
        density={density}
        isColumns2={isColumns2}
        isCompact={isCompact}
        showRequiredIndicator={showRequiredIndicator}
        className={className}
      />
    );
  }

  const hasHeader = Boolean(
    fieldset.title || fieldset.description || fieldset.collapsible,
  );

  return (
    <Card
      size={isCompact ? "sm" : "default"}
      data-slot="form-card"
      className={cn("font-sans transition-colors", className)}
    >
      {hasHeader && (
        <FieldsetCardHeader
          fieldset={fieldset}
          collapsed={collapsed}
          onToggle={() => setCollapsed((prev) => !prev)}
        />
      )}

      {!collapsed && (
        <CardContent className="space-y-4">
          {fieldset.fields.length > 0 && (
            <FieldGroup className={gridClass}>
              {renderFieldsetRows({
                items: fieldset.fields,
                form,
                orientation,
                density,
                isColumns2,
                isCompact,
                showRequiredIndicator,
              })}
            </FieldGroup>
          )}

          {fieldset.groups && fieldset.groups.length > 0 && (
            <div className={isCompact ? "space-y-4" : "space-y-6"}>
              {fieldset.groups.map((group) => (
                <VisualFieldGroup
                  key={group.id}
                  group={group}
                  form={form}
                  orientation={orientation}
                  density={density}
                  parentColumns={effectiveColumns}
                />
              ))}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

function ConditionalFieldsetGuard<TFieldValues extends FieldValues>(
  props: FormFieldsetRendererProps<TFieldValues>,
) {
  const values = useWatch({ control: props.form.control }) as TFieldValues;
  if (!evaluateCondition(props.fieldset.visibleWhen, values)) {
    return null;
  }
  return <FormFieldsetRendererInner {...props} />;
}

export function FormFieldsetRenderer<
  TFieldValues extends FieldValues = FieldValues,
>(props: FormFieldsetRendererProps<TFieldValues>) {
  if (props.fieldset.visibleWhen) {
    return <ConditionalFieldsetGuard {...props} />;
  }
  return <FormFieldsetRendererInner {...props} />;
}
