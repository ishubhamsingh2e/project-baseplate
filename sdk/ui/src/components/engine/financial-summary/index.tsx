import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Calendar, Clock } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface TaxBreakdown {
  label: string;
  amount: number;
  ratePercent?: number;
}

export interface FinancialSummaryProps {
  subtotal: number;
  taxTotal: number;
  taxes?: TaxBreakdown[];
  discountTotal?: number;
  shippingTotal?: number;
  grandTotal: number;
  currencySymbol?: string;
  currencyCode?: string;
  dueDate?: string;
  paymentTerms?: string;
  balanceDue?: number;
  className?: string;
}

export function FinancialSummary({
  subtotal,
  taxTotal,
  taxes = [],
  discountTotal = 0,
  shippingTotal = 0,
  grandTotal,
  currencySymbol = "$",
  currencyCode = "USD",
  dueDate,
  paymentTerms = "Net 30 Days",
  balanceDue,
  className,
}: FinancialSummaryProps) {
  const formatMoney = (val: number) =>
    `${currencySymbol}${val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div
      data-slot="financial-summary"
      className={cn(
        "rounded-lg border border-border/40 bg-card text-card-foreground shadow-xs overflow-hidden font-sans select-none p-5",
        className,
      )}
    >
      {/* Header (Clean, no icon, no border, no shadow) */}
      <div className="flex items-center justify-between pb-3 mb-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Financial Summary
        </h3>
        <Badge
          variant="outline"
          className="font-mono text-[10px] px-1.5 py-0.2"
        >
          {currencyCode}
        </Badge>
      </div>

      {/* Numerical Ledger Breakdown */}
      <div className="space-y-3 text-xs">
        {/* Subtotal */}
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Subtotal</span>
          <span className="font-mono font-medium text-foreground">
            {formatMoney(subtotal)}
          </span>
        </div>

        {/* Discount (if any) */}
        {discountTotal > 0 && (
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span>Special Discount</span>
            <span className="font-mono font-medium">
              -{formatMoney(discountTotal)}
            </span>
          </div>
        )}

        {/* Shipping / Logistics (if any) */}
        {shippingTotal > 0 && (
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Shipping & Logistics</span>
            <span className="font-mono font-medium text-foreground">
              {formatMoney(shippingTotal)}
            </span>
          </div>
        )}

        {/* Taxes */}
        {taxes.length > 0 ? (
          taxes.map((tax) => (
            <div
              key={tax.label}
              className="flex items-center justify-between text-muted-foreground text-[11px]"
            >
              <span>
                {tax.label}
                {tax.ratePercent !== undefined ? ` (${tax.ratePercent}%)` : ""}
              </span>
              <span className="font-mono font-medium text-foreground">
                {formatMoney(tax.amount)}
              </span>
            </div>
          ))
        ) : (
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Estimated Taxes</span>
            <span className="font-mono font-medium text-foreground">
              {formatMoney(taxTotal)}
            </span>
          </div>
        )}

        <Separator className="my-2" />

        {/* Grand Total */}
        <div className="flex items-baseline justify-between pt-1">
          <div className="space-y-0.5">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Total Amount
            </span>
            <span className="text-[10px] text-muted-foreground">
              Includes applicable taxes & duties
            </span>
          </div>
          <div className="text-right">
            <span className="font-mono text-lg font-bold text-primary">
              {formatMoney(grandTotal)}
            </span>
          </div>
        </div>

        {/* Balance Due (if distinct from grand total) */}
        {balanceDue !== undefined && (
          <div className="mt-2 rounded-md bg-primary/5 border border-primary/20 p-2.5 flex items-center justify-between">
            <span className="text-xs font-medium text-primary">
              Balance Due
            </span>
            <span className="font-mono text-sm font-bold text-primary">
              {formatMoney(balanceDue)}
            </span>
          </div>
        )}
      </div>

      {/* Footer Terms & Metadata */}
      {(dueDate || paymentTerms) && (
        <div className="border-t border-border/60 bg-muted/15 px-5 py-2.5 text-[11px] text-muted-foreground space-y-1">
          {paymentTerms && (
            <div className="flex items-center gap-1.5">
              <Clock className="size-3 text-muted-foreground/60" />
              <span>
                Terms:{" "}
                <strong className="text-foreground font-medium">
                  {paymentTerms}
                </strong>
              </span>
            </div>
          )}
          {dueDate && (
            <div className="flex items-center gap-1.5">
              <Calendar className="size-3 text-muted-foreground/60" />
              <span>
                Due Date:{" "}
                <strong className="text-foreground font-medium">
                  {dueDate}
                </strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
