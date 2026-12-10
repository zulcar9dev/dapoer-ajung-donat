"use client";

import { useState } from "react";
import { ArrowLeft, CircleNotch, Receipt, XCircle } from "@phosphor-icons/react";
import { toast } from "sonner";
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
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { SaleReceipt } from "@/components/sales/sale-receipt";
import { useCancelSale, showApiError } from "@/lib/hooks";
import {
  formatDateCompact,
  formatRupiah,
  formatTime,
  paymentMethodLabel,
} from "@/lib/format";
import type { Sale } from "@/lib/types";

export function SaleHistorySheet({
  open,
  onOpenChange,
  sales,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sales: Sale[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const cancelSale = useCancelSale();

  const selected = sales.find((sale) => sale.id === selectedId) ?? null;

  const handleOpenChange = (value: boolean) => {
    onOpenChange(value);
    if (!value) {
      setSelectedId(null);
      setConfirmOpen(false);
    }
  };

  const handleCancel = async () => {
    if (!selected) return;

    try {
      await cancelSale.mutateAsync(selected.id);
      toast.success("Transaksi dibatalkan", {
        description: "Stok produk sudah dikembalikan.",
      });
      setConfirmOpen(false);
    } catch (error) {
      showApiError(error);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              {selected ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setSelectedId(null)}
                  className="-ml-1"
                  aria-label="Kembali ke riwayat"
                >
                  <ArrowLeft size={16} />
                </Button>
              ) : null}
              {selected ? "Rincian transaksi" : "Riwayat penjualan"}
            </SheetTitle>
            <SheetDescription>
              {selected
                ? "Periksa rincian sebelum membatalkan transaksi."
                : "Transaksi terbaru yang tercatat di toko ini."}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 pb-5">
            {selected ? (
              <div className="flex flex-col gap-3">
                <SaleReceipt sale={selected} />

                {selected.status === "cancelled" ? (
                  <div className="rounded-xl border border-border bg-muted px-4 py-3 text-xs text-muted-foreground">
                    Transaksi ini sudah dibatalkan dan tidak dihitung sebagai penjualan.
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmOpen(true)}
                    className="w-full border-brick/30 text-brick hover:bg-brick-soft"
                  >
                    <XCircle size={16} />
                    Batalkan transaksi
                  </Button>
                )}
              </div>
            ) : sales.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="Belum ada transaksi"
                description="Transaksi yang kamu simpan akan muncul di sini."
              />
            ) : (
              <div className="flex flex-col gap-2">
                {sales.slice(0, 40).map((sale) => (
                  <button
                    key={sale.id}
                    type="button"
                    onClick={() => setSelectedId(sale.id)}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-brand/40 hover:bg-cream-muted/40"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa-soft">
                      <Receipt size={17} weight="duotone" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-xs font-bold text-foreground">
                          {sale.code}
                        </p>
                        {sale.status === "cancelled" ? (
                          <span className="rounded-full bg-brick-soft px-2 py-0.5 text-[0.75rem] font-bold text-brick">
                            Dibatalkan
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                        {formatDateCompact(sale.at)} · {formatTime(sale.at)} ·{" "}
                        {sale.items.reduce((total, item) => total + item.quantity, 0)}{" "}
                        item · {paymentMethodLabel[sale.paymentMethod]}
                        {sale.kanalNama ? ` · ${sale.kanalNama}` : ""}
                      </p>
                    </div>
                    <p className="money shrink-0 text-xs font-extrabold text-foreground">
                      {formatRupiah(sale.total)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan transaksi ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Transaksi {selected?.code} akan ditandai dibatalkan dan stok produk
              dikembalikan. Riwayat transaksi tetap tersimpan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelSale.isPending}>
              Kembali
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCancel}
              disabled={cancelSale.isPending}
              className="bg-brick text-white hover:bg-brick/90"
            >
              {cancelSale.isPending ? (
                <CircleNotch size={16} className="animate-spin" />
              ) : (
                <XCircle size={16} />
              )}
              Ya, batalkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
