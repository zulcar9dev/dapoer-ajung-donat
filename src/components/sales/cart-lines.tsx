"use client";

import { Basket, Cake, PencilSimple, Trash } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { FlavorDot } from "@/components/shared/flavor-dot";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { formatRupiah } from "@/lib/format";
import type { CartLine, Flavor, Product, Topping } from "@/lib/types";
import { cn } from "cn";

export function CartLines({
  lines,
  products,
  flavors,
  toppings,
  onQuantityChange,
  onEdit,
  onRemove,
  disabled,
  className,
}: {
  lines: CartLine[];
  products: Product[];
  flavors: Flavor[];
  toppings: Topping[];
  onQuantityChange: (lineId: string, quantity: number) => void;
  onEdit: (line: CartLine) => void;
  onRemove: (lineId: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const flavorMap = new Map(flavors.map((flavor) => [flavor.id, flavor]));
  const toppingMap = new Map(toppings.map((topping) => [topping.id, topping]));

  if (!lines.length) {
    return (
      <EmptyState
        icon={Basket}
        title="Keranjang masih kosong"
        description="Pilih donat atau paket dari daftar produk untuk mulai mencatat penjualan."
        className={className}
      />
    );
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {lines.map((line) => {
        const product = products.find((item) => item.id === line.productId);
        if (!product) return null;

        const counts = new Map<string, number>();
        const toppingNames = new Set<string>();

        for (const donut of line.donuts) {
          counts.set(donut.flavorId, (counts.get(donut.flavorId) ?? 0) + 1);
          for (const toppingId of donut.toppingIds) {
            const topping = toppingMap.get(toppingId);
            if (topping) toppingNames.add(topping.name);
          }
        }

        return (
          <div
            key={line.id}
            className="rounded-xl border border-border bg-card p-3"
          >
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
                <Cake size={18} weight="duotone" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-heading text-sm font-bold text-foreground">
                  {product.name}
                </p>
                <p className="text-[0.68rem] text-muted-foreground">
                  {line.quantity} × {formatRupiah(product.price)}
                </p>
              </div>
              <p className="money shrink-0 text-sm font-extrabold text-foreground">
                {formatRupiah(product.price * line.quantity)}
              </p>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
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
              <p className="mt-1.5 text-[0.66rem] leading-relaxed text-muted-foreground">
                Topping: {[...toppingNames].join(", ")}
              </p>
            ) : null}

            <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-border pt-2.5">
              <QuantityStepper
                value={line.quantity}
                onChange={(value) => onQuantityChange(line.id, value)}
                min={1}
                max={50}
                size="sm"
                disabled={disabled}
              />
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onEdit(line)}
                  disabled={disabled}
                  aria-label={`Ubah ${product.name}`}
                >
                  <PencilSimple size={15} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onRemove(line.id)}
                  disabled={disabled}
                  className="text-muted-foreground hover:bg-brick-soft hover:text-brick"
                  aria-label={`Hapus ${product.name}`}
                >
                  <Trash size={15} />
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
