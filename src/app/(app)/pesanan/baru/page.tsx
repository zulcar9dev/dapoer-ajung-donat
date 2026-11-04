"use client";

import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react";
import { OrderForm } from "@/components/orders/order-form";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/hooks";

export default function PesananBaruPage() {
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
        <PageHeader eyebrow="Pesanan" title="Buat pesanan" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Data toko belum bisa dimuat</p>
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
    <div className="flex flex-col gap-4">
      <Link
        href="/pesanan"
        className="inline-flex w-fit items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} />
        Semua pesanan
      </Link>
      <OrderForm store={data} mode="create" />
    </div>
  );
}
