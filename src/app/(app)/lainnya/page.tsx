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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { formatDateLong, initials } from "@/lib/format";
import type { AuditLogItem } from "@/lib/types";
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

const peranLabel: Record<string, string> = {
  owner: "Pemilik",
  admin: "Admin dapur",
  kasir: "Kasir",
};

const entitasLabel: Record<string, string> = {
  products: "Produk",
  categories: "Kategori",
  product_components: "Komponen paket",
  bahan_baku: "Bahan baku",
  resep_produk: "Resep",
  produk_biaya: "Biaya produk",
  pengaturan_toko: "Pengaturan toko",
  produksi_harian: "Produksi harian",
  pembelian_bahan: "Pembelian bahan",
  kanal_penjualan: "Kanal",
  produk_harga_kanal: "Harga kanal",
  sales: "Penjualan",
  orders: "Pesanan",
  expenses: "Biaya",
  store_members: "Anggota tim",
  stores: "Toko",
};

const opLabel: Record<string, string> = {
  insert: "ditambahkan",
  update: "diubah",
  delete: "dihapus",
};

function nilaiAudit(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") {
    const text = JSON.stringify(value);
    return text.length > 48 ? `${text.slice(0, 48)}…` : text;
  }
  return String(value);
}

function auditTitle(aksi: string): string {
  if (aksi === "reset_demo") return "Reset data demo";
  const [entitas, op] = aksi.split(".");
  return `${entitasLabel[entitas] ?? entitas} ${opLabel[op] ?? op ?? ""}`.trim();
}

function auditDetail(item: AuditLogItem): string {
  const detail = item.detail ?? {};
  const op = typeof detail.op === "string" ? detail.op : "";

  if (op === "update") {
    const perubahan = (detail.perubahan ?? {}) as Record<
      string,
      { dari?: unknown; ke?: unknown }
    >;
    return Object.entries(perubahan)
      .map(([key, value]) => `${key}: ${nilaiAudit(value?.dari)} → ${nilaiAudit(value?.ke)}`)
      .join(" · ");
  }

  const data = (detail.data ?? {}) as Record<string, unknown>;
  const nama = data.nama ?? data.name ?? data.email;
  if (typeof nama === "string" && nama) return nama;
  if (typeof data.total === "number") {
    return `Total Rp ${data.total.toLocaleString("id-ID")}`;
  }
  if (typeof data.code === "string") return data.code;
  return "";
}

export default function LainnyaPage() {
  const router = useRouter();
  const session = useSession();
  const { data, isLoading, isError, refetch } = useStore();
  const offline = useOfflineMode();
  const resetDemo = useResetDemo();
  const clearCart = useCartStore((state) => state.clear);

  const [resetOpen, setResetOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteNama, setInviteNama] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [invitePeran, setInvitePeran] = useState("kasir");
  const [anggotaBusy, setAnggotaBusy] = useState(false);

  const callAnggota = async (payload: Record<string, string>) => {
    const res = await fetch("/api/anggota", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
    } | null;
    if (!res.ok || !body?.ok) {
      throw new Error(body?.message ?? "Permintaan gagal.");
    }
    await refetch();
  };

  const handleUndang = async () => {
    setAnggotaBusy(true);
    try {
      await callAnggota({
        aksi: "undang",
        email: inviteEmail,
        nama: inviteNama,
        password: invitePassword,
        peran: invitePeran,
      });
      toast.success("Anggota ditambahkan", {
        description: `${inviteEmail} bergabung sebagai ${peranLabel[invitePeran] ?? invitePeran}.`,
      });
      setInviteEmail("");
      setInviteNama("");
      setInvitePassword("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menambahkan anggota.");
    } finally {
      setAnggotaBusy(false);
    }
  };

  const handlePeran = async (userId: string, peran: string) => {
    setAnggotaBusy(true);
    try {
      await callAnggota({ aksi: "peran", userId, peran });
      toast.success("Peran diubah");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengubah peran.");
    } finally {
      setAnggotaBusy(false);
    }
  };

  const handleHapusAnggota = async (userId: string) => {
    setAnggotaBusy(true);
    try {
      await callAnggota({ aksi: "hapus", userId });
      toast.success("Anggota dihapus");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus anggota.");
    } finally {
      setAnggotaBusy(false);
    }
  };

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

  const pelakuLabel = (userId: string | null) => {
    if (!userId) return "sistem";
    const member = data.anggotaToko.find((item) => item.userId === userId);
    return member ? member.nama || member.email : "sistem";
  };

  const visibleLinks = manageLinks.filter(
    (item) => !(data.peranSaya === "kasir" && item.href === "/dapur")
  );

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
              <p className="mt-1 text-[0.8125rem] text-cream/60">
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
            <p className="truncate text-[0.8125rem] text-muted-foreground">
              {session.email}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[0.75rem] font-bold text-brand-deep">
            <Storefront size={12} />
            {data.storeName}
          </span>
        </div>
      </section>

      <section>
        <p className="mb-2 px-1 text-[0.75rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          Kelola toko
        </p>
        <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card">
          {visibleLinks.map((item) => (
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
                <p className="mt-0.5 truncate text-[0.8125rem] text-muted-foreground">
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
          <p className="mb-2 px-1 text-[0.75rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
            Alat demo
          </p>
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex items-start gap-3 px-4 py-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brick-soft text-brick">
              <WifiSlash size={19} weight="duotone" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-foreground">Mode offline</p>
              <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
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
              <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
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

      <section>
        <p className="mb-2 px-1 text-[0.75rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          Tim toko
        </p>
        <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card">
          {data.anggotaToko.map((member) => {
            const isSelf = member.email === session.email;
            const canManage =
              data.peranSaya === "owner" && member.role !== "owner" && !isSelf;
            return (
              <div key={member.userId} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-extrabold text-brand-deep">
                  {initials(member.nama || member.email)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-foreground">
                    {member.nama || member.email}
                    {isSelf ? " (Anda)" : ""}
                  </p>
                  <p className="truncate text-[0.8125rem] text-muted-foreground">
                    {member.email} · sejak {formatDateLong(member.createdAt)}
                  </p>
                </div>
                {canManage ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <select
                      value={member.role}
                      disabled={anggotaBusy}
                      onChange={(event) =>
                        void handlePeran(member.userId, event.target.value)
                      }
                      className="h-9 rounded-lg border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                      aria-label={`Peran ${member.nama || member.email}`}
                    >
                      <option value="admin">Admin dapur</option>
                      <option value="kasir">Kasir</option>
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={anggotaBusy}
                      onClick={() => void handleHapusAnggota(member.userId)}
                      className="border-brick/30 text-brick"
                    >
                      Hapus
                    </Button>
                  </div>
                ) : (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-brand-soft px-2.5 py-1 text-[0.75rem] font-bold text-brand-deep">
                    {peranLabel[member.role] ?? member.role}
                  </span>
                )}
              </div>
            );
          })}

          {data.peranSaya === "owner" ? (
            <div className="flex flex-col gap-2.5 px-4 py-4">
              <p className="text-xs font-bold text-foreground">Undang anggota</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="invite-email">Email</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    value={inviteEmail}
                    onChange={(event) => setInviteEmail(event.target.value)}
                    placeholder="nama@email.com"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="invite-nama">Nama</Label>
                  <Input
                    id="invite-nama"
                    value={inviteNama}
                    onChange={(event) => setInviteNama(event.target.value)}
                    placeholder="Nama anggota"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="invite-password">Kata sandi sementara</Label>
                  <Input
                    id="invite-password"
                    type="password"
                    value={invitePassword}
                    onChange={(event) => setInvitePassword(event.target.value)}
                    placeholder="Minimal 8 karakter"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="invite-peran">Peran</Label>
                  <select
                    id="invite-peran"
                    value={invitePeran}
                    onChange={(event) => setInvitePeran(event.target.value)}
                    className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                  >
                    <option value="admin">Admin dapur</option>
                    <option value="kasir">Kasir</option>
                  </select>
                </div>
              </div>
              <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
                Admin dapur boleh mengelola bahan, resep, harga, dan produksi.
                Kasir hanya penjualan, pesanan, dan biaya. Hanya pemilik yang
                dapat mengelola tim dan me-reset data demo.
              </p>
              <Button
                type="button"
                size="sm"
                className="self-start"
                disabled={anggotaBusy}
                onClick={() => void handleUndang()}
              >
                Undang anggota
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <section>
        <p className="mb-2 px-1 text-[0.75rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          Log audit
        </p>
        <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card">
          {data.auditLog.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted-foreground">
              Belum ada perubahan tercatat. Perubahan produk, harga, stok, dan
              penjualan akan muncul di sini.
            </p>
          ) : (
            data.auditLog.slice(0, 30).map((item) => (
              <div key={item.id} className="flex items-start gap-3 px-4 py-3">
                <span
                  className={
                    item.sumber === "telegram"
                      ? "flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[#7c5a12]"
                      : "flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep"
                  }
                >
                  {item.sumber === "telegram" ? (
                    <Receipt size={16} weight="duotone" />
                  ) : (
                    <ShieldCheck size={16} weight="duotone" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-foreground">
                    {auditTitle(item.aksi)}
                  </p>
                  {auditDetail(item) ? (
                    <p className="mt-0.5 truncate text-[0.8125rem] text-muted-foreground">
                      {auditDetail(item)}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-[0.75rem] text-muted-foreground">
                    {formatDateLong(item.createdAt)} · oleh {pelakuLabel(item.userId)} ·{" "}
                    {item.sumber === "telegram" ? "Telegram" : "web"}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
        <p className="mt-1.5 px-1 text-[0.75rem] text-muted-foreground">
          Menampilkan 100 perubahan terakhir yang tercatat di server.
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start gap-2.5">
          <Info size={17} className="mt-0.5 shrink-0 text-brand-deep" />
          <div className="text-[0.8125rem] leading-relaxed text-muted-foreground">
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
