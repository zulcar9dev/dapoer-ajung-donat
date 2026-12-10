"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarBlank,
  CheckCircle,
  CircleNotch,
  ClipboardText,
  HandCoins,
  MapPin,
  Notebook,
  PencilSimple,
  Phone,
  Storefront,
  Truck,
  XCircle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badges";
import { OrderItems } from "@/components/orders/order-items";
import { PaymentDialog } from "@/components/orders/payment-dialog";
import { CancelOrderDialog } from "@/components/orders/cancel-order-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import { showApiError, useSetOrderStatus, useStore } from "@/lib/hooks";
import {
  orderDue,
  orderPaid,
  orderPaymentStatus,
  orderRemaining,
} from "@/lib/calc";
import {
  formatDateTime,
  formatRupiah,
  formatSchedule,
  paymentMethodLabel,
} from "@/lib/format";
import { cn } from "cn";

export default function PesananDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = String(params.id);
  const { data, isLoading, isError, refetch } = useStore();
  const setStatus = useSetOrderStatus();

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);

  const order = data?.orders.find((item) => item.id === orderId);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-40" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-2xl lg:col-span-7" />
          <Skeleton className="h-64 rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Pesanan" title="Rincian pesanan" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Data pesanan belum bisa dimuat</p>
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

  if (!order) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Pesanan" title="Pesanan tidak ditemukan" />
        <EmptyState
          icon={ClipboardText}
          title="Pesanan ini tidak ada"
          description="Mungkin pesanan sudah dihapus atau tautannya tidak lagi berlaku."
          action={
            <Button render={<Link href="/pesanan" />} variant="outline">
              Kembali ke daftar pesanan
            </Button>
          }
        />
      </div>
    );
  }

  const due = orderDue(order);
  const paid = orderPaid(order);
  const remaining = orderRemaining(order);
  const paymentStatus = orderPaymentStatus(order);
  const progress = due > 0 ? Math.min(100, Math.round((paid / due) * 100)) : 100;
  const editable = order.status === "new" || order.status === "ready";
  const active = order.status === "new" || order.status === "ready";

  const markReady = async () => {
    try {
      await setStatus.mutateAsync({ orderId: order.id, status: "ready" });
      toast.success("Pesanan ditandai siap", {
        description: "Stok tetap terpesan sampai pesanan selesai atau dibatalkan.",
      });
    } catch (error) {
      showApiError(error);
    }
  };

  const completeOrder = async () => {
    try {
      await setStatus.mutateAsync({ orderId: order.id, status: "completed" });
      setCompleteOpen(false);
      toast.success("Pesanan selesai", {
        description: "Pesanan masuk laporan tanpa mengurangi stok lagi.",
      });
    } catch (error) {
      showApiError(error);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/pesanan"
        className="inline-flex w-fit items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} />
        Semua pesanan
      </Link>

      <PageHeader
        eyebrow={order.code}
        title={order.customerName}
        description={`Dijadwalkan ${formatSchedule(order.scheduledAt)} · ${
          order.fulfillment === "delivery" ? "dikirim kurir" : "diambil sendiri"
        }`}
        actions={
          <>
            {editable ? (
              <Button
                variant="outline"
                render={<Link href={`/pesanan/${order.id}/ubah`} />}
              >
                <PencilSimple size={16} />
                Ubah
              </Button>
            ) : null}
            {active ? (
              <Button
                variant="outline"
                onClick={() => setCancelOpen(true)}
                className="border-brick/30 text-brick hover:bg-brick-soft"
              >
                <XCircle size={16} />
                Batalkan
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <OrderStatusBadge status={order.status} />
        <PaymentStatusBadge status={paymentStatus} />
        <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[0.8125rem] font-semibold text-muted-foreground ring-1 ring-border">
          {order.fulfillment === "delivery" ? <Truck size={12} /> : <Storefront size={12} />}
          {order.fulfillment === "delivery" ? "Dikirim kurir" : "Diambil sendiri"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[0.8125rem] font-semibold text-muted-foreground ring-1 ring-border">
          {order.items.reduce((total, item) => total + item.quantity, 0)} item
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold text-foreground">
                Rincian pesanan
              </h2>
              <span className="text-[0.8125rem] text-muted-foreground">
                {order.items.length} produk
              </span>
            </div>
            <div className="mt-3">
              <OrderItems items={order.items} />
            </div>

            <dl className="mt-3 flex flex-col gap-2 border-t border-dashed border-border pt-3 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Subtotal produk</dt>
                <dd className="money font-semibold text-foreground">
                  {formatRupiah(order.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Ongkir dibayar pelanggan</dt>
                <dd className="money font-semibold text-foreground">
                  {formatRupiah(order.shippingCharged)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Biaya kurir</dt>
                <dd className="money font-semibold text-brick">
                  {formatRupiah(order.courierCost)}
                </dd>
              </div>
              {order.kanalNama ? (
                <>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">
                      Kanal {order.kanalNama} · fee
                    </dt>
                    <dd className="money font-semibold text-brick">
                      −{formatRupiah(order.feeKanal ?? 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Diterima (setelah fee)</dt>
                    <dd className="money font-semibold text-foreground">
                      {formatRupiah(order.diterima ?? order.total)}
                    </dd>
                  </div>
                </>
              ) : null}
              <div className="flex items-baseline justify-between border-t border-border pt-2">
                <dt className="text-sm font-bold text-foreground">Total tagihan</dt>
                <dd className="money text-lg font-extrabold text-brand-deep">
                  {formatRupiah(due)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold text-foreground">
                Pembayaran
              </h2>
              {order.status !== "cancelled" && remaining > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="soft"
                  onClick={() => setPaymentOpen(true)}
                >
                  <HandCoins size={15} />
                  Catat pembayaran
                </Button>
              ) : null}
            </div>

            <div className="mt-3">
              <div className="flex items-baseline justify-between">
                <p className="text-[0.8125rem] text-muted-foreground">
                  Diterima {formatRupiah(paid)} dari {formatRupiah(due)}
                </p>
                <p className="text-[0.8125rem] font-bold text-foreground">
                  {remaining > 0 ? `Sisa ${formatRupiah(remaining)}` : "Lunas"}
                </p>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream-muted">
                <div
                  className={cn(
                    "h-full rounded-full",
                    progress >= 100 ? "bg-success" : "bg-gold"
                  )}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {order.payments.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border bg-cream-muted/40 px-3 py-2.5 text-[0.8125rem] text-muted-foreground">
                  Belum ada pembayaran yang diterima.
                </p>
              ) : (
                order.payments
                  .slice()
                  .sort((a, b) => b.at.localeCompare(a.at))
                  .map((payment) => (
                    <div
                      key={payment.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-cream-muted/50 px-3 py-2"
                    >
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          {paymentMethodLabel[payment.method]}
                        </p>
                        <p className="text-[0.75rem] text-muted-foreground">
                          {formatDateTime(payment.at)}
                        </p>
                      </div>
                      <p className="money text-xs font-extrabold text-foreground">
                        {formatRupiah(payment.amount)}
                      </p>
                    </div>
                  ))
              )}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-sm font-bold text-foreground">
              Pelanggan & jadwal
            </h2>

            <div className="mt-3 flex flex-col gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa-soft">
                  <CalendarBlank size={15} />
                </span>
                <div>
                  <p className="font-semibold text-foreground">
                    {formatSchedule(order.scheduledAt)}
                  </p>
                  <p className="text-[0.8125rem] text-muted-foreground">
                    Dibuat {formatDateTime(order.createdAt)}
                  </p>
                </div>
              </div>

              {order.customerPhone ? (
                <a
                  href={`tel:${order.customerPhone}`}
                  className="flex items-start gap-2.5 hover:underline"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa-soft">
                    <Phone size={15} />
                  </span>
                  <div>
                    <p className="font-semibold text-foreground">
                      {order.customerPhone}
                    </p>
                    <p className="text-[0.8125rem] text-muted-foreground">
                      Ketuk untuk menelepon
                    </p>
                  </div>
                </a>
              ) : null}

              {order.fulfillment === "delivery" ? (
                <div className="flex items-start gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa-soft">
                    <MapPin size={15} />
                  </span>
                  <div>
                    <p className="font-semibold text-foreground">Alamat kirim</p>
                    <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
                      {order.address || "Alamat belum diisi."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa-soft">
                    <Storefront size={15} />
                  </span>
                  <div>
                    <p className="font-semibold text-foreground">Diambil di toko</p>
                    <p className="text-[0.8125rem] text-muted-foreground">
                      Dapoer Ajung
                    </p>
                  </div>
                </div>
              )}

              {order.notes ? (
                <div className="flex items-start gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa-soft">
                    <Notebook size={15} />
                  </span>
                  <div>
                    <p className="font-semibold text-foreground">Catatan</p>
                    <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
                      {order.notes}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-sm font-bold text-foreground">
              Tindakan
            </h2>

            {order.status === "completed" ? (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-[#e7efe2] px-3.5 py-3 text-xs text-success">
                <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold">Pesanan sudah selesai</p>
                  <p className="mt-0.5 leading-relaxed opacity-80">
                    Selesai pada {formatDateTime(order.completedAt ?? order.scheduledAt)}.
                    Omzet sudah masuk laporan.
                  </p>
                </div>
              </div>
            ) : order.status === "cancelled" ? (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-brick-soft px-3.5 py-3 text-xs text-brick">
                <XCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold">Pesanan dibatalkan</p>
                  <p className="mt-0.5 leading-relaxed opacity-80">
                    {order.returnedItems?.length
                      ? `${order.returnedItems
                          .map(
                            (item) =>
                              `${item.quantity} ${item.unit} ${item.productName}`
                          )
                          .join(", ")} dikembalikan ke stok.`
                      : "Tidak ada produk yang dikembalikan ke stok."}{" "}
                    Pesanan ini tidak dihitung sebagai omzet.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                {order.status === "new" ? (
                  <Button
                    type="button"
                    onClick={markReady}
                    disabled={setStatus.isPending}
                    className="w-full justify-center"
                  >
                    {setStatus.isPending ? (
                      <CircleNotch size={16} className="animate-spin" />
                    ) : (
                      <ClipboardText size={16} />
                    )}
                    Tandai siap
                  </Button>
                ) : null}

                <Button
                  type="button"
                  variant={order.status === "ready" ? "default" : "outline"}
                  onClick={() => setCompleteOpen(true)}
                  className="w-full justify-center"
                >
                  <CheckCircle size={16} />
                  Selesaikan pesanan
                </Button>

                <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
                  Menyelesaikan pesanan mencatat penjualan ke laporan tanpa
                  mengurangi stok lagi.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>

      <PaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        order={order}
      />

      <CancelOrderDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        order={order}
      />

      <AlertDialog open={completeOpen} onOpenChange={setCompleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-[#e7efe2] text-success">
              <CheckCircle size={22} weight="fill" />
            </span>
            <AlertDialogTitle>Selesaikan pesanan ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Pesanan {order.code} akan masuk laporan sebagai penjualan. Stok produk
              tidak dikurangi lagi karena sudah dipesan saat pesanan dibuat.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={setStatus.isPending}>
              Kembali
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={completeOrder}
              disabled={setStatus.isPending}
            >
              {setStatus.isPending ? (
                <CircleNotch size={16} className="animate-spin" />
              ) : (
                <CheckCircle size={16} />
              )}
              Ya, selesaikan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
