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
import { IconBubble } from "@/components/shared/icon-bubble";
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
import { showApiError, useAdjustStock, useStore } from "@/lib/hooks";
import { reservedStock, stockStatus } from "@/lib/calc";
import { dayKey, formatDateLong, formatTime, stockSourceLabel } from "@/lib/format";
import type { ID, Product, StockAdjustInput, StoreData } from "@/lib/types";
import { cn } from "cn";

type AdjustMode = StockAdjustInput["mode"];

export default function StokPage() {
  const { data, isLoading, isError, refetch } = useStore();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustMode, setAdjustMode] = useState<AdjustMode>("add");
  const [adjustProductId, setAdjustProductId] = useState<ID | null>(null);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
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

  const singles = data.products.filter((product) => product.type === "single");
  const reserved = reservedStock(data.orders);
  const totalStock = singles.reduce(
    (total, product) => total + (data.stocks[product.id] ?? 0),
    0
  );
  const totalReserved = singles.reduce(
    (total, product) => total + (reserved[product.id] ?? 0),
    0
  );
  const lowCount = singles.filter(
    (product) => stockStatus(data.stocks[product.id] ?? 0) !== "ok"
  ).length;

  const openAdjust = (productId: ID, mode: AdjustMode) => {
    setAdjustProductId(productId);
    setAdjustMode(mode);
    setAdjustOpen(true);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kelola"
        title="Stok produk"
        description="Stok dicatat per produk satuan. Paket tidak punya stok sendiri; ketersediaannya dihitung dari isi paket."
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
              onClick={() => openAdjust(singles[0]?.id ?? "", "add")}
              disabled={!singles.length}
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
            Total stok satuan
          </p>
          <p className="money mt-1 text-2xl font-extrabold text-brand-deep">
            {totalStock}{" "}
            <span className="text-sm font-bold text-muted-foreground">
              unit
            </span>
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Dipesan pesanan aktif
          </p>
          <p className="money mt-1 text-2xl font-extrabold text-foreground">
            {totalReserved}{" "}
            <span className="text-sm font-bold text-muted-foreground">
              unit
            </span>
          </p>
        </div>
        <div
          className={cn(
            "rounded-2xl border p-4",
            lowCount > 0
              ? "border-gold/40 bg-gold-soft/50"
              : "border-border bg-card"
          )}
        >
          <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Produk perlu perhatian
          </p>
          <p
            className={cn(
              "mt-1 flex items-center gap-1.5 text-lg font-extrabold",
              lowCount > 0 ? "text-[#7c5a12]" : "text-success"
            )}
          >
            {lowCount > 0 ? <WarningCircle size={18} weight="fill" /> : null}
            {lowCount > 0 ? `${lowCount} produk` : "Aman"}
          </p>
        </div>
      </section>

      {singles.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Belum ada produk satuan"
          description="Tambahkan produk satuan lebih dulu di halaman Produk agar stok bisa dicatat."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {singles.map((product) => (
            <StockRow
              key={product.id}
              product={product}
              quantity={data.stocks[product.id] ?? 0}
              reserved={reserved[product.id] ?? 0}
              onAdjust={openAdjust}
            />
          ))}
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card/60 px-4 py-3 text-[0.68rem] leading-relaxed text-muted-foreground">
        <Info size={15} className="mt-0.5 shrink-0 text-brand-deep" />
        <p>
          Pesanan yang masih baru atau siap sudah mengurangi stok saat dibuat.
          Angka &ldquo;dipesan&rdquo; hanya informasi, bukan pengurangan tambahan.
          Penjualan paket mengurangi stok setiap produk isi sesuai komposisinya.
        </p>
      </div>

      {adjustOpen ? (
        <AdjustStockDialog
          open={adjustOpen}
          onOpenChange={setAdjustOpen}
          store={data}
          productId={adjustProductId ?? singles[0]?.id ?? ""}
          mode={adjustMode}
          onModeChange={setAdjustMode}
          onProductChange={setAdjustProductId}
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

function StockRow({
  product,
  quantity,
  reserved,
  onAdjust,
}: {
  product: Product;
  quantity: number;
  reserved: number;
  onAdjust: (productId: ID, mode: AdjustMode) => void;
}) {
  const status = stockStatus(quantity);

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <IconBubble icon={Package} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">
                {product.name}
              </p>
              <p className="text-[0.66rem] text-muted-foreground">
                {product.category} · satuan {product.unit}
              </p>
              <p className="mt-0.5 text-[0.66rem] text-muted-foreground">
                {reserved > 0
                  ? `${reserved} ${product.unit} dipesan pesanan aktif`
                  : "Belum ada pesanan aktif"}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p
                className={cn(
                  "money text-3xl font-extrabold",
                  status === "empty"
                    ? "text-brick"
                    : status === "low"
                      ? "text-[#7c5a12]"
                      : "text-foreground"
                )}
              >
                {quantity}
              </p>
              <p className="text-[0.6rem] font-bold text-muted-foreground">
                {product.unit}
              </p>
            </div>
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
              style={{
                width: `${Math.max(3, Math.min(100, Math.round((quantity / 120) * 100)))}%`,
              }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-border pt-3">
            <p className="min-w-0 text-[0.64rem] text-muted-foreground">
              {status === "ok"
                ? "Stok masih aman untuk penjualan hari ini."
                : status === "empty"
                  ? "Stok habis. Tambah stok sebelum berjualan."
                  : "Stok menipis. Segera tambah stok."}
            </p>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => onAdjust(product.id, "remove")}
                aria-label={`Kurangi stok ${product.name}`}
              >
                <Minus size={14} weight="bold" />
              </Button>
              <Button
                type="button"
                variant="soft"
                size="icon-sm"
                onClick={() => onAdjust(product.id, "add")}
                aria-label={`Tambah stok ${product.name}`}
              >
                <Plus size={14} weight="bold" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdjustStockDialog({
  open,
  onOpenChange,
  store,
  productId,
  mode,
  onModeChange,
  onProductChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  store: StoreData;
  productId: ID;
  mode: AdjustMode;
  onModeChange: (mode: AdjustMode) => void;
  onProductChange: (productId: ID) => void;
}) {
  const adjustStock = useAdjustStock();
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState("");

  const singles = store.products.filter((product) => product.type === "single");
  const product = singles.find((item) => item.id === productId) ?? singles[0];
  const current = product ? (store.stocks[product.id] ?? 0) : 0;
  const result =
    mode === "add" ? current + amount : mode === "remove" ? current - amount : amount;
  const invalid =
    !product || result < 0 || amount < 0 || reason.trim().length < 3;

  const handleSave = async () => {
    if (invalid || !product) return;

    try {
      await adjustStock.mutateAsync({
        productId: product.id,
        mode,
        amount,
        reason,
      });
      toast.success("Stok diperbarui", {
        description: `${product.name} sekarang ${result} ${product.unit}.`,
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
            Catat perubahan stok produk satuan beserta alasannya.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-product">Produk</Label>
            <select
              id="stock-product"
              value={product?.id ?? ""}
              onChange={(event) => onProductChange(event.target.value)}
              className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            >
              {singles.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-border bg-cream-muted/40 px-3.5 py-2.5 text-xs">
            <span className="text-muted-foreground">Stok saat ini </span>
            <span className="money font-extrabold text-foreground">
              {current} {product?.unit ?? "unit"}
            </span>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold text-foreground">
              Jenis perubahan
            </p>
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
              {mode === "set"
                ? "Jumlah stok baru"
                : `Jumlah ${product?.unit ?? "unit"}`}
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
              placeholder="Contoh: produksi pagi, produk rusak"
            />
          </div>

          <div
            className={cn(
              "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs",
              result < 0 ? "bg-brick-soft text-brick" : "bg-cream-muted/60"
            )}
          >
            <span className="text-muted-foreground">Stok setelah disimpan</span>
            <span className="money font-extrabold">
              {result} {product?.unit ?? "unit"}
            </span>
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
                      <IconBubble icon={Package} size="sm" tone="cocoa" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-foreground">
                          {adjustment.productName}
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
                        {adjustment.delta} {adjustment.unit}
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
