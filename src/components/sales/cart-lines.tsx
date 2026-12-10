"use client";

import { Basket, Cake, Trash } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { componentRequirements } from "@/lib/calc";
import { formatRupiah } from "@/lib/format";
import type { CartLine, Product } from "@/lib/types";
import { cn } from "cn";

export function CartLines({
  lines,
  products,
  onQuantityChange,
  onRemove,
  disabled,
  className,
}: {
  lines: CartLine[];
  products: Product[];
  onQuantityChange: (lineId: string, quantity: number) => void;
  onRemove: (lineId: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  if (!lines.length) {
    return (
      <EmptyState
        icon={Basket}
        title="Keranjang masih kosong"
        description="Pilih produk atau paket dari daftar untuk mulai mencatat penjualan."
        className={className}
      />
    );
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {lines.map((line) => {
        const product = products.find((item) => item.id === line.productId);
        if (!product) return null;

        const requirements = Object.entries(
          componentRequirements(product, line.quantity)
        )
          .map(([productId, quantity]) => {
            const source = products.find((item) => item.id === productId);
            return `${quantity} ${source?.unit ?? "unit"} ${source?.name ?? "Produk"}`;
          })
          .join(" · ");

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
                <p className="text-[0.8125rem] text-muted-foreground">
                  {line.quantity} × {formatRupiah(product.price)} · {product.unit}
                </p>
              </div>
              <p className="money shrink-0 text-sm font-extrabold text-foreground">
                {formatRupiah(product.price * line.quantity)}
              </p>
            </div>

            <p className="mt-2 rounded-lg bg-cream-muted/60 px-2.5 py-1.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
              Stok keluar: {requirements || "—"}
            </p>

            <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-border pt-2.5">
              <QuantityStepper
                value={line.quantity}
                onChange={(value) => onQuantityChange(line.id, value)}
                min={1}
                max={50}
                size="sm"
                disabled={disabled}
              />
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
        );
      })}
    </div>
  );
}
