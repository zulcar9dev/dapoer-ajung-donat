import { Cake } from "@phosphor-icons/react";
import { FlavorDot } from "@/components/shared/flavor-dot";
import { formatRupiah } from "@/lib/format";
import type { Flavor, SaleItem, Topping } from "@/lib/types";

export function OrderItems({
  items,
  flavors,
  toppings,
  compact,
}: {
  items: SaleItem[];
  flavors: Flavor[];
  toppings: Topping[];
  compact?: boolean;
}) {
  const flavorMap = new Map(flavors.map((flavor) => [flavor.id, flavor]));
  const toppingMap = new Map(toppings.map((topping) => [topping.id, topping]));

  return (
    <div className="flex flex-col divide-y divide-border/70">
      {items.map((item, index) => {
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
                  <p className="mt-0.5 text-[0.66rem] text-muted-foreground">
                    {formatRupiah(item.unitPrice)} /{" "}
                    {item.productType === "single" ? "donat" : "paket"}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5 pl-11">
              {[...counts.entries()].map(([flavorId, quantity]) => {
                const flavor = flavorMap.get(flavorId);
                if (!flavor) return null;

                return (
                  <span
                    key={flavorId}
                    className="inline-flex items-center gap-1.5 rounded-full bg-cream-muted px-2 py-0.5 text-[0.66rem] font-semibold text-cocoa"
                  >
                    <FlavorDot color={flavor.color} size="sm" />
                    {quantity} {flavor.name}
                  </span>
                );
              })}
            </div>

            {toppingNames.size > 0 ? (
              <p className="mt-1.5 pl-11 text-[0.64rem] leading-relaxed text-muted-foreground">
                Topping: {[...toppingNames].join(", ")}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
