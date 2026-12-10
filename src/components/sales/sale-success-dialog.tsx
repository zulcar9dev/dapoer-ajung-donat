"use client";

import { CheckCircle, Plus, Receipt } from "@phosphor-icons/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatRupiah, paymentMethodLabel } from "@/lib/format";
import type { Sale } from "@/lib/types";

export function SaleSuccessDialog({
  open,
  sale,
  onOpenChange,
  onNewSale,
  onViewHistory,
}: {
  open: boolean;
  sale: Sale | null;
  onOpenChange: (open: boolean) => void;
  onNewSale: () => void;
  onViewHistory: () => void;
}) {
  if (!sale) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <div className="flex flex-col items-center pt-2 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-[#e7efe2] text-success">
            <CheckCircle size={34} weight="fill" />
          </span>
          <DialogHeader className="mt-3 items-center gap-1 text-center">
            <DialogTitle className="text-xl">Penjualan tersimpan</DialogTitle>
            <DialogDescription>
              Stok produk sudah diperbarui dan transaksi masuk ke laporan.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="rounded-xl bg-cream-muted/60 px-4 py-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-muted-foreground">Total dibayar</span>
            <span className="money text-lg font-extrabold text-brand-deep">
              {formatRupiah(sale.total)}
            </span>
          </div>
          {sale.kanalNama ? (
            <div className="mt-2 flex items-center justify-between text-[0.8125rem] text-muted-foreground">
              <span>
                via {sale.kanalNama} · fee {formatRupiah(sale.feeKanal ?? 0)}
              </span>
              <span className="money font-bold text-foreground">
                Diterima {formatRupiah(sale.diterima ?? sale.total)}
              </span>
            </div>
          ) : null}
          <div className="mt-2 flex items-center justify-between border-t border-dashed border-border pt-2 text-[0.8125rem] text-muted-foreground">
            <span>{sale.code}</span>
            <span>
              {sale.items.reduce((total, item) => total + item.quantity, 0)} item ·{" "}
              {paymentMethodLabel[sale.paymentMethod]}
            </span>
          </div>
        </div>

        <DialogFooter className="sm:flex-col-reverse">
          <Button
            type="button"
            variant="outline"
            onClick={onViewHistory}
            className="w-full sm:w-full"
          >
            <Receipt size={16} />
            Lihat riwayat
          </Button>
          <Button
            type="button"
            onClick={onNewSale}
            className="w-full sm:w-full"
          >
            <Plus size={16} weight="bold" />
            Transaksi baru
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
