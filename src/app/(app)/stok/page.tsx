"use client";

import { useMemo, useState } from "react";
import {
  ArrowClockwise,
  ClockCounterClockwise,
  Info,
  Minus,
  Package,
  Plus,
  WarningCircle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { FlavorDot } from "@/components/shared/flavor-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  showApiError,
  useAdjustStock,
  useStore,
} from "@/lib/hooks";
import { reservedByFlavor, stockStatus } from "@/lib/calc";
import {
  dayKey,
  formatDateLong,
  formatTime,
  stockSourceLabel,
} from "@/lib/format";
import type { Flavor, StockAdjustInput, StoreData } from "@/lib/types";
import { cn } from "cn";

type AdjustMode = StockAdjustInput["mode"];

export default function StokPage() {
  const { data, isLoading, isError, refetch } = useStore();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustFlavor, setAdjustFlavor] = useState<Flavor | null>(null);
  const [adjustMode, setAdjustMode] = useState<AdjustMode>("add");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-28 rounded-2xl" />
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-40 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Kelola" title="Stok" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Stok belum bisa dimuat</p>
          <Button
            type="button"
            variant="outline"
            className="mt-4 border-brick/30 text-brick"
            onClick={() => refetch()}
          >
            Coba lagi
          </Button>
        </div>
      </div>
    );
  }

  const flavors = data.flavors.filter((flavor) => flavor.active);
  const reserved = reservedByFlavor(data.orders);
  const totalStock = flavors.reduce(
    (total, flavor) => total + (data.stock[flavor.id] ?? 0),
    0
  );
  const totalReserved = Object.values(reserved).reduce(
    (total, quantity) => total + quantity,
    0
  );
  const lowStock = flavors.filter(
    (flavor) => stockStatus(data.stock[flavor.id] ?? 0) !== "ok"
  );

  const openAdjust = (flavor: Flavor, mode: AdjustMode) => {
    setAdjustFlavor(flavor);
    setAdjustMode(mode);
    setAdjustOpen(true);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kelola"
        title="Stok donat polos"
        description="Stok dihitung per rasa. Sisa hari ini otomatis dibawa ke hari berikutnya."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setHistoryOpen(true)}
            >
              <ClockCounterClockwise size={16} />
              Riwayat
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (flavors[0]) openAdjust(flavors[0], "add");
              }}
              disabled={!flavors.length}
            >
              <Plus size={16} weight="bold" />
              Sesuaikan stok
            </Button>
          </>
        }
      />

      <section className="grid gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Total tersedia
          </p>
          <p className="money mt-1 text-2xl font-extrabold text-brand-deep">
            {totalStock} <span className="text-sm font-bold text-muted-foreground">donat</span>
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Dipesan pesanan aktif
          </p>
          <p className="money mt-1 text-2xl font-extrabold text-foreground">
            {totalReserved}{" "}
            <span className="text-sm font-bold text-muted-foreground">donat</span>
          </p>
        </div>
        <div
          className={cn(
            "rounded-2xl border p-4",
            lowStock.length
              ? "border-gold/40 bg-gold-soft/50"
              : "border-border bg-card"
          )}
        >
          <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Rasa menipis
          </p>
          <p
            className={cn(
              "money mt-1 text-2xl font-extrabold",
              lowStock.length ? "text-[#7c5a12]" : "text-success"
            )}
          >
            {lowStock.length}{" "}
            <span className="text-sm font-bold text-muted-foreground">rasa</span>
          </p>
        </div>
      </section>

      {flavors.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Belum ada rasa aktif"
          description="Tambahkan rasa di halaman Produk agar stok bisa dicatat."
        />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {flavors.map((flavor) => {
            const quantity = data.stock[flavor.id] ?? 0;
            const ordered = reserved[flavor.id] ?? 0;
            const status = stockStatus(quantity);
            const max = Math.max(
              ...flavors.map((item) => data.stock[item.id] ?? 0),
              1
            );
            const percentage = Math.max(3, Math.round((quantity / max) * 100));

            return (
              <div
                key={flavor.id}
                className="rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FlavorDot color={flavor.color} size="lg" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">
                        {flavor.name}
                      </p>
                      <p className="text-[0.64rem] text-muted-foreground">
                        Stok tersedia
                      </p>
                    </div>
                  </div>
                  <p
                    className={cn(
                      "money text-2xl font-extrabold",
                      status === "empty"
                        ? "text-brick"
                        : status === "low"
                          ? "text-[#7c5a12]"
                          : "text-foreground"
                    )}
                  >
                    {quantity}
                  </p>
                </div>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-cream-muted">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      status === "empty"
                        ? "bg-brick"
                        : status === "low"
                          ? "bg-gold"
                          : "bg-brand"
                    )}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[0.64rem] text-muted-foreground">
                      {ordered > 0 ? `${ordered} dipesan` : "Belum dipesan"}
                    </p>
                    {status !== "ok" ? (
                      <p className="flex items-center gap-1 text-[0.62rem] font-semibold text-[#7c5a12]">
                        <WarningCircle size={11} />
                        {status === "empty" ? "Stok habis" : "Perlu tambah stok"}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={() => openAdjust(flavor, "remove")}
                      aria-label={`Kurangi stok ${flavor.name}`}
                    >
                      <Minus size={14} weight="bold" />
                    </Button>
                    <Button
                      type="button"
                      variant="soft"
                      size="icon-sm"
                      onClick={() => openAdjust(flavor, "add")}
                      aria-label={`Tambah stok ${flavor.name}`}
                    >
                      <Plus size={14} weight="bold" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card/60 px-4 py-3 text-[0.68rem] leading-relaxed text-muted-foreground">
        <Info size={15} className="mt-0.5 shrink-0 text-brand-deep" />
        <p>
          Pesanan yang masih baru atau siap sudah mengurangi stok saat dibuat.
          Angka &ldquo;dipesan&rdquo; hanya informasi, bukan pengurangan tambahan.
        </p>
      </div>

      {adjustFlavor ? (
        <AdjustStockDialog
          key={`${adjustFlavor.id}-${adjustMode}`}
          open={adjustOpen}
          onOpenChange={setAdjustOpen}
          store={data}
          flavor={adjustFlavor}
          mode={adjustMode}
          onModeChange={setAdjustMode}
          onFlavorChange={setAdjustFlavor}
        />
      ) : null}

      <StockHistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        store={data}
      />
    </div>
  );
}

function AdjustStockDialog({
  open,
  onOpenChange,
  store,
  flavor,
  mode,
  onModeChange,
  onFlavorChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  store: StoreData;
  flavor: Flavor;
  mode: AdjustMode;
  onModeChange: (mode: AdjustMode) => void;
  onFlavorChange: (flavor: Flavor) => void;
}) {
  const adjustStock = useAdjustStock();
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState("");

  const current = store.stock[flavor.id] ?? 0;
  const result =
    mode === "add" ? current + amount : mode === "remove" ? current - amount : amount;
  const invalid = result < 0 || amount < 0 || reason.trim().length < 3;

  const handleSave = async () => {
    if (invalid) return;

    try {
      await adjustStock.mutateAsync({
        flavorId: flavor.id,
        mode,
        amount,
        reason,
      });
      toast.success("Stok diperbarui", {
        description: `${flavor.name} sekarang ${result} donat.`,
      });
      onOpenChange(false);
    } catch (error) {
      showApiError(error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sesuaikan stok</DialogTitle>
          <DialogDescription>
            Catat perubahan stok donat polos beserta alasannya.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-flavor">Rasa</Label>
            <select
              id="stock-flavor"
              value={flavor.id}
              onChange={(event) => {
                const next = store.flavors.find(
                  (item) => item.id === event.target.value
                );
                if (next) onFlavorChange(next);
              }}
              className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {store.flavors
                .filter((item) => item.active)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
            <p className="text-[0.66rem] text-muted-foreground">
              Stok saat ini {current} donat.
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold text-foreground">Jenis perubahan</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "add", label: "Tambah" },
                  { id: "remove", label: "Kurangi" },
                  { id: "set", label: "Atur jadi" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onModeChange(option.id)}
                  className={cn(
                    "rounded-lg border px-2 py-2 text-xs font-bold transition-colors",
                    mode === option.id
                      ? "border-brand bg-brand-soft text-brand-deep"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-amount">
              {mode === "set" ? "Jumlah stok baru" : "Jumlah donat"}
            </Label>
            <Input
              id="stock-amount"
              type="number"
              inputMode="numeric"
              min={0}
              value={amount === 0 ? "" : amount}
              onChange={(event) =>
                setAmount(Math.max(0, Number(event.target.value) || 0))
              }
              placeholder="0"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-reason">Alasan</Label>
            <Input
              id="stock-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Contoh: produksi pagi, donat rusak"
            />
          </div>

          <div
            className={cn(
              "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs",
              result < 0 ? "bg-brick-soft text-brick" : "bg-cream-muted/60"
            )}
          >
            <span className="text-muted-foreground">Stok setelah disimpan</span>
            <span className="money font-extrabold">{result} donat</span>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={invalid || adjustStock.isPending}
          >
            {adjustStock.isPending ? (
              <ArrowClockwise size={16} className="animate-spin" />
            ) : (
              <Package size={16} />
            )}
            Simpan stok
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StockHistorySheet({
  open,
  onOpenChange,
  store,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  store: StoreData;
}) {
  const flavorMap = useMemo(
    () => new Map(store.flavors.map((flavor) => [flavor.id, flavor])),
    [store.flavors]
  );
  const adjustments = useMemo(
    () =>
      [...store.adjustments]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 80),
    [store.adjustments]
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Riwayat stok</SheetTitle>
          <SheetDescription>
            Perubahan stok terbaru dari penjualan, pesanan, dan penyesuaian manual.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          {adjustments.length === 0 ? (
            <EmptyState
              icon={ClockCounterClockwise}
              title="Belum ada riwayat"
              description="Setiap perubahan stok akan tercatat di sini."
            />
          ) : (
            <div className="flex flex-col gap-2">
              {adjustments.map((adjustment, index) => {
                const flavor = flavorMap.get(adjustment.flavorId);
                const previous = adjustments[index - 1];
                const showDay =
                  !previous || dayKey(previous.at) !== dayKey(adjustment.at);

                return (
                  <div key={adjustment.id}>
                    {showDay ? (
                      <p className="mt-3 mb-1.5 text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase first:mt-0">
                        {formatDateLong(adjustment.at)}
                      </p>
                    ) : null}
                    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-3">
                      {flavor ? <FlavorDot color={flavor.color} /> : null}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-foreground">
                          {flavor?.name ?? "Rasa dihapus"}
                        </p>
                        <p className="truncate text-[0.64rem] text-muted-foreground">
                          {adjustment.reason} · {stockSourceLabel[adjustment.source]}
                        </p>
                        <p className="text-[0.6rem] text-muted-foreground/80">
                          {formatTime(adjustment.at)}
                          {adjustment.refCode ? ` · ${adjustment.refCode}` : ""}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "money shrink-0 text-sm font-extrabold",
                          adjustment.delta > 0 ? "text-success" : "text-brick"
                        )}
                      >
                        {adjustment.delta > 0 ? "+" : ""}
                        {adjustment.delta}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
