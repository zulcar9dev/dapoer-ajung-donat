"use client";

import { useState } from "react";
import { CircleNotch, XCircle } from "@phosphor-icons/react";
import { toast } from "sonner";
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
import { showApiError, useSetOrderStatus } from "@/lib/hooks";
import type { ID, Order } from "@/lib/types";

type ReturnRow = {
  productId: ID;
  productName: string;
  unit: string;
  ordered: number;
};

function returnRows(order: Order): ReturnRow[] {
  const rows: Record<ID, ReturnRow> = {};

  for (const item of order.items) {
    for (const component of item.components) {
      const row =
        rows[component.productId] ??
        (rows[component.productId] = {
          productId: component.productId,
          productName: component.productName,
          unit: component.unit,
          ordered: 0,
        });

      row.ordered += component.quantity;
    }
  }

  return Object.values(rows);
}

export function CancelOrderDialog({
  open,
  onOpenChange,
  order,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: Order;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <CancelForm
            key={order.id}
            order={order}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CancelForm({
  order,
  onCancel,
  onSaved,
}: {
  order: Order;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const rows = returnRows(order);
  const [returned, setReturned] = useState<Record<ID, number>>(() =>
    Object.fromEntries(rows.map((row) => [row.productId, row.ordered]))
  );
  const setStatus = useSetOrderStatus();

  const totalReturned = rows.reduce(
    (total, row) => total + (returned[row.productId] ?? 0),
    0
  );

  const handleCancel = async () => {
    try {
      await setStatus.mutateAsync({
        orderId: order.id,
        status: "cancelled",
        returnedItems: returned,
      });
      toast.success("Pesanan dibatalkan", {
        description: `${totalReturned} produk dikembalikan ke stok.`,
      });
      onSaved();
    } catch (error) {
      showApiError(error);
    }
  };

  return (
    <>
      <DialogHeader>
        <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-brick-soft text-brick">
          <XCircle size={22} weight="duotone" />
        </span>
        <DialogTitle>Batalkan pesanan?</DialogTitle>
        <DialogDescription>
          Pesanan {order.code} tidak akan dihitung sebagai omzet. Tentukan jumlah
          tiap produk yang masih layak dijual untuk dikembalikan ke stok.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        {rows.map((row) => {
          const value = returned[row.productId] ?? 0;

          return (
            <div
              key={row.productId}
              className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {row.productName}
                </p>
                <p className="text-[0.8125rem] text-muted-foreground">
                  Dipesan {row.ordered} {row.unit}
                </p>
              </div>
              <QuantityStepper
                value={value}
                onChange={(next) =>
                  setReturned((current) => ({
                    ...current,
                    [row.productId]: next,
                  }))
                }
                min={0}
                max={row.ordered}
                size="sm"
                disabled={setStatus.isPending}
              />
            </div>
          );
        })}
      </div>

      <div className="rounded-xl bg-cream-muted/60 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
        <span className="font-bold text-foreground">{totalReturned} produk</span>{" "}
        akan dikembalikan ke stok. Produk yang tidak dikembalikan dianggap tidak
        layak dijual.
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Kembali
        </Button>
        <Button
          type="button"
          onClick={handleCancel}
          disabled={setStatus.isPending}
          className="bg-brick text-white hover:bg-brick/90"
        >
          {setStatus.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : (
            <XCircle size={16} />
          )}
          Batalkan pesanan
        </Button>
      </DialogFooter>
    </>
  );
}
