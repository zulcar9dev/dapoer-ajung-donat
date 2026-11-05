"use client";

import { useState } from "react";
import Link from "next/link";
import { parseISO, startOfMonth, subDays } from "date-fns";
import {
  Bank,
  CalendarBlank,
  CaretRight,
  CashRegister,
  ChartLineUp,
  ClipboardText,
  Coins,
  Money,
  QrCode,
  Receipt,
  TrendDown,
  TrendUp,
  Wallet,
} from "@phosphor-icons/react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/hooks";
import { dailySeries, dateRangeKeys, summarizeRange } from "@/lib/calc";
import {
  dayKey,
  formatDateShort,
  formatDateTime,
  formatRupiah,
  paymentMethodLabel,
} from "@/lib/format";
import type { PaymentMethod, Sale, Order } from "@/lib/types";
import { cn } from "cn";

type Preset = "today" | "7d" | "30d" | "month" | "custom";
type TxnFilter = "all" | "sale" | "order";
type StatusFilter = "all" | "completed" | "cancelled";

const presets: Array<{ id: Preset; label: string }> = [
  { id: "today", label: "Hari ini" },
  { id: "7d", label: "7 hari" },
  { id: "30d", label: "30 hari" },
  { id: "month", label: "Bulan ini" },
  { id: "custom", label: "Pilih tanggal" },
];

const methodIcons: Record<PaymentMethod, typeof Money> = {
  cash: Money,
  transfer: Bank,
  qris: QrCode,
};

export default function LaporanPage() {
  const { data, isLoading, isError, refetch } = useStore();
  const now = new Date();
  const [preset, setPreset] = useState<Preset>("7d");
  const [customFrom, setCustomFrom] = useState(dayKey(subDays(now, 6)));
  const [customTo, setCustomTo] = useState(dayKey(now));
  const [txnFilter, setTxnFilter] = useState<TxnFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 rounded-2xl" />
        <div className="grid gap-2.5 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Kelola" title="Laporan" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Laporan belum bisa dimuat</p>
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

  const range = resolveRange(preset, now, customFrom, customTo);
  const summary = summarizeRange(data, range.from, range.to);
  const dayKeys = dateRangeKeys(parseISO(range.from), parseISO(range.to));
  const series = dailySeries(
    data,
    dayKeys.map((key) => parseISO(key))
  );
  const maxOmzet = Math.max(...series.map((item) => item.omzet), 1);
  const peak = series.reduce(
    (best, item) => (item.omzet > best.omzet ? item : best),
    series[0]
  );
  const margin =
    summary.omzet > 0 ? Math.round((summary.profit / summary.omzet) * 100) : 0;

  const transactions = buildTransactions(data.sales, data.orders, range.from, range.to);
  const filteredTransactions = transactions.filter(
    (txn) =>
      (txnFilter === "all" || txn.kind === txnFilter) &&
      (statusFilter === "all" || txn.status === statusFilter)
  );

  const methodTotal = summary.receivedTotal;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kelola"
        title="Laporan penjualan"
        description="Lihat omzet, biaya, laba, dan rincian penjualan pada rentang tanggal tertentu."
        actions={
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold text-cocoa">
            <CalendarBlank size={15} className="text-brand-deep" />
            {formatDateShort(range.from)} – {formatDateShort(range.to)}
          </span>
        }
      />

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPreset(item.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                preset === item.id
                  ? "bg-brand-deep text-cream"
                  : "bg-cream-muted/60 text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {preset === "custom" ? (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="report-from">Dari tanggal</Label>
              <Input
                id="report-from"
                type="date"
                value={customFrom}
                max={dayKey(now)}
                onChange={(event) => setCustomFrom(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="report-to">Sampai tanggal</Label>
              <Input
                id="report-to"
                type="date"
                value={customTo}
                max={dayKey(now)}
                onChange={(event) => setCustomTo(event.target.value)}
              />
            </div>
          </div>
        ) : null}

        <p className="mt-3 text-[0.68rem] text-muted-foreground">
          {dayKeys.length} hari · {summary.transactionCount} transaksi selesai
        </p>
      </section>

      <div className="grid gap-3 lg:grid-cols-12">
        <section className="relative overflow-hidden rounded-2xl bg-brand-deep p-5 text-cream shadow-soft lg:col-span-5">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-14 -right-8 size-40 rounded-full border border-cream/10"
          />
          <div className="relative">
            <p className="text-[0.62rem] font-bold tracking-[0.2em] text-cream/55 uppercase">
              Omzet
            </p>
            <p className="money mt-2 text-3xl font-extrabold tracking-tight">
              {formatRupiah(summary.omzet)}
            </p>
            <p className="mt-1.5 text-xs text-cream/65">
              {summary.itemsSold} item · {summary.saleCount} penjualan langsung ·{" "}
              {summary.orderCount} pesanan
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-cream/10 px-3 py-2.5 ring-1 ring-cream/10">
                <p className="text-[0.56rem] font-bold tracking-[0.14em] text-cream/50 uppercase">
                  Omzet produk
                </p>
                <p className="money mt-0.5 text-sm font-bold">
                  {formatRupiah(summary.productRevenue)}
                </p>
              </div>
              <div className="rounded-xl bg-cream/10 px-3 py-2.5 ring-1 ring-cream/10">
                <p className="text-[0.56rem] font-bold tracking-[0.14em] text-cream/50 uppercase">
                  Ongkir pelanggan
                </p>
                <p className="money mt-0.5 text-sm font-bold">
                  {formatRupiah(summary.shippingRevenue)}
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Total biaya
              </p>
              <span className="flex size-8 items-center justify-center rounded-lg bg-brick-soft text-brick">
                <Receipt size={16} />
              </span>
            </div>
            <p className="money mt-2 text-xl font-extrabold text-foreground">
              {formatRupiah(summary.totalCost)}
            </p>
            <p className="mt-1 text-[0.66rem] leading-relaxed text-muted-foreground">
              Harian {formatRupiah(summary.expenses)} · Kurir{" "}
              {formatRupiah(summary.courierCost)}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Perkiraan laba
              </p>
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg",
                  summary.profit >= 0
                    ? "bg-brand-soft text-brand-deep"
                    : "bg-brick-soft text-brick"
                )}
              >
                {summary.profit >= 0 ? (
                  <TrendUp size={16} />
                ) : (
                  <TrendDown size={16} />
                )}
              </span>
            </div>
            <p
              className={cn(
                "money mt-2 text-xl font-extrabold",
                summary.profit >= 0 ? "text-brand-deep" : "text-brick"
              )}
            >
              {formatRupiah(summary.profit)}
            </p>
            <p className="mt-1 text-[0.66rem] text-muted-foreground">
              Margin {margin}% dari omzet
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 sm:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[0.62rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                  Pembayaran diterima
                </p>
                <p className="money mt-2 text-xl font-extrabold text-foreground">
                  {formatRupiah(summary.receivedTotal)}
                </p>
              </div>
              <span className="flex size-8 items-center justify-center rounded-lg bg-gold-soft text-[#7c5a12]">
                <Wallet size={16} />
              </span>
            </div>
            <p className="mt-1 text-[0.66rem] leading-relaxed text-muted-foreground">
              Uang tunai, transfer, QRIS, dan DP pesanan yang masuk pada rentang ini.
              Angka ini bukan omzet — omzet hanya dihitung dari transaksi selesai.
            </p>

            <div className="mt-3 flex flex-col gap-2">
              {(["cash", "transfer", "qris"] as const).map((method) => {
                const Icon = methodIcons[method];
                const amount = summary.receivedByMethod[method];
                const percentage =
                  methodTotal > 0 ? Math.round((amount / methodTotal) * 100) : 0;

                return (
                  <div key={method}>
                    <div className="flex items-center justify-between gap-2 text-[0.68rem]">
                      <span className="flex items-center gap-1.5 font-semibold text-foreground">
                        <Icon size={13} className="text-muted-foreground" />
                        {paymentMethodLabel[method]}
                      </span>
                      <span className="money font-bold text-foreground">
                        {formatRupiah(amount)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream-muted">
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{ width: `${Math.max(amount > 0 ? 4 : 0, percentage)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-sm font-bold text-foreground">
              Tren omzet
            </h2>
            <p className="mt-0.5 text-[0.66rem] text-muted-foreground">
              Omzet per hari pada rentang terpilih
            </p>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
            <ChartLineUp size={16} />
          </span>
        </div>

        {series.length === 0 ? (
          <p className="mt-4 text-xs text-muted-foreground">
            Tidak ada data pada rentang ini.
          </p>
        ) : (
          <>
            <div className="mt-4 flex h-28 items-end justify-center gap-[3px]">
              {series.map((item) => {
                const height = Math.max(4, Math.round((item.omzet / maxOmzet) * 100));

                return (
                  <div
                    key={item.key}
                    className="group flex h-full max-w-16 flex-1 items-end"
                    title={`${formatDateShort(item.key)}: ${formatRupiah(item.omzet)}`}
                  >
                    <div
                      className={cn(
                        "w-full rounded-t-[3px] transition-colors",
                        item.omzet > 0
                          ? "bg-brand/70 group-hover:bg-brand-deep"
                          : "bg-cream-muted"
                      )}
                      style={{ height: `${height}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between text-[0.62rem] text-muted-foreground">
              <span>{formatDateShort(range.from)}</span>
              {peak && peak.omzet > 0 ? (
                <span>
                  Tertinggi {formatDateShort(peak.key)} ·{" "}
                  <span className="money font-bold text-foreground">
                    {formatRupiah(peak.omzet)}
                  </span>
                </span>
              ) : null}
              <span>{formatDateShort(range.to)}</span>
            </div>
          </>
        )}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <h2 className="font-heading text-sm font-bold text-foreground">
              Produk terjual
            </h2>
            <span className="rounded-full bg-cream-muted px-2 py-0.5 text-[0.62rem] font-bold text-cocoa">
              {summary.byProduct.length} produk
            </span>
          </div>

          {summary.byProduct.length === 0 ? (
            <p className="px-4 pb-4 text-xs text-muted-foreground">
              Belum ada produk terjual pada rentang ini.
            </p>
          ) : (
            <div className="divide-y divide-border/60">
              {summary.byProduct.map((product) => (
                <div
                  key={product.productId}
                  className="flex items-center gap-3 px-4 py-2.5"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
                    <Coins size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-foreground">
                      {product.name}
                    </p>
                    <p className="text-[0.62rem] text-muted-foreground">
                      {product.quantity} {product.unit} terjual · {product.category}
                    </p>
                  </div>
                  <p className="money shrink-0 text-xs font-extrabold text-foreground">
                    {formatRupiah(product.revenue)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <h2 className="font-heading text-sm font-bold text-foreground">
              Kategori terjual
            </h2>
            <span className="rounded-full bg-cream-muted px-2 py-0.5 text-[0.62rem] font-bold text-cocoa">
              {summary.byCategory.length} kategori
            </span>
          </div>

          {summary.byCategory.length === 0 ? (
            <p className="px-4 pb-4 text-xs text-muted-foreground">
              Belum ada kategori terjual pada rentang ini.
            </p>
          ) : (
            <div className="divide-y divide-border/60">
              {summary.byCategory.map((category) => (
                <div
                  key={category.category}
                  className="flex items-center gap-3 px-4 py-2.5"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[#7c5a12]">
                    <Coins size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-foreground">
                      {category.category}
                    </p>
                    <p className="text-[0.62rem] text-muted-foreground">
                      {category.quantity} item terjual
                    </p>
                  </div>
                  <p className="money shrink-0 text-xs font-extrabold text-foreground">
                    {formatRupiah(category.revenue)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card">
        <div className="flex flex-col gap-2 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-sm font-bold text-foreground">
              Transaksi
            </h2>
            <p className="mt-0.5 text-[0.66rem] text-muted-foreground">
              Penjualan langsung dan pesanan pada rentang ini, termasuk yang
              dibatalkan.
            </p>
          </div>

          <div className="flex flex-col gap-1.5 sm:items-end">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "all", label: "Semua jenis" },
                  { id: "sale", label: "Langsung" },
                  { id: "order", label: "Pesanan" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTxnFilter(item.id)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[0.66rem] font-bold transition-colors",
                    txnFilter === item.id
                      ? "bg-brand-soft text-brand-deep ring-1 ring-brand/25"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: "all", label: "Semua status" },
                  { id: "completed", label: "Selesai" },
                  { id: "cancelled", label: "Batal" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[0.66rem] font-bold transition-colors",
                    statusFilter === item.id
                      ? item.id === "cancelled"
                        ? "bg-brick-soft text-brick ring-1 ring-brick/25"
                        : "bg-brand-soft text-brand-deep ring-1 ring-brand/25"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="px-4 pb-4">
            <EmptyState
              icon={ClipboardText}
              title="Belum ada transaksi"
              description="Transaksi pada rentang tanggal ini akan muncul di sini."
            />
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {filteredTransactions.map((txn) => {
              const content = (
                <>
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      txn.kind === "sale"
                        ? "bg-brand-soft text-brand-deep"
                        : "bg-gold-soft text-[#7c5a12]"
                    )}
                  >
                    {txn.kind === "sale" ? (
                      <CashRegister size={16} />
                    ) : (
                      <ClipboardText size={16} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-foreground">
                        {txn.title}
                      </p>
                      {txn.status === "cancelled" ? (
                        <span className="shrink-0 rounded-full bg-brick-soft px-1.5 py-0.5 text-[0.56rem] font-bold text-brick">
                          Batal
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-[0.62rem] text-muted-foreground">
                      {txn.code} · {formatDateTime(txn.at)} · {txn.subtitle}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <p
                      className={cn(
                        "money text-xs font-extrabold",
                        txn.status === "cancelled"
                          ? "text-muted-foreground line-through"
                          : "text-foreground"
                      )}
                    >
                      {formatRupiah(txn.amount)}
                    </p>
                    {txn.href ? (
                      <CaretRight size={13} className="text-muted-foreground" />
                    ) : null}
                  </div>
                </>
              );

              return txn.href ? (
                <Link
                  key={txn.id}
                  href={txn.href}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-cream-muted/50"
                >
                  {content}
                </Link>
              ) : (
                <div key={txn.id} className="flex items-center gap-3 px-4 py-3">
                  {content}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
        Laba adalah perkiraan operasional: omzet produk + ongkir pelanggan − biaya
        harian − biaya kurir. Bukan laporan akuntansi atau laba per produk.
      </p>
    </div>
  );
}

function resolveRange(
  preset: Preset,
  now: Date,
  customFrom: string,
  customTo: string
) {
  if (preset === "today") {
    const key = dayKey(now);
    return { from: key, to: key };
  }

  if (preset === "7d") {
    return { from: dayKey(subDays(now, 6)), to: dayKey(now) };
  }

  if (preset === "30d") {
    return { from: dayKey(subDays(now, 29)), to: dayKey(now) };
  }

  if (preset === "month") {
    return { from: dayKey(startOfMonth(now)), to: dayKey(now) };
  }

  const from = customFrom || dayKey(now);
  const to = customTo || dayKey(now);

  return from <= to ? { from, to } : { from: to, to: from };
}

type ReportTxn = {
  id: string;
  kind: "sale" | "order";
  status: "completed" | "cancelled";
  at: string;
  code: string;
  title: string;
  subtitle: string;
  amount: number;
  href?: string;
};

function buildTransactions(
  sales: Sale[],
  orders: Order[],
  from: string,
  to: string
): ReportTxn[] {
  const rows: ReportTxn[] = [];

  for (const sale of sales) {
    const at =
      sale.status === "cancelled" ? (sale.cancelledAt ?? sale.at) : sale.at;
    const key = dayKey(at);
    if (key < from || key > to) continue;

    rows.push({
      id: `sale-${sale.id}`,
      kind: "sale",
      status: sale.status,
      at,
      code: sale.code,
      title: "Penjualan langsung",
      subtitle: `${sale.items.reduce((total, item) => total + item.quantity, 0)} item · ${paymentMethodLabel[sale.paymentMethod]}`,
      amount: sale.total,
    });
  }

  for (const order of orders) {
    if (order.status !== "completed" && order.status !== "cancelled") continue;
    const at =
      order.status === "cancelled"
        ? (order.cancelledAt ?? order.scheduledAt)
        : (order.completedAt ?? order.scheduledAt);
    const key = dayKey(at);
    if (key < from || key > to) continue;

    rows.push({
      id: `order-${order.id}`,
      kind: "order",
      status: order.status,
      at,
      code: order.code,
      title: order.customerName,
      subtitle: `${order.items.reduce((total, item) => total + item.quantity, 0)} item · ${orderPaymentSummary(order)}`,
      amount: order.subtotal + order.shippingCharged,
      href: `/pesanan/${order.id}`,
    });
  }

  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

function orderPaymentSummary(order: Order) {
  if (order.payments.length === 0) return "Belum dibayar";

  const methods = new Set(order.payments.map((payment) => payment.method));
  if (methods.size > 1) return "Pembayaran campuran";

  return paymentMethodLabel[order.payments[0].method];
}
