"use client";

import { useMemo, useState } from "react";
import { Basket, CircleNotch, Receipt } from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { ProductPicker } from "@/components/sales/product-picker";
import { CartLines } from "@/components/sales/cart-lines";
import { SaleHistorySheet } from "@/components/sales/sale-history-sheet";
import { SaleSuccessDialog } from "@/components/sales/sale-success-dialog";
import { PaymentMethodPicker } from "@/components/shared/payment-method-picker";
import { StockConflictDialog } from "@/components/shared/stock-conflict-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  getShortages,
  showApiError,
  useCreateSale,
  useStore,
} from "@/lib/hooks";
import { useCartStore } from "@/lib/cart-store";
import { cartItemCount, cartRequirements, cartSubtotal } from "@/lib/calc";
import { formatRupiah } from "@/lib/format";
import type { Product, Sale, StockShortage } from "@/lib/types";

export default function PenjualanPage() {
  const { data, isLoading, isError, refetch } = useStore();
  const { lines, paymentMethod, setLines, setPaymentMethod, clear } = useCartStore();
  const createSale = useCreateSale();

  const [cartOpen, setCartOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successSale, setSuccessSale] = useState<Sale | null>(null);
  const [shortages, setShortages] = useState<StockShortage[]>([]);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [kanalId, setKanalId] = useState("");

  const kanalAktif = data?.kanalPenjualan.filter((item) => item.aktif) ?? [];

  const kanalHarga = useMemo(() => {
    const map = new Map<string, number>();
    if (data && kanalId) {
      for (const row of data.hargaKanalDashboard) {
        if (row.kanalId === kanalId && row.aktif && row.valid) {
          map.set(row.produkId, row.hargaBayar);
        }
      }
    }
    return map;
  }, [data, kanalId]);

  const products = useMemo(() => {
    const base = data?.products ?? [];
    if (!kanalId || kanalHarga.size === 0) return base;
    return base.map((product) => {
      const hargaKanal = kanalHarga.get(product.id);
      return hargaKanal !== undefined
        ? { ...product, price: hargaKanal }
        : product;
    });
  }, [data, kanalId, kanalHarga]);
  const total = cartSubtotal(products, lines);
  const itemCount = cartItemCount(lines);

  const addProduct = (product: Product) => {
    const existing = lines.find((line) => line.productId === product.id);

    if (existing) {
      setLines(
        lines.map((line) =>
          line.id === existing.id ? { ...line, quantity: line.quantity + 1 } : line
        )
      );
      return;
    }

    setLines([
      ...lines,
      {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        quantity: 1,
      },
    ]);
  };

  const handleQuantityChange = (lineId: string, quantity: number) => {
    setLines(
      lines.map((line) => (line.id === lineId ? { ...line, quantity } : line))
    );
  };

  const handleRemove = (lineId: string) => {
    setLines(lines.filter((line) => line.id !== lineId));
  };

  const handleSave = async () => {
    if (!lines.length) {
      toast.error("Keranjang masih kosong.");
      return;
    }

    try {
      const result = await createSale.mutateAsync({
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
        })),
        paymentMethod,
        kanalId: kanalId || null,
      });

      setSuccessSale(result.sale);
      setSuccessOpen(true);
      clear();
      setCartOpen(false);
    } catch (error) {
      const list = getShortages(error);
      if (list.length) {
        setShortages(list);
        setConflictOpen(true);
        return;
      }
      showApiError(error);
    }
  };

  const cartPanel = (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[0.75rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
            Keranjang
          </p>
          <p className="mt-0.5 text-sm font-bold text-foreground">
            {lines.length} baris · {itemCount} item
          </p>
        </div>
        {lines.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setClearOpen(true)}
            className="text-muted-foreground"
          >
            Kosongkan
          </Button>
        ) : null}
      </div>

      <CartLines
        lines={lines}
        products={products}
        onQuantityChange={handleQuantityChange}
        onRemove={handleRemove}
        disabled={createSale.isPending}
        className="min-h-0 flex-1 overflow-y-auto pr-0.5"
      />

      <div className="mt-auto flex flex-col gap-3 border-t border-border pt-3">
        <div>
          <p className="mb-1.5 text-xs font-bold text-foreground">Metode pembayaran</p>
          <PaymentMethodPicker
            value={paymentMethod}
            onChange={setPaymentMethod}
            disabled={createSale.isPending}
          />
        </div>

        <div className="flex items-baseline justify-between">
          <span className="text-xs font-semibold text-muted-foreground">Total</span>
          <span className="money text-xl font-extrabold text-brand-deep">
            {formatRupiah(total)}
          </span>
        </div>

        <Button
          type="button"
          size="lg"
          onClick={handleSave}
          disabled={!lines.length || createSale.isPending}
          className="w-full justify-between gap-4"
        >
          <span className="flex items-center gap-2">
            {createSale.isPending ? (
              <CircleNotch size={16} className="animate-spin" />
            ) : null}
            {createSale.isPending ? "Menyimpan…" : "Simpan penjualan"}
          </span>
          <span className="money">{formatRupiah(total)}</span>
        </Button>
        <p className="text-center text-[0.75rem] leading-relaxed text-muted-foreground">
          Stok diperiksa sebelum transaksi disimpan.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kasir"
        title="Penjualan"
        description="Pilih produk satuan atau paket, atur jumlahnya, lalu simpan transaksi."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => setHistoryOpen(true)}
            disabled={!data}
          >
            <Receipt size={16} />
            Riwayat
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : isError || !data ? (
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-8 text-center">
          <p className="text-sm font-bold text-brick">Data toko belum bisa dimuat</p>
          <p className="mt-1 text-xs text-brick/80">
            Periksa koneksi internet lalu coba lagi.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-4 border-brick/30 text-brick"
            onClick={() => refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pos-kanal">Sumber penjualan</Label>
                <select
                  id="pos-kanal"
                  value={kanalId}
                  onChange={(event) => setKanalId(event.target.value)}
                  className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                >
                  <option value="">Langsung (harga normal)</option>
                  {kanalAktif.map((kanal) => (
                    <option key={kanal.id} value={kanal.id}>
                      {kanal.nama} — fee {kanal.feePersen}%
                      {kanal.feeTetap > 0
                        ? ` + Rp ${kanal.feeTetap.toLocaleString("id-ID")}`
                        : ""}
                    </option>
                  ))}
                </select>
                <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
                  {kanalId
                    ? "Produk dengan baris kanal memakai harga bayar kanal; sisanya harga normal. Fee kanal tercatat otomatis."
                    : "Pilih kanal bila transaksi berasal dari marketplace/agen. Harga kanal diatur di Dapur → Harga & Margin."}
                </p>
              </div>
            </div>
            <ProductPicker
              products={products}
              stocks={data.stocks}
              reserved={cartRequirements(products, lines)}
              onSelect={addProduct}
            />
            <div className="h-14 md:hidden" />
          </div>

          <aside className="hidden lg:sticky lg:top-6 lg:block">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              {cartPanel}
            </div>
          </aside>
        </div>
      )}

      {lines.length > 0 ? (
        <div
          className="fixed inset-x-0 z-30 px-4 md:hidden"
          style={{ bottom: "calc(66px + env(safe-area-inset-bottom))" }}
        >
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-brand-deep py-2 pr-2 pl-4 text-cream shadow-lifted">
            <div>
              <p className="text-[0.75rem] font-bold tracking-[0.12em] text-cream/60 uppercase">
                {lines.length} baris · {itemCount} item
              </p>
              <p className="money text-sm font-extrabold">{formatRupiah(total)}</p>
            </div>
            <Button
              type="button"
              variant="gold"
              onClick={() => setCartOpen(true)}
              className="shrink-0"
            >
              <Basket size={17} weight="fill" />
              Keranjang
            </Button>
          </div>
        </div>
      ) : null}

      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="max-h-[88dvh] gap-0">
          <SheetHeader className="pb-3">
            <SheetTitle>Keranjang penjualan</SheetTitle>
            <SheetDescription>
              Periksa item, pilih metode pembayaran, lalu simpan.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 pb-5">{cartPanel}</div>
        </SheetContent>
      </Sheet>

      <SaleHistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        sales={data?.sales ?? []}
      />

      <SaleSuccessDialog
        open={successOpen}
        sale={successSale}
        onOpenChange={setSuccessOpen}
        onNewSale={() => {
          setSuccessOpen(false);
          setSuccessSale(null);
        }}
        onViewHistory={() => {
          setSuccessOpen(false);
          setHistoryOpen(true);
        }}
      />

      <StockConflictDialog
        open={conflictOpen}
        onOpenChange={setConflictOpen}
        shortages={shortages}
      />

      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kosongkan keranjang?</AlertDialogTitle>
            <AlertDialogDescription>
              Semua item yang belum disimpan akan dihapus. Tindakan ini tidak
              mengubah stok.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                clear();
                setClearOpen(false);
                toast.success("Keranjang dikosongkan.");
              }}
              className="bg-brick text-white hover:bg-brick/90"
            >
              Ya, kosongkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
