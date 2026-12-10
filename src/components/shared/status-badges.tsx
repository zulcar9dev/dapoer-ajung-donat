import { cn } from "cn";
import { orderStatusLabel, paymentStatusLabel } from "@/lib/format";
import type { OrderStatus, PaymentStatus } from "@/lib/types";

const orderTone: Record<OrderStatus, string> = {
  new: "bg-gold-soft text-[#7c5a12] ring-gold/40",
  ready: "bg-brand-soft text-brand-deep ring-brand/25",
  completed: "bg-[#e7efe2] text-success ring-success/20",
  cancelled: "bg-muted text-muted-foreground ring-border",
};

const orderDot: Record<OrderStatus, string> = {
  new: "bg-[#b8860b]",
  ready: "bg-brand",
  completed: "bg-success",
  cancelled: "bg-muted-foreground",
};

export function OrderStatusBadge({
  status,
  className,
}: {
  status: OrderStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.8125rem] font-bold tracking-wide ring-1 ring-inset",
        orderTone[status],
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full", orderDot[status])} />
      {orderStatusLabel[status]}
    </span>
  );
}

const paymentTone: Record<PaymentStatus, string> = {
  unpaid: "bg-brick-soft text-brick ring-brick/20",
  partial: "bg-gold-soft text-[#7c5a12] ring-gold/40",
  paid: "bg-[#e7efe2] text-success ring-success/20",
};

export function PaymentStatusBadge({
  status,
  className,
}: {
  status: PaymentStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-[0.8125rem] font-bold tracking-wide ring-1 ring-inset",
        paymentTone[status],
        className
      )}
    >
      {paymentStatusLabel[status]}
    </span>
  );
}

export function MethodBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-[0.8125rem] font-semibold text-muted-foreground">
      {label}
    </span>
  );
}
