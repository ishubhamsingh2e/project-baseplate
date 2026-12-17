import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Trash as Trash2,
  DotsSixVertical as GripVertical,
  WarningCircle as AlertCircle,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface LineItem {
  id: string;
  itemId?: string;
  sku?: string;
  description: string;
  quantity: number;
  uom: string;
  unitPrice: number;
  discountPercent?: number;
  taxRatePercent?: number;
  total: number;
}

export interface LineItemsGridProps {
  items: LineItem[];
  onChange?: (items: LineItem[]) => void;
  currencySymbol?: string;
  readOnly?: boolean;
  className?: string;
  availablePresets?: Array<{
    id: string;
    sku: string;
    description: string;
    unitPrice: number;
    uom: string;
  }>;
}

function calculateLineTotal(item: Partial<LineItem>): number {
  const qty = item.quantity || 0;
  const price = item.unitPrice || 0;
  const discount = item.discountPercent || 0;
  const discounted = price * (1 - discount / 100);
  return Math.round(qty * discounted * 100) / 100;
}

function LineItemRow({
  item,
  idx,
  readOnly,
  currencySymbol,
  availablePresets,
  onUpdate,
  onPresetSelect,
  onRemove,
}: {
  item: LineItem;
  idx: number;
  readOnly: boolean;
  currencySymbol: string;
  availablePresets: NonNullable<LineItemsGridProps["availablePresets"]>;
  onUpdate: (index: number, updates: Partial<LineItem>) => void;
  onPresetSelect: (index: number, presetSku: string) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <tr className="group hover:bg-muted/20 transition-colors">
      {/* Index & Handle */}
      <td className="py-2 px-3 text-center text-muted-foreground font-mono text-[11px]">
        {readOnly ? (
          idx + 1
        ) : (
          <div className="flex items-center justify-center gap-1">
            <GripVertical className="size-3 text-muted-foreground/40 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab" />
            <span>{idx + 1}</span>
          </div>
        )}
      </td>

      {/* Item Description */}
      <td className="py-2 px-3">
        {readOnly ? (
          <div className="space-y-0.5">
            {item.sku && (
              <span className="font-mono text-[10px] text-primary font-semibold block">
                [{item.sku}]
              </span>
            )}
            <span className="font-medium text-foreground">
              {item.description || "—"}
            </span>
          </div>
        ) : (
          <div className="space-y-1">
            {availablePresets.length > 0 && (
              <select
                aria-label={`Row ${idx + 1} catalog item`}
                value={item.sku || ""}
                onChange={(e) => onPresetSelect(idx, e.target.value)}
                className="w-full text-[11px] h-6 px-1.5 rounded border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Select Catalog Item (Optional)...</option>
                {availablePresets.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.sku} — {p.description} ({currencySymbol}
                    {p.unitPrice})
                  </option>
                ))}
              </select>
            )}
            <Input
              value={item.description}
              onChange={(e) => onUpdate(idx, { description: e.target.value })}
              placeholder="Line item description..."
              className="h-7 text-xs bg-background"
            />
          </div>
        )}
      </td>

      {/* Quantity */}
      <td className="py-2 px-3 text-right">
        {readOnly ? (
          <span className="font-mono">{item.quantity}</span>
        ) : (
          <Input
            type="number"
            min="0"
            step="any"
            value={item.quantity}
            onChange={(e) =>
              onUpdate(idx, { quantity: parseFloat(e.target.value) || 0 })
            }
            className="h-7 text-xs text-right font-mono bg-background"
          />
        )}
      </td>

      {/* UOM */}
      <td className="py-2 px-3 text-center">
        {readOnly ? (
          <span className="text-[11px] font-mono text-muted-foreground">
            {item.uom}
          </span>
        ) : (
          <select
            aria-label={`Row ${idx + 1} unit of measure`}
            value={item.uom}
            onChange={(e) => onUpdate(idx, { uom: e.target.value })}
            className="h-7 text-[11px] font-mono px-1.5 rounded border border-border bg-background text-foreground text-center focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="EA">EA</option>
            <option value="PCS">PCS</option>
            <option value="HRS">HRS</option>
            <option value="BOX">BOX</option>
            <option value="KG">KG</option>
            <option value="MTR">MTR</option>
          </select>
        )}
      </td>

      {/* Unit Price */}
      <td className="py-2 px-3 text-right">
        {readOnly ? (
          <span className="font-mono">
            {currencySymbol}
            {item.unitPrice.toFixed(2)}
          </span>
        ) : (
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.unitPrice}
            onChange={(e) =>
              onUpdate(idx, { unitPrice: parseFloat(e.target.value) || 0 })
            }
            className="h-7 text-xs text-right font-mono bg-background"
          />
        )}
      </td>

      {/* Tax % */}
      <td className="py-2 px-3 text-right">
        {readOnly ? (
          <span className="font-mono text-muted-foreground">
            {item.taxRatePercent || 0}%
          </span>
        ) : (
          <select
            aria-label={`Row ${idx + 1} tax rate`}
            value={item.taxRatePercent || 0}
            onChange={(e) =>
              onUpdate(idx, {
                taxRatePercent: parseFloat(e.target.value) || 0,
              })
            }
            className="h-7 text-[11px] font-mono px-1 rounded border border-border bg-background text-foreground text-right focus:outline-none focus:ring-1 focus:ring-primary w-full"
          >
            <option value="0">0% (Exempt)</option>
            <option value="5">5% (Reduced)</option>
            <option value="10">10% (Standard)</option>
            <option value="18">18% (GST/VAT)</option>
            <option value="20">20% (Standard)</option>
          </select>
        )}
      </td>

      {/* Amount */}
      <td className="py-2 px-3 text-right font-mono font-semibold text-foreground">
        {currencySymbol}
        {item.total.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </td>

      {/* Remove Action */}
      {!readOnly && (
        <td className="py-2 px-3 text-center">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => onRemove(idx)}
            className="size-6 text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10"
            title="Remove line"
          >
            <Trash2 className="size-3" />
          </Button>
        </td>
      )}
    </tr>
  );
}

export function LineItemsGrid({
  items,
  onChange,
  currencySymbol = "$",
  readOnly = false,
  className,
  availablePresets = [],
}: LineItemsGridProps) {
  const handleUpdateItem = (index: number, updates: Partial<LineItem>) => {
    if (!onChange) return;
    const next = [...items];
    const updated = { ...next[index], ...updates };
    updated.total = calculateLineTotal(updated);
    next[index] = updated;
    onChange(next);
  };

  const handleAddItem = () => {
    if (!onChange) return;
    const newItem: LineItem = {
      id: `line-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      description: "",
      quantity: 1,
      uom: "EA",
      unitPrice: 0,
      discountPercent: 0,
      taxRatePercent: 10,
      total: 0,
    };
    onChange([...items, newItem]);
  };

  const handleRemoveItem = (index: number) => {
    if (!onChange) return;
    const next = items.filter((_, i) => i !== index);
    onChange(next);
  };

  const handlePresetSelect = (index: number, presetSku: string) => {
    const preset = availablePresets.find((p) => p.sku === presetSku);
    if (!preset) return;
    handleUpdateItem(index, {
      itemId: preset.id,
      sku: preset.sku,
      description: preset.description,
      unitPrice: preset.unitPrice,
      uom: preset.uom,
    });
  };

  return (
    <div
      data-slot="line-items-grid"
      className={cn("w-full space-y-3 font-sans select-none", className)}
    >
      <div className="rounded-lg border border-border overflow-hidden bg-card shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                <th className="py-2.5 px-3 w-8 text-center">#</th>
                <th className="py-2.5 px-3 min-w-55">Item & Description</th>
                <th className="py-2.5 px-3 w-24 text-right">Qty</th>
                <th className="py-2.5 px-3 w-20 text-center">UOM</th>
                <th className="py-2.5 px-3 w-28 text-right">Unit Price</th>
                <th className="py-2.5 px-3 w-24 text-right">Tax %</th>
                <th className="py-2.5 px-3 w-32 text-right">Amount</th>
                {!readOnly && (
                  <th className="py-2.5 px-3 w-10 text-center"></th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="py-8 text-center text-muted-foreground"
                  >
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <AlertCircle className="size-4 text-muted-foreground/60" />
                      <span className="text-xs">No line items added yet</span>
                      {!readOnly && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleAddItem}
                          className="mt-2 h-7 text-xs gap-1"
                        >
                          <Plus className="size-3" />
                          <span>Add First Line</span>
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <LineItemRow
                    key={item.id}
                    item={item}
                    idx={idx}
                    readOnly={readOnly}
                    currencySymbol={currencySymbol}
                    availablePresets={availablePresets}
                    onUpdate={handleUpdateItem}
                    onPresetSelect={handlePresetSelect}
                    onRemove={handleRemoveItem}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Actions Bar */}
        {!readOnly && (
          <div className="flex items-center justify-between border-t border-border bg-muted/20 px-4 py-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAddItem}
              className="h-7 text-xs gap-1 font-medium bg-card hover:bg-muted"
            >
              <Plus className="size-3.5 text-primary" />
              <span>Add Line Item</span>
            </Button>

            <span className="text-[11px] text-muted-foreground">
              {items.length} {items.length === 1 ? "line item" : "line items"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
