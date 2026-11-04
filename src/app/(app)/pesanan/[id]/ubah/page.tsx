"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ClipboardText } from "@phosphor-icons/react";
import { OrderForm } from "@/components/orders/order-form";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/hooks";

export default function UbahPesananPage() {
  const params = useParams<{ id: string }>();
  const orderId = String(params.id);
  const { data, isLoading, isError, refetch } = useStore();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Pesanan" title="Ubah pesanan" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Data toko belum bisa dimuat</p>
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

  const order = data.orders.find((item) => item.id === orderId);

  if (!order) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Pesanan" title="Pesanan tidak ditemukan" />
        <EmptyState
          icon={ClipboardText}
          title="Pesanan ini tidak ada"
          description="Kembali ke daftar pesanan untuk memilih pesanan lain."
          action={
            <Button render={<Link href="/pesanan" />} variant="outline">
              Kembali ke daftar pesanan
            </Button>
          }
        />
      </div>
    );
  }

  if (order.status !== "new" && order.status !== "ready") {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader
          eyebrow={order.code}
          title="Pesanan tidak dapat diubah"
          description="Pesanan yang sudah selesai atau dibatalkan tidak bisa diubah pada MVP."
        />
        <Button
          render={<Link href={`/pesanan/${order.id}`} />}
          variant="outline"
          className="w-fit"
        >
          <ArrowLeft size={16} />
          Kembali ke rincian
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/pesanan/${order.id}`}
        className="inline-flex w-fit items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} />
        Kembali ke rincian
      </Link>
      <OrderForm store={data} mode="edit" order={order} />
    </div>
  );
}
