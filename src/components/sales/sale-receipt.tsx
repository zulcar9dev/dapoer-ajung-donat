import { formatDateTime, formatRupiah, formatTime, paymentMethodLabel } from "@/lib/format";
import type { Sale } from "@/lib/types";
import { cn } from "cn";

export function SaleReceipt({
  sale,
  className,
}: {
  sale: Sale;
  className?: string;
}) {
  const itemCount = sale.items.reduce((total, item) => total + item.quantity, 0);

  return (
    <div className={cn("rounded-xl border border-border bg-cream-muted/45 p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.75rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
            {sale.code}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(sale.at)}</p>
        </div>
        <span className="rounded-full bg-card px-2.5 py-1 text-[0.8125rem] font-bold text-cocoa ring-1 ring-border">
          {paymentMethodLabel[sale.paymentMethod]}
        </span>
      </div>

      <div className="my-3 border-t border-dashed border-border" />

      <div className="flex flex-col gap-3">
        {sale.items.map((item, index) => (
          <div key={`${item.productId}-${index}`} className="text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-semibold text-foreground">
                {item.productName}{" "}
                <span className="font-normal text-muted-foreground">
                  ×{item.quantity}
                </span>
              </p>
              <p className="money shrink-0 font-bold text-foreground">
                {formatRupiah(item.lineTotal)}
              </p>
            </div>
            <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">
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
          </div>
        ))}
      </div>

      <div className="my-3 border-t border-dashed border-border" />

      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-[0.75rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
            Total
          </p>
          <p className="text-[0.8125rem] text-muted-foreground">
            {itemCount} item · {formatTime(sale.at)}
          </p>
        </div>
        <p className="money text-lg font-extrabold text-brand-deep">
          {formatRupiah(sale.total)}
        </p>
      </div>

      {sale.note ? (
        <p className="mt-3 rounded-lg bg-card px-3 py-2 text-[0.8125rem] text-muted-foreground ring-1 ring-border">
          Catatan: {sale.note}
        </p>
      ) : null}
    </div>
  );
}
