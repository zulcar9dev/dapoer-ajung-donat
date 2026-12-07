"use client";

import { useMemo, useState } from "react";
import {
  CircleNotch,
  CookingPot,
  Coins,
  Flask,
  Grains,
  PencilSimple,
  Plus,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CurrencyInput } from "@/components/shared/currency-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  showApiError,
  useDeleteBahanBaku,
  useDeleteResepProduk,
  useSaveProduksiHarian,
  useSaveResepProduk,
  useStore,
  useUpsertBahanBaku,
} from "@/lib/hooks";
import { dayKey, formatDateLong, formatRupiah } from "@/lib/format";
import type { BahanBaku, Product as Produk, ResepItem, StoreData } from "@/lib/types";

function parseQty(value: string) {
  const parsed = Number(value.trim().replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatQty(value: number) {
  return String(Math.round(value * 1000) / 1000).replace(".", ",");
}

function satuanLabel(satuan: string) {
  return satuan === "pcs" ? "pcs" : satuan;
}

export default function DapurPage() {
  const { data, isLoading, isError, refetch } = useStore();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-11 w-full max-w-sm rounded-xl" />
        <div className="grid gap-2.5 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Kelola" title="Dapur" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Data dapur belum bisa dimuat</p>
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
        eyebrow="Kelola"
        title="Dapur"
        description="Bahan baku, resep, dan produksi harian. HPP per pcs dihitung otomatis dari resep."
      />

      <Tabs defaultValue="bahan">
        <TabsList className="w-full max-w-md">
          <TabsTrigger value="bahan">Bahan baku</TabsTrigger>
          <TabsTrigger value="resep">Resep &amp; HPP</TabsTrigger>
          <TabsTrigger value="produksi">Produksi</TabsTrigger>
        </TabsList>

        <TabsContent value="bahan" className="mt-4">
          <BahanBakuTab store={data} />
        </TabsContent>
        <TabsContent value="resep" className="mt-4">
          <ResepTab store={data} />
        </TabsContent>
        <TabsContent value="produksi" className="mt-4">
          <ProduksiTab store={data} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 1: Bahan baku                                                   */
/* ------------------------------------------------------------------ */

function BahanBakuTab({ store }: { store: StoreData }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BahanBaku | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BahanBaku | null>(null);
  const deleteBahan = useDeleteBahanBaku();

  const totalNilai = store.bahanBaku.reduce(
    (sum, item) => sum + item.stokTersedia * item.hargaPokokPerSatuan,
    0
  );
  const stokKosong = store.bahanBaku.filter((item) => item.stokTersedia <= 0).length;
  const hargaKosong = store.bahanBaku.filter(
    (item) => item.hargaPokokPerSatuan <= 0
  ).length;

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (item: BahanBaku) => {
    setEditing(item);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteBahan.mutateAsync(deleteTarget.id);
      toast.success("Bahan baku dihapus", {
        description: `${deleteTarget.name} juga dilepas dari resep yang memakainya.`,
      });
      setDeleteTarget(null);
    } catch (error) {
      showApiError(error);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatCard
          icon={<Grains size={18} weight="duotone" />}
          label="Jenis bahan"
          value={String(store.bahanBaku.length)}
        />
        <StatCard
          icon={<Coins size={18} weight="duotone" />}
          label="Nilai stok"
          value={formatRupiah(totalNilai)}
        />
        <StatCard
          icon={<WarningCircle size={18} weight="duotone" />}
          label="Perlu dicek"
          value={`${stokKosong + hargaKosong} bahan`}
          hint={
            stokKosong + hargaKosong > 0
              ? [stokKosong > 0 ? `${stokKosong} stok kosong` : "", hargaKosong > 0 ? `${hargaKosong} harga 0` : ""]
                  .filter(Boolean)
                  .join(" · ")
              : undefined
          }
        />
      </div>

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <header className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div>
            <h2 className="text-sm font-extrabold text-foreground">Daftar bahan baku</h2>
            <p className="text-[0.68rem] text-muted-foreground">
              Harga pokok dan stok diperbarui otomatis dari struk Telegram.
            </p>
          </div>
          <Button type="button" size="sm" onClick={openNew}>
            <Plus size={14} weight="bold" />
            Tambah
          </Button>
        </header>

        {store.bahanBaku.length === 0 ? (
          <EmptyState
            icon={CookingPot}
            title="Belum ada bahan baku"
            description="Bahan baku otomatis dibuat saat Anda mengonfirmasi struk di bot Telegram, atau tambahkan manual di sini."
            action={
              <Button type="button" size="sm" onClick={openNew}>
                <Plus size={14} weight="bold" />
                Tambah bahan
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border/60">
            {store.bahanBaku.map((item) => {
              const rendah = item.hargaPokokPerSatuan <= 0;
              const kosong = item.stokTersedia <= 0;

              return (
                <div key={item.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
                    <Flask size={17} weight="duotone" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-foreground">
                        {item.name}
                      </p>
                      {rendah ? (
                        <Badge variant="destructive" className="h-4 px-1.5 text-[0.6rem]">
                          harga 0
                        </Badge>
                      ) : null}
                      {kosong ? (
                        <Badge variant="outline" className="h-4 px-1.5 text-[0.6rem]">
                          stok kosong
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-[0.62rem] text-muted-foreground">
                      {formatRupiah(item.hargaPokokPerSatuan)} / {satuanLabel(item.satuan)} · stok{" "}
                      {formatQty(item.stokTersedia)} {satuanLabel(item.satuan)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openEdit(item)}
                      aria-label={`Ubah bahan ${item.name}`}
                    >
                      <PencilSimple size={14} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDeleteTarget(item)}
                      className="text-muted-foreground hover:bg-brick-soft hover:text-brick"
                      aria-label={`Hapus bahan ${item.name}`}
                    >
                      <Trash size={14} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          {formOpen ? (
            <BahanForm
              key={editing?.id ?? "new"}
              bahan={editing}
              onCancel={() => setFormOpen(false)}
              onSaved={() => setFormOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Hapus bahan baku ini?"
        description={
          deleteTarget
            ? `${deleteTarget.name} akan dihapus dari master bahan baku dan resep yang memakainya. Riwayat pembelian tetap tersimpan.`
            : ""
        }
        pending={deleteBahan.isPending}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

function BahanForm({
  bahan,
  onCancel,
  onSaved,
}: {
  bahan: BahanBaku | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveBahan = useUpsertBahanBaku();
  const [name, setName] = useState(bahan?.name ?? "");
  const [satuan, setSatuan] = useState(bahan?.satuan ?? "kg");
  const [harga, setHarga] = useState(bahan?.hargaPokokPerSatuan ?? 0);
  const [stok, setStok] = useState(
    bahan ? formatQty(bahan.stokTersedia) : "0"
  );
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);

    if (name.trim().length < 2) {
      setError("Nama bahan minimal 2 karakter.");
      return;
    }
    if (harga < 0) {
      setError("Harga pokok tidak boleh negatif.");
      return;
    }
    if (parseQty(stok) < 0) {
      setError("Stok tidak boleh negatif.");
      return;
    }

    try {
      await saveBahan.mutateAsync({
        id: bahan?.id,
        name: name.trim(),
        satuan: satuan.trim() || "pcs",
        hargaPokokPerSatuan: harga,
        stokTersedia: parseQty(stok),
      });
      toast.success(bahan ? "Bahan baku diperbarui" : "Bahan baku ditambahkan");
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{bahan ? "Ubah bahan baku" : "Tambah bahan baku"}</DialogTitle>
        <DialogDescription>
          Satuan dipakai untuk resep. Gunakan kg/liter/pcs agar konversi dari struk
          berjalan otomatis.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="bahan-name">Nama bahan</Label>
          <Input
            id="bahan-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Tepung terigu"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-satuan">Satuan</Label>
            <Input
              id="bahan-satuan"
              value={satuan}
              onChange={(event) => setSatuan(event.target.value)}
              placeholder="kg / liter / pcs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-stok">Stok tersedia</Label>
            <Input
              id="bahan-stok"
              value={stok}
              onChange={(event) => setStok(event.target.value)}
              inputMode="decimal"
              placeholder="0"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="bahan-harga">Harga pokok per satuan</Label>
          <CurrencyInput id="bahan-harga" value={harga} onValueChange={setHarga} />
        </div>

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saveBahan.isPending}>
          Batal
        </Button>
        <Button type="button" onClick={() => void handleSave()} disabled={saveBahan.isPending}>
          {saveBahan.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Simpan
        </Button>
      </DialogFooter>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 2: Resep & HPP                                                  */
/* ------------------------------------------------------------------ */

function ResepTab({ store }: { store: StoreData }) {
  const singles = store.products.filter((product) => product.type === "single");
  const pilihan = singles.length > 0 ? singles : store.products;

  const [produkId, setProdukId] = useState<string>(pilihan[0]?.id ?? "");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ResepItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResepItem | null>(null);
  const deleteResep = useDeleteResepProduk();

  const produk = store.products.find((item) => item.id === produkId) ?? null;
  const rows = store.resep.filter((item) => item.produkId === produkId);
  const bahanById = useMemo(() => {
    const map = new Map<string, BahanBaku>();
    for (const item of store.bahanBaku) map.set(item.id, item);
    return map;
  }, [store.bahanBaku]);

  const rincian = rows
    .map((row) => {
      const bahan = bahanById.get(row.bahanBakuId);
      return {
        row,
        bahan,
        subtotal: bahan ? Math.round(row.qtyPerPcs * bahan.hargaPokokPerSatuan) : 0,
      };
    })
    .sort((a, b) => (a.bahan?.name ?? "").localeCompare(b.bahan?.name ?? ""));

  const hppPerPcs = rincian.reduce((sum, item) => sum + item.subtotal, 0);
  const hargaJual = produk?.price ?? 0;
  const margin = hargaJual - hppPerPcs;
  const marginPersen = hargaJual > 0 ? Math.round((margin / hargaJual) * 100) : 0;

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (row: ResepItem) => {
    setEditing(row);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteResep.mutateAsync(deleteTarget.id);
      toast.success("Baris resep dihapus");
      setDeleteTarget(null);
    } catch (error) {
      showApiError(error);
    }
  };

  if (pilihan.length === 0) {
    return (
      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <EmptyState
          icon={CookingPot}
          title="Belum ada produk satuan"
          description="Tambahkan produk satuan terlebih dahulu di menu Produk, lalu isi resepnya di sini."
        />
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl border border-border bg-card p-4 shadow-soft">
        <div className="flex flex-col gap-1.5 sm:max-w-sm">
          <Label htmlFor="resep-produk">Pilih produk</Label>
          <select
            id="resep-produk"
            value={produkId}
            onChange={(event) => setProdukId(event.target.value)}
            className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          >
            {pilihan.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.unit})
              </option>
            ))}
          </select>
          <p className="text-[0.68rem] text-muted-foreground">
            HPP dihitung dari qty bahan per pcs dikali harga pokok bahan saat ini.
          </p>
        </div>
      </section>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatCard
          icon={<Coins size={18} weight="duotone" />}
          label="HPP per pcs"
          value={formatRupiah(hppPerPcs)}
        />
        <StatCard
          icon={<CookingPot size={18} weight="duotone" />}
          label="Harga jual"
          value={formatRupiah(hargaJual)}
        />
        <StatCard
          icon={<Grains size={18} weight="duotone" />}
          label="Margin per pcs"
          value={formatRupiah(margin)}
          hint={hargaJual > 0 ? `${marginPersen}% dari harga jual` : "Harga jual belum diisi"}
          tone={margin < 0 ? "brick" : undefined}
        />
      </div>

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <header className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div>
            <h2 className="text-sm font-extrabold text-foreground">Komposisi resep</h2>
            <p className="text-[0.68rem] text-muted-foreground">
              {rows.length > 0
                ? `${rows.length} bahan untuk ${produk?.name ?? "produk ini"}`
                : "Belum ada bahan pada resep produk ini"}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={openNew}
            disabled={store.bahanBaku.length === 0}
          >
            <Plus size={14} weight="bold" />
            Tambah bahan
          </Button>
        </header>

        {store.bahanBaku.length === 0 ? (
          <EmptyState
            icon={Flask}
            title="Bahan baku masih kosong"
            description="Konfirmasi struk di bot Telegram atau tambahkan bahan baku manual, lalu susun resep di sini."
          />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CookingPot}
            title="Resep belum diisi"
            description="Tambahkan bahan dan qty per pcs agar HPP produk ini bisa dihitung."
            action={
              <Button type="button" size="sm" onClick={openNew}>
                <Plus size={14} weight="bold" />
                Tambah bahan
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border/60">
            {rincian.map(({ row, bahan, subtotal }) => (
              <div key={row.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa">
                  <Grains size={17} weight="duotone" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">
                    {bahan?.name ?? "Bahan sudah dihapus"}
                  </p>
                  <p className="text-[0.62rem] text-muted-foreground">
                    {formatQty(row.qtyPerPcs)} {satuanLabel(bahan?.satuan ?? "pcs")} / pcs
                    {bahan
                      ? ` · ${formatRupiah(bahan.hargaPokokPerSatuan)} per ${satuanLabel(
                          bahan.satuan
                        )}`
                      : ""}
                  </p>
                </div>
                <p className="money shrink-0 text-sm font-extrabold text-foreground">
                  {formatRupiah(subtotal)}
                </p>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => openEdit(row)}
                    aria-label={`Ubah resep ${bahan?.name ?? ""}`}
                    disabled={!bahan}
                  >
                    <PencilSimple size={14} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDeleteTarget(row)}
                    className="text-muted-foreground hover:bg-brick-soft hover:text-brick"
                    aria-label={`Hapus resep ${bahan?.name ?? ""}`}
                  >
                    <Trash size={14} />
                  </Button>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 bg-cream-muted/40 px-4 py-3">
              <p className="text-xs font-bold text-foreground">Total HPP per pcs</p>
              <p className="money text-sm font-extrabold text-brand-deep">
                {formatRupiah(hppPerPcs)}
              </p>
            </div>
          </div>
        )}
      </section>

      {hppPerPcs === 0 && rows.length > 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-gold/40 bg-gold-soft px-3.5 py-2.5 text-xs text-[#7c5a12]">
          <WarningCircle size={15} className="mt-0.5 shrink-0" weight="bold" />
          <p>
            HPP masih Rp 0. Periksa harga pokok bahan baku — bahan dari struk lama
            mungkin belum punya harga.
          </p>
        </div>
      ) : null}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          {formOpen ? (
            <ResepForm
              key={editing?.id ?? `new-${produkId}`}
              produkId={produkId}
              resep={editing}
              store={store}
              onCancel={() => setFormOpen(false)}
              onSaved={() => setFormOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Hapus bahan dari resep?"
        description={
          deleteTarget
            ? `${bahanById.get(deleteTarget.bahanBakuId)?.name ?? "Bahan"} akan dihapus dari resep ${
                produk?.name ?? "produk ini"
              }.`
            : ""
        }
        pending={deleteResep.isPending}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

function ResepForm({
  produkId,
  resep,
  store,
  onCancel,
  onSaved,
}: {
  produkId: string;
  resep: ResepItem | null;
  store: StoreData;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveResep = useSaveResepProduk();
  const [bahanBakuId, setBahanBakuId] = useState(
    resep?.bahanBakuId ?? store.bahanBaku[0]?.id ?? ""
  );
  const [qty, setQty] = useState(resep ? formatQty(resep.qtyPerPcs) : "1");
  const [error, setError] = useState<string | null>(null);

  const bahan = store.bahanBaku.find((item) => item.id === bahanBakuId) ?? null;

  const handleSave = async () => {
    setError(null);

    if (!bahanBakuId) {
      setError("Pilih bahan baku terlebih dahulu.");
      return;
    }
    if (parseQty(qty) <= 0) {
      setError("Qty per pcs harus lebih dari nol.");
      return;
    }

    try {
      await saveResep.mutateAsync({
        produkId,
        bahanBakuId,
        qtyPerPcs: parseQty(qty),
      });
      toast.success(resep ? "Resep diperbarui" : "Bahan ditambahkan ke resep", {
        description: `${store.bahanBaku.find((item) => item.id === bahanBakuId)?.name ?? "Bahan"} · ${qty} ${
          bahan?.satuan ?? ""
        } per pcs`,
      });
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{resep ? "Ubah qty resep" : "Tambah bahan ke resep"}</DialogTitle>
        <DialogDescription>
          Masukkan kebutuhan bahan untuk satu pcs produk.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="resep-bahan">Bahan baku</Label>
          <select
            id="resep-bahan"
            value={bahanBakuId}
            onChange={(event) => setBahanBakuId(event.target.value)}
            disabled={Boolean(resep)}
            className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 md:text-sm"
          >
            {store.bahanBaku.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.satuan})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="resep-qty">
            Qty per pcs{bahan ? ` (${bahan.satuan})` : ""}
          </Label>
          <Input
            id="resep-qty"
            value={qty}
            onChange={(event) => setQty(event.target.value)}
            inputMode="decimal"
            placeholder="0"
            autoFocus
          />
          {bahan ? (
            <p className="text-[0.68rem] text-muted-foreground">
              Harga pokok {formatRupiah(bahan.hargaPokokPerSatuan)} / {bahan.satuan} ·{" "}
              {formatRupiah(
                Math.round(parseQty(qty) * bahan.hargaPokokPerSatuan)
              )}{" "}
              per pcs
            </p>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saveResep.isPending}>
          Batal
        </Button>
        <Button type="button" onClick={() => void handleSave()} disabled={saveResep.isPending}>
          {saveResep.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Simpan
        </Button>
      </DialogFooter>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 3: Produksi harian                                              */
/* ------------------------------------------------------------------ */

function ProduksiTab({ store }: { store: StoreData }) {
  const saveProduksi = useSaveProduksiHarian();
  const singles = store.products.filter((product) => product.type === "single");
  const pilihan = singles.length > 0 ? singles : store.products;
  const [produkId, setProdukId] = useState(pilihan[0]?.id ?? "");
  const [tanggal, setTanggal] = useState(dayKey(new Date()));
  const [jumlah, setJumlah] = useState("");
  const [catatan, setCatatan] = useState("");
  const [error, setError] = useState<string | null>(null);

  const hariIni = dayKey(new Date());
  const produksiHariIni = store.produksiHarian.filter(
    (item) => dayKey(item.tanggal) === hariIni
  );
  const totalHppHariIni = produksiHariIni.reduce((sum, item) => sum + item.totalHpp, 0);
  const produkById = useMemo(() => {
    const map = new Map<string, Produk>();
    for (const item of store.products) map.set(item.id, item);
    return map;
  }, [store.products]);

  const riwayat = [...store.produksiHarian].sort((a, b) =>
    a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0
  );

  const handleSave = async () => {
    setError(null);

    if (!produkId) {
      setError("Pilih produk terlebih dahulu.");
      return;
    }
    if (!tanggal) {
      setError("Tanggal produksi wajib diisi.");
      return;
    }
    if (tanggal > hariIni) {
      setError("Tanggal produksi tidak boleh melewati hari ini.");
      return;
    }
    const hasil = Math.floor(parseQty(jumlah));
    if (hasil <= 0) {
      setError("Jumlah hasil harus lebih dari nol.");
      return;
    }

    try {
      const result = await saveProduksi.mutateAsync({
        produkId,
        tanggal,
        jumlahHasil: hasil,
        catatan: catatan.trim() || undefined,
      });

      toast.success("Produksi dicatat", {
        description: `${hasil} pcs · HPP ${formatRupiah(result.totalHpp)} (${formatRupiah(
          result.hppPerPcs
        )} / pcs)`,
      });

      for (const warning of result.warnings.slice(0, 3)) {
        toast.warning(warning.nama, { description: warning.pesan });
      }

      setJumlah("");
      setCatatan("");
    } catch (err) {
      showApiError(err);
    }
  };

  if (pilihan.length === 0) {
    return (
      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <EmptyState
          icon={CookingPot}
          title="Belum ada produk satuan"
          description="Tambahkan produk satuan terlebih dahulu di menu Produk."
        />
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatCard
          icon={<CookingPot size={18} weight="duotone" />}
          label="Produksi hari ini"
          value={`${produksiHariIni.reduce((sum, item) => sum + item.jumlahHasil, 0)} pcs`}
          hint={`${produksiHariIni.length} catatan`}
        />
        <StatCard
          icon={<Coins size={18} weight="duotone" />}
          label="HPP hari ini"
          value={formatRupiah(totalHppHariIni)}
        />
        <StatCard
          icon={<Grains size={18} weight="duotone" />}
          label="Riwayat"
          value={`${store.produksiHarian.length} catatan`}
          hint="90 hari terakhir"
        />
      </div>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-soft">
        <h2 className="text-sm font-extrabold text-foreground">Catat produksi</h2>
        <p className="text-[0.68rem] text-muted-foreground">
          Stok bahan baku otomatis berkurang sesuai resep dan jumlah hasil.
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="produksi-tanggal">Tanggal</Label>
            <Input
              id="produksi-tanggal"
              type="date"
              value={tanggal}
              max={hariIni}
              onChange={(event) => setTanggal(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="produksi-produk">Produk</Label>
            <select
              id="produksi-produk"
              value={produkId}
              onChange={(event) => setProdukId(event.target.value)}
              className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            >
              {pilihan.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="produksi-jumlah">Jumlah hasil (pcs)</Label>
            <Input
              id="produksi-jumlah"
              value={jumlah}
              onChange={(event) => setJumlah(event.target.value)}
              inputMode="numeric"
              placeholder="0"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="produksi-catatan">Catatan (opsional)</Label>
            <Input
              id="produksi-catatan"
              value={catatan}
              onChange={(event) => setCatatan(event.target.value)}
              placeholder="Contoh: pesanan Bu Rina"
            />
          </div>
        </div>

        {error ? (
          <p className="mt-3 rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}

        <div className="mt-3 flex justify-end">
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={saveProduksi.isPending}
          >
            {saveProduksi.isPending ? (
              <CircleNotch size={16} className="animate-spin" />
            ) : (
              <Plus size={16} weight="bold" />
            )}
            Simpan produksi
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <header className="border-b border-border/60 px-4 py-3">
          <h2 className="text-sm font-extrabold text-foreground">Riwayat produksi</h2>
          <p className="text-[0.68rem] text-muted-foreground">
            HPP disimpan saat produksi dicatat, jadi tidak berubah ketika harga bahan naik.
          </p>
        </header>

        {riwayat.length === 0 ? (
          <EmptyState
            icon={CookingPot}
            title="Belum ada produksi"
            description="Catat hasil produksi harian untuk menghitung total HPP."
          />
        ) : (
          <div className="divide-y divide-border/60">
            {riwayat.map((item) => {
              const produk = produkById.get(item.produkId);
              return (
                <div key={item.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[#7c5a12]">
                    <CookingPot size={17} weight="duotone" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-foreground">
                      {produk?.name ?? "Produk"}
                    </p>
                    <p className="text-[0.62rem] text-muted-foreground">
                      {formatDateLong(item.tanggal)} · {item.jumlahHasil} pcs ·{" "}
                      {formatRupiah(item.hppPerPcs)} / pcs
                      {item.catatan ? ` · ${item.catatan}` : ""}
                    </p>
                  </div>
                  <p className="money shrink-0 text-sm font-extrabold text-foreground">
                    {formatRupiah(item.totalHpp)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Komponen kecil                                                      */
/* ------------------------------------------------------------------ */

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  tone?: "brick";
}) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3 shadow-soft">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span
          className={
            tone === "brick"
              ? "flex size-7 items-center justify-center rounded-lg bg-brick-soft text-brick"
              : "flex size-7 items-center justify-center rounded-lg bg-brand-soft text-brand-deep"
          }
        >
          {icon}
        </span>
        <span className="text-[0.62rem] font-bold tracking-[0.12em] uppercase">
          {label}
        </span>
      </div>
      <p className="money mt-1.5 text-lg font-extrabold text-foreground">{value}</p>
      {hint ? <p className="text-[0.62rem] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  pending: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-brick-soft text-brick">
            <Trash size={20} weight="bold" />
          </span>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Batal</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={pending}
            className="bg-brick text-cream hover:bg-brick/90"
          >
            {pending ? (
              <CircleNotch size={16} className="animate-spin" />
            ) : (
              <Trash size={16} />
            )}
            Ya, hapus
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
