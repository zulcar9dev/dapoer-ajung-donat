"use client";

import { Package, WarningCircle } from "@phosphor-icons/react";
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
import type { StockShortage } from "@/lib/types";

export function StockConflictDialog({
  open,
  onOpenChange,
  shortages,
  onRetry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shortages: StockShortage[];
  onRetry?: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-brick-soft text-brick">
            <WarningCircle size={22} weight="fill" />
          </span>
          <AlertDialogTitle>Stok produk tidak cukup</AlertDialogTitle>
          <AlertDialogDescription>
            Periksa jumlah atau sesuaikan stok dulu. Tidak ada data yang tersimpan
            dari percobaan ini.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2 rounded-xl border border-brick/15 bg-brick-soft/40 p-3">
          {shortages.map((shortage) => (
            <div
              key={shortage.productId}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <span className="min-w-0 font-semibold text-foreground">
                {shortage.productName}
                <span className="ml-1 font-normal text-muted-foreground">
                  ({shortage.unit})
                </span>
              </span>
              <span className="money shrink-0 text-muted-foreground">
                butuh{" "}
                <span className="font-bold text-brick">{shortage.needed}</span> · tersedia{" "}
                <span className="font-bold text-foreground">{shortage.available}</span>
              </span>
            </div>
          ))}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel>Kembali</AlertDialogCancel>
          {onRetry ? (
            <Button type="button" variant="outline" onClick={onRetry}>
              Coba lagi
            </Button>
          ) : null}
          <AlertDialogAction
            render={
              <a
                href="/stok"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka stok di tab baru"
                onClick={() => onOpenChange(false)}
              >
                <Package size={16} />
                Buka stok
              </a>
            }
          />
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
