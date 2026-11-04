"use client";

import { useMemo, useState } from "react";
import { Cake, MagnifyingGlass, Plus } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { FlavorDot } from "@/components/shared/flavor-dot";
import { formatRupiah } from "@/lib/format";
import type { Flavor, Product } from "@/lib/types";
import { cn } from "cn";

const categories = [
  { id: "all", label: "Semua" },
  { id: "single", label: "Satuan" },
  { id: "package", label: "Paket" },
] as const;

export function ProductPicker({
  products,
  flavors,
  onSelect,
  className,
}: {
  products: Product[];
  flavors: Flavor[];
  onSelect: (product: Product) => void;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof categories)[number]["id"]>("all");

  const visibleFlavors = flavors.filter((flavor) => flavor.active).slice(0, 4);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();

    return products.filter((product) => {
      if (!product.active) return false;
      if (category !== "all" && product.type !== category) return false;
      if (!term) return true;
      return (
        product.name.toLowerCase().includes(term) ||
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
          placeholder="Cari donat atau paket…"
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
            const perDonut = Math.round(product.price / product.donutCount);

            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onSelect(product)}
                className="group relative flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-3.5 text-left transition-all hover:border-brand/40 hover:shadow-soft active:scale-[0.99]"
              >
                <div className="flex w-full items-start justify-between">
                  <span className="relative flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                    <Cake size={22} weight="duotone" />
                    <span className="absolute -right-1.5 -bottom-1.5 flex gap-0.5 rounded-full bg-card p-1 ring-1 ring-border">
                      {visibleFlavors.map((flavor) => (
                        <FlavorDot key={flavor.id} color={flavor.color} size="sm" />
                      ))}
                    </span>
                  </span>
                  <span className="flex size-7 items-center justify-center rounded-full bg-cream-muted text-cocoa-soft transition-colors group-hover:bg-brand-deep group-hover:text-cream">
                    <Plus size={14} weight="bold" />
                  </span>
                </div>

                <div className="w-full">
                  <p className="font-heading text-[0.82rem] leading-tight font-bold text-foreground">
                    {product.name}
                  </p>
                  <p className="mt-0.5 text-[0.66rem] text-muted-foreground">
                    {product.type === "single"
                      ? "1 donat"
                      : `${product.donutCount} donat · ± ${formatRupiah(perDonut)}/donat`}
                  </p>
                  <p className="money mt-2 text-[0.86rem] font-extrabold text-brand-deep">
                    {formatRupiah(product.price)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
