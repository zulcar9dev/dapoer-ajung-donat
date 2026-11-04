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
import { FlavorDot } from "@/components/shared/flavor-dot";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { countItemsByFlavor } from "@/lib/calc";
import { showApiError, useSetOrderStatus } from "@/lib/hooks";
import type { Flavor, Order } from "@/lib/types";

export function CancelOrderDialog({
  open,
  onOpenChange,
  order,
  flavors,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: Order;
  flavors: Flavor[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <CancelForm
            key={order.id}
            order={order}
            flavors={flavors}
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
  flavors,
  onCancel,
  onSaved,
}: {
  order: Order;
  flavors: Flavor[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const ordered = countItemsByFlavor(order.items);
  const rows = flavors.filter((flavor) => (ordered[flavor.id] ?? 0) > 0);
  const [returns, setReturns] = useState<Record<string, number>>({ ...ordered });
  const setStatus = useSetOrderStatus();

  const totalReturned = Object.values(returns).reduce(
    (sum, quantity) => sum + quantity,
    0
  );

  const handleCancel = async () => {
    try {
      await setStatus.mutateAsync({
        orderId: order.id,
        status: "cancelled",
        returnedByFlavor: returns,
      });
      toast.success("Pesanan dibatalkan", {
        description: `${totalReturned} donat dikembalikan ke stok.`,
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
          Pesanan {order.code} tidak akan dihitung sebagai omzet. Tentukan donat
          yang masih layak dijual untuk dikembalikan ke stok.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        {rows.map((flavor) => (
          <div
            key={flavor.id}
            className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-3"
          >
            <FlavorDot color={flavor.color} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {flavor.name}
              </p>
              <p className="text-[0.66rem] text-muted-foreground">
                Dipesan {ordered[flavor.id]} donat
              </p>
            </div>
            <QuantityStepper
              value={returns[flavor.id] ?? 0}
              onChange={(value) =>
                setReturns((current) => ({ ...current, [flavor.id]: value }))
              }
              min={0}
              max={ordered[flavor.id] ?? 0}
              size="sm"
            />
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-cream-muted/60 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
        <span className="font-bold text-foreground">{totalReturned} donat</span>{" "}
        akan dikembalikan ke stok. Donat yang tidak dikembalikan dianggap tidak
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
