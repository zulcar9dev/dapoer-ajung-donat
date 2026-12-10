"use client";

import { useMemo, useState } from "react";
import { Cake, MagnifyingGlass, Plus } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { packageAvailability } from "@/lib/calc";
import { formatRupiah } from "@/lib/format";
import type { ID, Product } from "@/lib/types";
import { cn } from "cn";

const categories = [
  { id: "all", label: "Semua" },
  { id: "single", label: "Satuan" },
  { id: "package", label: "Paket" },
] as const;

export function ProductPicker({
  products,
  stocks,
  reserved,
  onSelect,
  className,
}: {
  products: Product[];
  stocks: Record<ID, number>;
  reserved?: Record<ID, number>;
  onSelect: (product: Product) => void;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof categories)[number]["id"]>("all");

  const availableStocks = useMemo(() => {
    if (!reserved) return stocks;

    const result: Record<ID, number> = { ...stocks };
    for (const [productId, quantity] of Object.entries(reserved)) {
      result[productId] = Math.max(0, (result[productId] ?? 0) - quantity);
    }
    return result;
  }, [stocks, reserved]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();

    return products.filter((product) => {
      if (!product.active) return false;
      if (category !== "all" && product.type !== category) return false;
      if (!term) return true;
      return (
        product.name.toLowerCase().includes(term) ||
        product.category.toLowerCase().includes(term) ||
        product.description.toLowerCase().includes(term)
      );
    });
  }, [products, query, category]);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="relative">
        <MagnifyingGlass
          size={17}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari produk atau paket…"
          className="bg-card pl-10"
          aria-label="Cari produk"
        />
      </div>

      <div className="flex gap-1.5">
        {categories.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategory(item.id)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
              category === item.id
                ? "bg-brand-deep text-cream"
                : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Cake}
          title="Produk tidak ditemukan"
          description="Coba kata kunci lain atau ubah filter kategori."
        />
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {filtered.map((product) => {
            const availability = packageAvailability(product, availableStocks);
            const soldOut = availability < 1;
            const componentSummary =
              product.type === "package"
                ? product.components
                    .map((component) => {
                      const source = products.find(
                        (item) => item.id === component.productId
                      );
                      return `${component.quantity} ${source?.unit ?? "unit"} ${source?.name ?? "Produk"}`;
                    })
                    .join(" + ")
                : "";

            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onSelect(product)}
                disabled={soldOut}
                className={cn(
                  "group relative flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-3.5 text-left transition-all hover:border-brand/40 hover:shadow-soft active:scale-[0.99]",
                  soldOut && "cursor-not-allowed opacity-55 hover:border-border hover:shadow-none"
                )}
              >
                <div className="flex w-full items-start justify-between">
                  <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                    <Cake size={22} weight="duotone" />
                  </span>
                  <span className="flex size-7 items-center justify-center rounded-full bg-cream-muted text-cocoa-soft transition-colors group-hover:bg-brand-deep group-hover:text-cream">
                    <Plus size={14} weight="bold" />
                  </span>
                </div>

                <div className="w-full">
                  <p className="text-[0.75rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                    {product.category}
                  </p>
                  <p className="mt-0.5 font-heading text-[0.82rem] leading-tight font-bold text-foreground">
                    {product.name}
                  </p>
                  <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                    {product.type === "single"
                      ? `${availability} ${product.unit} tersedia`
                      : `${availability} paket bisa dibuat`}
                  </p>
                  {componentSummary ? (
                    <p className="mt-0.5 line-clamp-2 text-[0.75rem] text-muted-foreground/80">
                      Isi: {componentSummary}
                    </p>
                  ) : null}
                  <p className="money mt-2 text-[0.86rem] font-extrabold text-brand-deep">
                    {formatRupiah(product.price)}
                  </p>
                  {soldOut ? (
                    <p className="mt-1 text-[0.75rem] font-bold text-brick">
                      Stok tidak cukup
                    </p>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
