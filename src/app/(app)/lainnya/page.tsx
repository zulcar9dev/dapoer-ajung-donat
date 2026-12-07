"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowClockwise,
  Cake,
  CaretRight,
  ChartLineUp,
  CircleNotch,
  CookingPot,
  Info,
  Package,
  Receipt,
  ShieldCheck,
  SignOut,
  Storefront,
  WifiSlash,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { useSession } from "@/components/app-shell/session-context";
import { Logo, Wordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
import { api, isDemoMode, setSimulatedOffline } from "@/lib/api";
import { useCartStore } from "@/lib/cart-store";
import {
  showApiError,
  useOfflineMode,
  useResetDemo,
  useStore,
} from "@/lib/hooks";
import { initials } from "@/lib/format";
import { cn } from "cn";

const manageLinks = [
  {
    href: "/stok",
    label: "Stok produk",
    description: "Periksa sisa stok tiap produk satuan dan catat penyesuaian.",
    icon: Package,
    tone: "brand" as const,
  },
  {
    href: "/produk",
    label: "Produk",
    description: "Atur produk satuan, paket, dan status aktif.",
    icon: Cake,
    tone: "gold" as const,
  },
  {
    href: "/dapur",
    label: "Dapur",
    description: "Bahan baku, resep, HPP per pcs, dan produksi harian.",
    icon: CookingPot,
    tone: "brand" as const,
  },
  {
    href: "/biaya",
    label: "Biaya harian",
    description: "Catat pengeluaran operasional toko.",
    icon: Receipt,
    tone: "brick" as const,
  },
  {
    href: "/laporan",
    label: "Laporan",
    description: "Lihat omzet, biaya, dan perkiraan laba.",
    icon: ChartLineUp,
    tone: "cocoa" as const,
  },
];

const toneClasses = {
  brand: "bg-brand-soft text-brand-deep",
  gold: "bg-gold-soft text-[#7c5a12]",
  brick: "bg-brick-soft text-brick",
  cocoa: "bg-cream-muted text-cocoa",
};

export default function LainnyaPage() {
  const router = useRouter();
  const session = useSession();
  const { data, isLoading, isError, refetch } = useStore();
  const offline = useOfflineMode();
  const resetDemo = useResetDemo();
  const clearCart = useCartStore((state) => state.clear);

  const [resetOpen, setResetOpen] = useState(false);

  const handleLogout = () => {
    setSimulatedOffline(false);
    clearCart();
    void api.logout().finally(() => {
      toast.success("Kamu sudah keluar.");
      router.replace("/masuk");
      router.refresh();
    });
  };

  const handleReset = async () => {
    try {
      await resetDemo.mutateAsync(undefined);
      clearCart();
      setResetOpen(false);
      toast.success("Data demo direset", {
        description: "Penjualan, pesanan, dan biaya uji dibersihkan; stok kembali ke stok awal.",
      });
    } catch (error) {
      showApiError(error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Akun" title="Lainnya" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Menu belum bisa dimuat</p>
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

  const singleProducts = data.products.filter((product) => product.type === "single");
  const lowStockCount = singleProducts.filter(
    (product) => (data.stocks[product.id] ?? 0) <= 8
  ).length;
  const counts: Record<string, string> = {
    "/stok": `${singleProducts.length} produk · ${lowStockCount > 0 ? `${lowStockCount} menipis` : "aman"}`,
    "/produk": `${data.products.length} produk`,
    "/biaya": `${data.expenses.length} catatan biaya`,
    "/laporan": "Omzet, biaya, dan laba",
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Akun & pengaturan"
        title="Lainnya"
        description="Kelola data toko, alat demo, dan sesi akun kamu."
      />

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="relative bg-brand-deep px-5 py-5 text-cream">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-12 -right-6 size-36 rounded-full border border-cream/10"
          />
          <div className="relative flex items-center gap-3.5">
            <Logo size={52} />
            <div className="min-w-0">
              <Wordmark className="text-cream" subtitleClassName="text-cream/60" />
              <p className="mt-1 text-[0.66rem] text-cream/60">
                Donat rumahan, catatan rapi.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 px-5 py-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold text-sm font-extrabold text-cocoa">
            {initials(session.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-foreground">
              {session.name}
            </p>
            <p className="truncate text-[0.68rem] text-muted-foreground">
              {session.email}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[0.62rem] font-bold text-brand-deep">
            <Storefront size={12} />
            {data.storeName}
          </span>
        </div>
      </section>

      <section>
        <p className="mb-2 px-1 text-[0.62rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          Kelola toko
        </p>
        <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card">
          {manageLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-cream-muted/50"
            >
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  toneClasses[item.tone]
                )}
              >
                <item.icon size={19} weight="duotone" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">{item.label}</p>
                <p className="mt-0.5 truncate text-[0.66rem] text-muted-foreground">
                  {counts[item.href] ?? item.description}
                </p>
              </div>
              <CaretRight size={15} className="shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </section>

      {isDemoMode ? (
        <section>
          <p className="mb-2 px-1 text-[0.62rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
            Alat demo
          </p>
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex items-start gap-3 px-4 py-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brick-soft text-brick">
              <WifiSlash size={19} weight="duotone" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-foreground">Mode offline</p>
              <p className="mt-0.5 text-[0.66rem] leading-relaxed text-muted-foreground">
                Simulasikan koneksi terputus. Aplikasi akan menolak perubahan sampai
                mode ini dimatikan.
              </p>
            </div>
            <Switch
              checked={offline}
              onCheckedChange={(checked) => setSimulatedOffline(checked)}
              aria-label="Aktifkan mode offline demo"
            />
          </div>

          <div className="border-t border-border/60" />

          <div className="flex items-start gap-3 px-4 py-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-[#7c5a12]">
              <ArrowClockwise size={19} weight="duotone" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-foreground">Reset data demo</p>
              <p className="mt-0.5 text-[0.66rem] leading-relaxed text-muted-foreground">
                Bersihkan transaksi uji dan kembalikan stok ke stok awal.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setResetOpen(true)}
            >
              Reset
            </Button>
          </div>
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start gap-2.5">
          <Info size={17} className="mt-0.5 shrink-0 text-brand-deep" />
          <div className="text-[0.68rem] leading-relaxed text-muted-foreground">
            <p className="font-bold text-foreground">Tentang aplikasi</p>
            <p className="mt-1">
              Data toko disimpan di server dan tersinkron antarperangkat. Perangkat
              lain melihat perubahan saat halaman kembali aktif atau paling lambat
              30 detik. Pencatatan tetap membutuhkan koneksi internet; perubahan
              tidak disimpan saat offline.
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-cream-muted px-2.5 py-1 font-semibold text-cocoa">
              <ShieldCheck size={13} />
              Online · data tersinkron · Dapoer Ajung v1
            </p>
          </div>
        </div>
      </section>

      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={handleLogout}
        className="w-full justify-center border-brick/25 text-brick hover:bg-brick-soft"
      >
        <SignOut size={17} />
        Keluar dari akun
      </Button>

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-gold-soft text-[#7c5a12]">
              <ArrowClockwise size={22} weight="bold" />
            </span>
            <AlertDialogTitle>Reset semua data demo?</AlertDialogTitle>
            <AlertDialogDescription>
              Penjualan, pesanan, biaya, dan riwayat stok akan dibersihkan, lalu
              stok dikembalikan ke stok awal. Produk, kategori, dan komposisi paket
              tidak diubah. Tindakan ini tidak bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetDemo.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleReset()}
              disabled={resetDemo.isPending}
            >
              {resetDemo.isPending ? (
                <CircleNotch size={16} className="animate-spin" />
              ) : (
                <ArrowClockwise size={16} />
              )}
              Ya, reset
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
