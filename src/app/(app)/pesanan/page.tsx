"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CaretRight,
  ClipboardText,
  MapPin,
  Phone,
  Plus,
  Storefront,
  Truck,
} from "@phosphor-icons/react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/hooks";
import { orderPaid, orderPaymentStatus } from "@/lib/calc";
import { formatRupiah, formatSchedule, isTodayWita, isTomorrowWita } from "@/lib/format";
import type { Fulfillment, Order, OrderStatus } from "@/lib/types";
import { cn } from "cn";

const dateFilters = [
  { id: "today", label: "Hari ini" },
  { id: "tomorrow", label: "Besok" },
  { id: "all", label: "Semua" },
] as const;

type DateFilter = (typeof dateFilters)[number]["id"];
type StatusFilter = OrderStatus | "all" | "active";
type FulfillmentFilter = Fulfillment | "all";

const statusFilters: Array<{ id: StatusFilter; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "new", label: "Baru" },
  { id: "ready", label: "Siap" },
  { id: "active", label: "Baru + Siap" },
  { id: "completed", label: "Selesai" },
  { id: "cancelled", label: "Dibatalkan" },
];

const fulfillmentFilters: Array<{ id: FulfillmentFilter; label: string }> = [
  { id: "all", label: "Semua cara" },
  { id: "pickup", label: "Diambil" },
  { id: "delivery", label: "Dikirim" },
];

function normalizeDate(value: string | null): DateFilter {
  return value === "today" || value === "tomorrow" || value === "all"
    ? value
    : "today";
}

function normalizeStatus(value: string | null): StatusFilter {
  return value === "new" ||
    value === "ready" ||
    value === "active" ||
    value === "completed" ||
    value === "cancelled"
    ? value
    : "all";
}

function normalizeFulfillment(value: string | null): FulfillmentFilter {
  return value === "pickup" || value === "delivery" ? value : "all";
}

const statusRank: Record<OrderStatus, number> = {
  new: 0,
  ready: 1,
  completed: 2,
  cancelled: 3,
};

export default function PesananPage() {
  return (
    <Suspense fallback={<PesananSkeleton />}>
      <PesananContent />
    </Suspense>
  );
}

function PesananContent() {
  const searchParams = useSearchParams();
  const dateParam = searchParams.get("date");
  const statusParam = searchParams.get("status");
  const fulfillmentParam = searchParams.get("fulfillment");
  const { data, isLoading, isError, refetch } = useStore();

  const [dateFilter, setDateFilter] = useState<DateFilter>(() =>
    normalizeDate(dateParam)
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
    normalizeStatus(statusParam)
  );
  const [fulfillmentFilter, setFulfillmentFilter] =
    useState<FulfillmentFilter>(() => normalizeFulfillment(fulfillmentParam));

  const scoped = useMemo(() => {
    const orders = data?.orders ?? [];

    return orders.filter((order) => {
      if (fulfillmentFilter !== "all" && order.fulfillment !== fulfillmentFilter) {
        return false;
      }

      if (dateFilter === "today") return isTodayWita(order.scheduledAt);
      if (dateFilter === "tomorrow") return isTomorrowWita(order.scheduledAt);
      return true;
    });
  }, [data, dateFilter, fulfillmentFilter]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: scoped.length, active: 0 };
    for (const order of scoped) {
      result[order.status] = (result[order.status] ?? 0) + 1;
      if (order.status === "new" || order.status === "ready") {
        result.active += 1;
      }
    }
    return result;
  }, [scoped]);

  const filtered = useMemo(() => {
    const orders =
      statusFilter === "all"
        ? scoped
        : statusFilter === "active"
          ? scoped.filter(
              (order) => order.status === "new" || order.status === "ready"
            )
          : scoped.filter((order) => order.status === statusFilter);

    return [...orders].sort((a, b) => {
      const rank = statusRank[a.status] - statusRank[b.status];
      if (rank !== 0) return rank;
      return a.scheduledAt.localeCompare(b.scheduledAt);
    });
  }, [scoped, statusFilter]);

  if (isLoading) return <PesananSkeleton />;

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Pesanan" title="Pesanan" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Pesanan belum bisa dimuat</p>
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
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Pesanan mendatang"
        title="Pesanan"
        description="Pantau pesanan yang perlu disiapkan, dikirim, dan diselesaikan."
        actions={
          <Button render={<Link href="/pesanan/baru" />}>
            <Plus size={17} weight="bold" />
            Buat pesanan
          </Button>
        }
      />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {dateFilters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setDateFilter(filter.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                dateFilter === filter.id
                  ? "bg-brand-deep text-cream"
                  : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground"
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {fulfillmentFilters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setFulfillmentFilter(filter.id)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-bold transition-colors",
                fulfillmentFilter === filter.id
                  ? "bg-cocoa text-cream"
                  : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground"
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
          {statusFilters.map((filter) => {
            const count = counts[filter.id] ?? 0;
            const active = statusFilter === filter.id;

            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setStatusFilter(filter.id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors",
                  active
                    ? "bg-brand-soft text-brand-deep ring-1 ring-brand/25"
                    : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground"
                )}
              >
                {filter.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[0.75rem] tabular-nums",
                    active ? "bg-brand-deep/10" : "bg-cream-muted"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardText}
          title="Belum ada pesanan"
          description="Pesanan baru akan muncul di sini. Buat pesanan untuk pelanggan yang ingin diambil atau dikirim nanti."
          action={
            <Button render={<Link href="/pesanan/baru" />} variant="outline">
              <Plus size={16} />
              Buat pesanan
            </Button>
          }
        />
      ) : (
        <div className="grid gap-2.5 lg:grid-cols-2">
          {filtered.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  const paymentStatus = orderPaymentStatus(order);
  const paid = orderPaid(order);

  return (
    <Link
      href={`/pesanan/${order.id}`}
      className="group flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 transition-all hover:border-brand/40 hover:shadow-soft"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-heading text-sm font-bold text-foreground">
              {order.customerName}
            </p>
            <OrderStatusBadge status={order.status} />
            {order.kanalNama ? (
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[0.75rem] font-bold text-brand-deep">
                {order.kanalNama}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            {order.code} · {formatSchedule(order.scheduledAt)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <p className="money text-sm font-extrabold text-foreground">
            {formatRupiah(order.total)}
          </p>
          <CaretRight
            size={14}
            className="text-muted-foreground transition-transform group-hover:translate-x-0.5"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
        <span className="inline-flex items-center gap-1 rounded-full bg-cream-muted px-2 py-0.5 font-semibold text-cocoa">
          {order.fulfillment === "delivery" ? (
            <Truck size={12} />
          ) : (
            <Storefront size={12} />
          )}
          {order.fulfillment === "delivery" ? "Dikirim" : "Diambil"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-cream-muted px-2 py-0.5 font-semibold text-cocoa">
          {order.items.reduce((total, item) => total + item.quantity, 0)} item
        </span>
        <PaymentStatusBadge status={paymentStatus} />
        {paid > 0 ? (
          <span className="text-muted-foreground">
            Dibayar {formatRupiah(paid)}
          </span>
        ) : null}
      </div>

      {order.fulfillment === "delivery" && order.address ? (
        <p className="flex items-start gap-1.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
          <MapPin size={13} className="mt-0.5 shrink-0" />
          <span className="line-clamp-1">{order.address}</span>
        </p>
      ) : order.customerPhone ? (
        <p className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
          <Phone size={13} className="shrink-0" />
          {order.customerPhone}
        </p>
      ) : null}
    </Link>
  );
}

function PesananSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
      <div className="grid gap-2.5 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-32 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
