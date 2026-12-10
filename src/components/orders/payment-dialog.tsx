"use client";

import { useState } from "react";
import { CircleNotch, HandCoins } from "@phosphor-icons/react";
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
import { CurrencyInput } from "@/components/shared/currency-input";
import { PaymentMethodPicker } from "@/components/shared/payment-method-picker";
import { showApiError, useAddOrderPayment } from "@/lib/hooks";
import { orderPaid, orderRemaining } from "@/lib/calc";
import { formatRupiah, paymentMethodLabel } from "@/lib/format";
import type { Order, PaymentMethod } from "@/lib/types";

export function PaymentDialog({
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
          <PaymentForm
            key={`${order.id}-${order.payments.length}`}
            order={order}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({
  order,
  onCancel,
  onSaved,
}: {
  order: Order;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const remaining = orderRemaining(order);
  const paid = orderPaid(order);
  const addPayment = useAddOrderPayment();
  const [amount, setAmount] = useState(remaining);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);

    if (amount <= 0) {
      setError("Jumlah pembayaran harus lebih dari nol.");
      return;
    }

    if (amount > remaining) {
      setError(`Jumlah melebihi sisa tagihan ${formatRupiah(remaining)}.`);
      return;
    }

    try {
      await addPayment.mutateAsync({ orderId: order.id, amount, method });
      toast.success("Pembayaran dicatat", {
        description: `${formatRupiah(amount)} via ${paymentMethodLabel[method]}.`,
      });
      onSaved();
    } catch (mutationError) {
      showApiError(mutationError);
    }
  };

  return (
    <>
      <DialogHeader>
        <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
          <HandCoins size={22} weight="duotone" />
        </span>
        <DialogTitle>Catat pembayaran</DialogTitle>
        <DialogDescription>
          Pesanan {order.code} · sudah dibayar {formatRupiah(paid)} dari{" "}
          {formatRupiah(order.subtotal + order.shippingCharged)}.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="payment-amount"
              className="text-xs font-bold text-foreground"
            >
              Jumlah diterima
            </label>
            <button
              type="button"
              onClick={() => setAmount(remaining)}
              className="text-[0.8125rem] font-bold text-brand-deep hover:underline"
            >
              Lunasi {formatRupiah(remaining)}
            </button>
          </div>
          <CurrencyInput
            id="payment-amount"
            value={amount}
            onValueChange={setAmount}
            placeholder="0"
          />
          {error ? (
            <p className="mt-1.5 text-xs font-medium text-brick">{error}</p>
          ) : null}
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold text-foreground">
            Metode pembayaran
          </p>
          <PaymentMethodPicker value={method} onChange={setMethod} />
        </div>

        <div className="flex items-baseline justify-between rounded-xl bg-cream-muted/60 px-3.5 py-2.5">
          <span className="text-xs text-muted-foreground">Sisa setelah bayar</span>
          <span className="money text-sm font-extrabold text-foreground">
            {formatRupiah(Math.max(0, remaining - amount))}
          </span>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Batal
        </Button>
        <Button
          type="button"
          onClick={handleSave}
          disabled={addPayment.isPending}
        >
          {addPayment.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : (
            <HandCoins size={16} />
          )}
          Simpan pembayaran
        </Button>
      </DialogFooter>
    </>
  );
}
