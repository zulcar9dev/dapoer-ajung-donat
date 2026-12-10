"use client";

import Link from "next/link";
import { subDays } from "date-fns";
import {
  ArrowRight,
  CalendarBlank,
  CaretRight,
  CashRegister,
  ClipboardText,
  Package,
  Plus,
  Receipt,
  TrendDown,
  TrendUp,
  Truck,
} from "@phosphor-icons/react";
import { PageHeader } from "@/components/shared/page-header";
import { IconBubble } from "@/components/shared/icon-bubble";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/hooks";
import { dailySeries, summarizeDay } from "@/lib/calc";
import {
  dayKey,
  formatDateLong,
  formatRupiah,
  formatTime,
  formatWeekdayShort,
  greeting,
  isTodayWita,
  paymentMethodLabel,
} from "@/lib/format";
import { cn } from "cn";

export default function RingkasanPage() {
  const { data, isLoading, isError, refetch } = useStore();

  if (isLoading) return <RingkasanSkeleton />;

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow={greeting()} title="Ringkasan" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Ringkasan belum bisa dimuat</p>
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

  const now = new Date();
  const today = summarizeDay(data, now);
  const yesterday = summarizeDay(data, subDays(now, 1));
  const series = dailySeries(
    data,
    Array.from({ length: 7 }, (_, index) => subDays(now, 6 - index))
  );
  const maxOmzet = Math.max(...series.map((item) => item.omzet), 1);

  const delta =
    yesterday.omzet > 0
      ? Math.round(((today.omzet - yesterday.omzet) / yesterday.omzet) * 100)
      : null;

  const todayOrders = data.orders.filter((order) =>
    isTodayWita(order.scheduledAt)
  );
  const newOrders = todayOrders.filter((order) => order.status === "new").length;
  const readyPickups = todayOrders.filter(
    (order) => order.status === "ready" && order.fulfillment === "pickup"
  ).length;
  const deliveries = todayOrders.filter(
    (order) =>
      order.fulfillment === "delivery" &&
      (order.status === "new" || order.status === "ready")
  ).length;

  const singleProducts = data.products.filter((product) => product.type === "single");
  const lowStock = singleProducts.filter(
    (product) => (data.stocks[product.id] ?? 0) <= 8
  ).length;

  const todayKey = dayKey(now);
  const recent = [
    ...data.sales
      .filter(
        (sale) => sale.status === "completed" && dayKey(sale.at) === todayKey
      )
      .map((sale) => ({
        id: sale.id,
        kind: "sale" as const,
        at: sale.at,
        title: sale.code,
        subtitle: `${sale.items.reduce((total, item) => total + item.quantity, 0)} item · ${paymentMethodLabel[sale.paymentMethod]}`,
        amount: sale.total,
      })),
    ...data.orders
      .filter(
        (order) =>
          order.status === "completed" &&
          dayKey(order.completedAt ?? order.scheduledAt) === todayKey
      )
      .map((order) => ({
        id: order.id,
        kind: "order" as const,
        at: order.completedAt ?? order.scheduledAt,
        title: order.customerName,
        subtitle: `${order.code} · ${order.items.reduce((total, item) => total + item.quantity, 0)} item`,
        amount: order.subtotal + order.shippingCharged,
      })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 5);

  const margin =
    today.omzet > 0 ? Math.round((today.profit / today.omzet) * 100) : 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={`${greeting()}, Ajung`}
        title="Ringkasan"
        description="Gambaran singkat penjualan, pesanan, dan stok hari ini."
        actions={
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold text-cocoa">
            <CalendarBlank size={15} className="text-brand-deep" />
            Hari ini · {formatDateLong(now)}
          </span>
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <section className="relative overflow-hidden rounded-2xl bg-brand-deep p-5 text-cream shadow-soft md:p-6">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full border border-cream/10"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -top-6 -right-0 size-28 rounded-full border border-cream/10"
            />

            <div className="relative flex flex-col gap-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[0.75rem] font-bold tracking-[0.2em] text-cream/55 uppercase">
                    Omzet hari ini
                  </p>
                  <p className="money mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
                    {formatRupiah(today.omzet)}
                  </p>
                  <p className="mt-1.5 text-xs text-cream/65">
                    {today.transactionCount} transaksi · {today.itemsSold} item terjual
                  </p>
                </div>

                <span
                  title="Dibanding kemarin"
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[0.8125rem] font-bold",
                    delta === null || delta === 0
                      ? "bg-cream/10 text-cream/70"
                      : delta > 0
                        ? "bg-gold/20 text-gold"
                        : "bg-cream/10 text-[#ffd8d1]"
                  )}
                >
                  {delta === null ? null : delta > 0 ? (
                    <TrendUp size={13} weight="bold" />
                  ) : delta < 0 ? (
                    <TrendDown size={13} weight="bold" />
                  ) : null}
                  {delta === null ? "Baru" : `${delta > 0 ? "+" : ""}${delta}%`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-cream/10 px-3 py-2.5 ring-1 ring-cream/10">
                  <p className="text-[0.75rem] font-bold tracking-[0.14em] text-cream/50 uppercase">
                    Omzet produk
                  </p>
                  <p className="money mt-0.5 text-sm font-bold">
                    {formatRupiah(today.productRevenue)}
                  </p>
                </div>
                <div className="rounded-xl bg-cream/10 px-3 py-2.5 ring-1 ring-cream/10">
                  <p className="text-[0.75rem] font-bold tracking-[0.14em] text-cream/50 uppercase">
                    Ongkir pelanggan
                  </p>
                  <p className="money mt-0.5 text-sm font-bold">
                    {formatRupiah(today.shippingRevenue)}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-end justify-between">
                  <p className="text-[0.75rem] font-bold tracking-[0.16em] text-cream/45 uppercase">
                    7 hari terakhir
                  </p>
                  <p className="text-[0.75rem] text-cream/45">Omzet per hari</p>
                </div>
                <div className="mt-2 flex h-16 items-end gap-1.5">
                  {series.map((item, index) => {
                    const height = Math.max(6, Math.round((item.omzet / maxOmzet) * 100));
                    const isCurrent = index === series.length - 1;

                    return (
                      <div
                        key={item.key}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                        title={`${item.key}: ${formatRupiah(item.omzet)}`}
                      >
                        <div
                          className={cn(
                            "w-full rounded-t-[4px] transition-all",
                            isCurrent ? "bg-gold" : "bg-cream/25"
                          )}
                          style={{ height: `${height}%` }}
                        />
                        <span
                          className={cn(
                            "text-[0.75rem] font-semibold",
                            isCurrent ? "text-gold" : "text-cream/45"
                          )}
                        >
                          {formatWeekdayShort(item.date)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <IconBubble icon={Receipt} tone="brick" size="sm" />
                <span className="text-[0.75rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                  Biaya
                </span>
              </div>
              <p className="money mt-3 text-lg font-extrabold text-foreground">
                {formatRupiah(today.totalCost)}
              </p>
              <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
                Harian {formatRupiah(today.expenses)} · Kurir{" "}
                {formatRupiah(today.courierCost)}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <IconBubble
                  icon={today.profit >= 0 ? TrendUp : TrendDown}
                  tone={today.profit >= 0 ? "brand" : "brick"}
                  size="sm"
                />
                <span className="text-[0.75rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                  Laba
                </span>
              </div>
              <p
                className={cn(
                  "money mt-3 text-lg font-extrabold",
                  today.profit >= 0 ? "text-brand-deep" : "text-brick"
                )}
              >
                {formatRupiah(today.profit)}
              </p>
              <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                Margin {margin}% dari omzet
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-border bg-card">
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <h2 className="font-heading text-sm font-bold text-foreground">
                Transaksi terakhir
              </h2>
              <Link
                href="/laporan"
                className="inline-flex items-center gap-1 text-[0.8125rem] font-bold text-brand-deep hover:underline"
              >
                Lihat laporan
                <ArrowRight size={12} />
              </Link>
            </div>

            {recent.length === 0 ? (
              <p className="px-4 pb-5 text-xs text-muted-foreground">
                Belum ada transaksi hari ini.
              </p>
            ) : (
              <div className="divide-y divide-border/70 px-2 pb-2">
                {recent.map((item) => (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="flex items-center gap-3 rounded-xl px-2 py-2.5"
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg",
                        item.kind === "sale"
                          ? "bg-brand-soft text-brand-deep"
                          : "bg-gold-soft text-[#7c5a12]"
                      )}
                    >
                      {item.kind === "sale" ? (
                        <CashRegister size={16} />
                      ) : (
                        <ClipboardText size={16} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-[0.8125rem] text-muted-foreground">
                        {formatTime(item.at)} · {item.subtitle}
                      </p>
                    </div>
                    <p className="money shrink-0 text-xs font-extrabold text-foreground">
                      {formatRupiah(item.amount)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <section className="rounded-2xl border border-border bg-card">
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <h2 className="font-heading text-sm font-bold text-foreground">
                Pesanan hari ini
              </h2>
              <Link
                href="/pesanan?date=today"
                className="inline-flex items-center gap-1 text-[0.8125rem] font-bold text-brand-deep hover:underline"
              >
                Lihat semua
                <ArrowRight size={12} />
              </Link>
            </div>

            <div className="flex flex-col gap-1 px-2 pb-3">
              <OrderRow
                href="/pesanan?date=today&status=new"
                icon={ClipboardText}
                tone="gold"
                label="Pesanan baru"
                value={newOrders}
              />
              <OrderRow
                href="/pesanan?date=today&status=ready&fulfillment=pickup"
                icon={Package}
                tone="brand"
                label="Siap diambil"
                value={readyPickups}
              />
              <OrderRow
                href="/pesanan?date=today&status=active&fulfillment=delivery"
                icon={Truck}
                tone="cocoa"
                label="Perlu dikirim"
                value={deliveries}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card">
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <div>
                <h2 className="font-heading text-sm font-bold text-foreground">
                  Stok produk
                </h2>
                <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                  {singleProducts.length} produk ·{" "}
                  {lowStock > 0 ? `${lowStock} produk menipis` : "stok aman"}
                </p>
              </div>
              <Link
                href="/stok"
                className="inline-flex items-center gap-1 text-[0.8125rem] font-bold text-brand-deep hover:underline"
              >
                Lihat stok
                <ArrowRight size={12} />
              </Link>
            </div>

            <div className="flex flex-col gap-2.5 px-4 pb-4">
              {singleProducts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Belum ada produk satuan.
                </p>
              ) : (
                singleProducts.map((product) => {
                  const quantity = data.stocks[product.id] ?? 0;
                  const low = quantity <= 8;

                  return (
                    <div key={product.id}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-foreground">
                          <IconBubble icon={Package} size="sm" tone="cocoa" />
                          <span className="truncate">{product.name}</span>
                        </span>
                        <span
                          className={cn(
                            "money shrink-0 text-xs font-bold",
                            low ? "text-brick" : "text-foreground"
                          )}
                        >
                          {quantity} {product.unit}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cream-muted">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            low ? "bg-brick" : "bg-brand"
                          )}
                          style={{
                            width: `${Math.max(4, Math.min(100, Math.round((quantity / 120) * 100)))}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-sm font-bold text-foreground">
              Aksi cepat
            </h2>
            <div className="mt-3 flex flex-col gap-2">
              <Button
                render={<Link href="/penjualan" />}
                size="lg"
                className="w-full justify-between"
              >
                <span className="flex items-center gap-2">
                  <CashRegister size={18} />
                  Catat penjualan
                </span>
                <CaretRight size={16} />
              </Button>
              <Button
                render={<Link href="/pesanan/baru" />}
                variant="outline"
                size="lg"
                className="w-full justify-between"
              >
                <span className="flex items-center gap-2">
                  <Plus size={18} weight="bold" />
                  Buat pesanan
                </span>
                <CaretRight size={16} />
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function OrderRow({
  href,
  icon: IconComponent,
  tone,
  label,
  value,
}: {
  href: string;
  icon: typeof ClipboardText;
  tone: "gold" | "brand" | "cocoa";
  label: string;
  value: number;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-cream-muted/60"
    >
      <IconBubble icon={IconComponent} tone={tone} size="sm" />
      <span className="flex-1 text-xs font-semibold text-foreground">{label}</span>
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-[0.8125rem] font-bold tabular-nums",
          value > 0 ? "bg-cream-muted text-cocoa" : "text-muted-foreground"
        )}
      >
        {value}
      </span>
      <CaretRight size={14} className="text-muted-foreground" />
    </Link>
  );
}

function RingkasanSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <Skeleton className="h-72 rounded-2xl" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
          <Skeleton className="h-56 rounded-2xl" />
        </div>
        <div className="flex flex-col gap-4 lg:col-span-5">
          <Skeleton className="h-52 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
