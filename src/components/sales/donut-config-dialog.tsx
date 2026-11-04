"use client";

import { useState } from "react";
import { CheckCircle, Info, WarningCircle } from "@phosphor-icons/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { FlavorDot } from "@/components/shared/flavor-dot";
import { formatRupiah } from "@/lib/format";
import type { CartLine, Flavor, Product, Topping } from "@/lib/types";
import { cn } from "cn";

function makeLineId() {
  return `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function deriveCounts(
  initial: CartLine | undefined,
  product: Product,
  flavors: Flavor[]
) {
  const activeIds = new Set(
    flavors.filter((flavor) => flavor.active).map((flavor) => flavor.id)
  );

  if (!initial) {
    const first = flavors.find((flavor) => flavor.active);
    return first ? { [first.id]: product.donutCount } : {};
  }

  const counts: Record<string, number> = {};
  for (const donut of initial.donuts) {
    if (!activeIds.has(donut.flavorId)) continue;
    counts[donut.flavorId] = (counts[donut.flavorId] ?? 0) + 1;
  }
  return counts;
}

function deriveToppings(initial: CartLine | undefined) {
  const map: Record<string, string[]> = {};
  if (!initial) return map;

  for (const donut of initial.donuts) {
    const list = map[donut.flavorId] ?? [];
    for (const toppingId of donut.toppingIds) {
      if (!list.includes(toppingId)) list.push(toppingId);
    }
    map[donut.flavorId] = list;
  }

  return map;
}

function resizeCounts(
  counts: Record<string, number>,
  target: number,
  fallbackFlavorId?: string
) {
  const entries = Object.entries(counts).filter(([, quantity]) => quantity > 0);
  const total = entries.reduce((sum, [, quantity]) => sum + quantity, 0);
  const next = { ...counts };

  if (total < target) {
    const targetId = entries[0]?.[0] ?? fallbackFlavorId;
    if (targetId) next[targetId] = (next[targetId] ?? 0) + (target - total);
  } else if (total > target) {
    let excess = total - target;

    for (const [flavorId] of [...entries].reverse()) {
      if (excess <= 0) break;
      const take = Math.min(next[flavorId] ?? 0, excess);
      next[flavorId] = (next[flavorId] ?? 0) - take;
      excess -= take;
    }
  }

  return next;
}

export function DonutConfigDialog({
  open,
  onOpenChange,
  product,
  initial,
  flavors,
  toppings,
  stock,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  initial?: CartLine;
  flavors: Flavor[];
  toppings: Topping[];
  stock: Record<string, number>;
  onSave: (line: CartLine) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {product && open ? (
          <ConfigForm
            key={`${product.id}-${initial?.id ?? "new"}`}
            product={product}
            initial={initial}
            flavors={flavors}
            toppings={toppings}
            stock={stock}
            onCancel={() => onOpenChange(false)}
            onSave={(line) => {
              onSave(line);
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ConfigForm({
  product,
  initial,
  flavors,
  toppings,
  stock,
  onCancel,
  onSave,
}: {
  product: Product;
  initial?: CartLine;
  flavors: Flavor[];
  toppings: Topping[];
  stock: Record<string, number>;
  onCancel: () => void;
  onSave: (line: CartLine) => void;
}) {
  const activeFlavors = flavors.filter((flavor) => flavor.active);
  const activeToppings = toppings.filter((topping) => topping.active);
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    deriveCounts(initial, product, flavors)
  );
  const [toppingMap, setToppingMap] = useState<Record<string, string[]>>(() =>
    deriveToppings(initial)
  );

  const required = product.donutCount * quantity;
  const filled = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const remaining = required - filled;

  const handleQuantity = (next: number) => {
    setQuantity(next);
    const target = product.donutCount * next;
    setCounts((current) =>
      resizeCounts(current, target, activeFlavors[0]?.id)
    );
  };

  const setFlavorCount = (flavorId: string, next: number) => {
    setCounts((current) => {
      const others = Object.entries(current)
        .filter(([id]) => id !== flavorId)
        .reduce((sum, [, value]) => sum + value, 0);
      const safe = Math.max(0, Math.min(next, required - others));
      return { ...current, [flavorId]: safe };
    });
  };

  const fillRemaining = (flavorId: string) => {
    if (remaining <= 0) return;
    setCounts((current) => ({
      ...current,
      [flavorId]: (current[flavorId] ?? 0) + remaining,
    }));
  };

  const toggleTopping = (flavorId: string, toppingId: string) => {
    setToppingMap((current) => {
      const list = current[flavorId] ?? [];
      const next = list.includes(toppingId)
        ? list.filter((id) => id !== toppingId)
        : [...list, toppingId];

      return { ...current, [flavorId]: next };
    });
  };

  const handleSave = () => {
    const donuts = activeFlavors.flatMap((flavor) =>
      Array.from({ length: counts[flavor.id] ?? 0 }, () => ({
        flavorId: flavor.id,
        toppingIds: toppingMap[flavor.id] ?? [],
      }))
    );

    onSave({
      id: initial?.id ?? makeLineId(),
      productId: product.id,
      quantity,
      donuts,
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{initial ? "Ubah item" : product.name}</DialogTitle>
        <DialogDescription>
          {product.type === "single"
            ? "Pilih rasa dan topping untuk donat ini."
            : `Atur rasa untuk ${product.donutCount} donat di setiap paket.`}
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center justify-between rounded-xl bg-cream-muted/70 px-3.5 py-3">
        <div>
          <p className="text-[0.66rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Jumlah paket
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {required} donat total
          </p>
        </div>
        <QuantityStepper value={quantity} onChange={handleQuantity} min={1} max={20} />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-foreground">Rasa donat</p>
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-[0.68rem] font-bold tabular-nums",
              remaining === 0
                ? "bg-[#e7efe2] text-success"
                : "bg-gold-soft text-[#7c5a12]"
            )}
          >
            {filled} / {required} donat
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {activeFlavors.length === 0 ? (
            <p className="rounded-xl bg-brick-soft px-3.5 py-3 text-xs font-medium text-brick">
              Belum ada rasa aktif. Aktifkan rasa di halaman Produk sebelum mencatat
              penjualan.
            </p>
          ) : null}
          {activeFlavors.map((flavor) => {
            const count = counts[flavor.id] ?? 0;
            const available = stock[flavor.id] ?? 0;
            const overStock = count > available;
            const selectedToppings = toppingMap[flavor.id] ?? [];

            return (
              <div
                key={flavor.id}
                className={cn(
                  "rounded-xl border bg-card p-3 transition-colors",
                  count > 0 ? "border-brand/30" : "border-border"
                )}
              >
                <div className="flex items-center gap-2.5">
                  <FlavorDot color={flavor.color} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {flavor.name}
                    </p>
                    <p
                      className={cn(
                        "text-[0.66rem]",
                        overStock ? "font-semibold text-brick" : "text-muted-foreground"
                      )}
                    >
                      Stok {available}
                      {overStock ? " · melebihi stok" : ""}
                    </p>
                  </div>

                  {count === 0 && remaining > 0 ? (
                    <button
                      type="button"
                      onClick={() => fillRemaining(flavor.id)}
                      className="rounded-full bg-brand-soft px-2.5 py-1 text-[0.66rem] font-bold text-brand-deep"
                    >
                      Isi sisa
                    </button>
                  ) : null}

                  <QuantityStepper
                    value={count}
                    onChange={(value) => setFlavorCount(flavor.id, value)}
                    min={0}
                    max={required}
                    size="sm"
                  />
                </div>

                {count > 0 && activeToppings.length > 0 ? (
                  <div className="mt-2.5 border-t border-dashed border-border pt-2.5">
                    <p className="mb-1.5 flex items-center gap-1 text-[0.62rem] font-bold tracking-wide text-muted-foreground uppercase">
                      Topping · opsional
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeToppings.map((topping) => {
                        const selected = selectedToppings.includes(topping.id);

                        return (
                          <button
                            key={topping.id}
                            type="button"
                            onClick={() => toggleTopping(flavor.id, topping.id)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold transition-colors",
                              selected
                                ? "border-brand bg-brand-soft text-brand-deep"
                                : "border-border bg-cream-strong text-muted-foreground hover:border-brand/40 hover:text-foreground"
                            )}
                          >
                            {selected ? <CheckCircle size={12} weight="fill" /> : null}
                            {topping.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {remaining > 0 ? (
          <p className="flex items-start gap-1.5 text-xs font-medium text-[#7c5a12]">
            <Info size={14} className="mt-0.5 shrink-0" />
            Masih ada {remaining} donat yang belum dipilih rasanya.
          </p>
        ) : remaining < 0 ? (
          <p className="flex items-start gap-1.5 text-xs font-medium text-brick">
            <WarningCircle size={14} className="mt-0.5 shrink-0" />
            Pilihan rasa melebihi jumlah donat.
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-xs font-medium text-success">
            <CheckCircle size={14} weight="fill" />
            Semua donat sudah dapat rasa.
          </p>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Batal
        </Button>
        <Button
          type="button"
          onClick={handleSave}
          disabled={remaining !== 0}
          className="justify-between gap-4"
        >
          <span>{initial ? "Simpan perubahan" : "Tambahkan"}</span>
          <span className="money text-sm font-bold">
            {formatRupiah(product.price * quantity)}
          </span>
        </Button>
      </DialogFooter>
    </>
  );
}
