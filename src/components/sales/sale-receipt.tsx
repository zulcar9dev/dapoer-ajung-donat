import { formatDateTime, formatTime, paymentMethodLabel } from "@/lib/format";
import type { Flavor, Sale, Topping } from "@/lib/types";
import { cn } from "cn";

export function SaleReceipt({
  sale,
  flavors,
  toppings,
  className,
}: {
  sale: Sale;
  flavors: Flavor[];
  toppings: Topping[];
  className?: string;
}) {
  const flavorMap = new Map(flavors.map((flavor) => [flavor.id, flavor]));
  const toppingMap = new Map(toppings.map((topping) => [topping.id, topping]));

  return (
    <div className={cn("rounded-xl border border-border bg-cream-muted/45 p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.62rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
            {sale.code}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(sale.at)}</p>
        </div>
        <span className="rounded-full bg-card px-2.5 py-1 text-[0.66rem] font-bold text-cocoa ring-1 ring-border">
          {paymentMethodLabel[sale.paymentMethod]}
        </span>
      </div>

      <div className="my-3 border-t border-dashed border-border" />

      <div className="flex flex-col gap-3">
        {sale.items.map((item, index) => {
          const counts = new Map<string, number>();
          const toppingNames = new Set<string>();

          for (const donut of item.donuts) {
            counts.set(donut.flavorId, (counts.get(donut.flavorId) ?? 0) + 1);
            for (const toppingId of donut.toppingIds) {
              const topping = toppingMap.get(toppingId);
              if (topping) toppingNames.add(topping.name);
            }
          }

          return (
            <div key={`${item.productId}-${index}`} className="text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-semibold text-foreground">
                  {item.productName}{" "}
                  <span className="font-normal text-muted-foreground">
                    ×{item.quantity}
                  </span>
                </p>
                <p className="money shrink-0 font-bold text-foreground">
                  {new Intl.NumberFormat("id-ID").format(item.lineTotal)}
                </p>
              </div>
              <p className="mt-1 text-[0.66rem] leading-relaxed text-muted-foreground">
                {[...counts.entries()]
                  .map(([flavorId, quantity]) => {
                    const flavor = flavorMap.get(flavorId);
                    return `${quantity} ${flavor?.name ?? "Rasa dihapus"}`;
                  })
                  .join(" · ")}
              </p>
              {toppingNames.size > 0 ? (
                <p className="text-[0.66rem] text-muted-foreground/80">
                  Topping: {[...toppingNames].join(", ")}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="my-3 border-t border-dashed border-border" />

      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-[0.62rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
            Total
          </p>
          <p className="text-[0.66rem] text-muted-foreground">
            {sale.donutCount} donat · {formatTime(sale.at)}
          </p>
        </div>
        <p className="money text-lg font-extrabold text-brand-deep">
          {new Intl.NumberFormat("id-ID", {
            style: "currency",
            currency: "IDR",
            maximumFractionDigits: 0,
          }).format(sale.total)}
        </p>
      </div>
    </div>
  );
}
