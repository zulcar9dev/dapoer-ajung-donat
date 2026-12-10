import { Cake } from "@phosphor-icons/react";
import { formatRupiah } from "@/lib/format";
import type { SaleItem } from "@/lib/types";

export function OrderItems({
  items,
  compact,
}: {
  items: SaleItem[];
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col divide-y divide-border/70">
      {items.map((item, index) => (
        <div key={`${item.productId}-${index}`} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-start gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
              <Cake size={18} weight="duotone" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-bold text-foreground">
                  {item.productName}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    ×{item.quantity}
                  </span>
                </p>
                <p className="money shrink-0 text-xs font-extrabold text-foreground">
                  {formatRupiah(item.lineTotal)}
                </p>
              </div>
              {!compact ? (
                <>
                  <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                    {formatRupiah(item.unitPrice)} / {item.unit} · {item.category}
                  </p>
                  <p className="text-[0.8125rem] leading-relaxed text-muted-foreground/85">
                    Stok keluar:{" "}
                    {item.components
                      .map(
                        (component) =>
                          `${component.quantity} ${component.unit} ${component.productName}`
                      )
                      .join(" · ")}
                  </p>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
