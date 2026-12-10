"use client";

import { Bank, Money, QrCode } from "@phosphor-icons/react";
import { cn } from "cn";
import type { PaymentMethod } from "@/lib/types";

const methods: Array<{
  id: PaymentMethod;
  label: string;
  icon: typeof Money;
}> = [
  { id: "cash", label: "Tunai", icon: Money },
  { id: "transfer", label: "Transfer", icon: Bank },
  { id: "qris", label: "QRIS", icon: QrCode },
];

export function PaymentMethodPicker({
  value,
  onChange,
  disabled,
  className,
}: {
  value: PaymentMethod;
  onChange: (value: PaymentMethod) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-3 gap-1.5", className)}>
      {methods.map((method) => {
        const active = value === method.id;

        return (
          <button
            key={method.id}
            type="button"
            onClick={() => onChange(method.id)}
            disabled={disabled}
            aria-pressed={active}
            className={cn(
              "flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[0.8125rem] font-bold transition-colors disabled:opacity-50",
              active
                ? "border-brand bg-brand-soft text-brand-deep"
                : "border-border bg-card text-muted-foreground hover:border-brand/30 hover:text-foreground"
            )}
          >
            <method.icon size={18} weight={active ? "fill" : "regular"} />
            {method.label}
          </button>
        );
      })}
    </div>
  );
}
