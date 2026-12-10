"use client";

import { useMemo, useState } from "react";
import {
  ArrowsDownUp,
  Calculator,
  ChartLineUp,
  CircleNotch,
  CookingPot,
  Coins,
  DownloadSimple,
  Flask,
  Grains,
  PencilSimple,
  Plus,
  SlidersHorizontal,
  Trash,
  UploadSimple,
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
  useKoreksiStokBahan,
  useSavePengaturanToko,
  useSaveProdukBiaya,
  useDeleteKanalPenjualan,
  useDeleteProdukHargaKanal,
  useSaveProduksiHarian,
  useSaveProdukHargaKanal,
  useSaveModeResepProduk,
  useSaveResepProduk,
  useStore,
  useTerapkanHargaProduk,
  useUpsertBahanBaku,
  useUpsertKanalPenjualan,
} from "@/lib/hooks";
import { dayKey, formatDateLong, formatRupiah } from "@/lib/format";
import {
  buildCsv,
  csvNumber,
  downloadCsv,
  parseAktif,
  parseCsvText,
  pickField,
} from "@/lib/csv";
import type {
  BahanBaku,
  HargaKanalItem,
  KanalPenjualan,
  MarginItem,
  Product as Produk,
  ProdukBiaya,
  ResepItem,
  StoreData,
} from "@/lib/types";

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
        <TabsList className="w-full max-w-xl">
          <TabsTrigger value="bahan">Bahan baku</TabsTrigger>
          <TabsTrigger value="resep">Resep &amp; HPP</TabsTrigger>
          <TabsTrigger value="produksi">Produksi</TabsTrigger>
          <TabsTrigger value="harga">Harga &amp; Margin</TabsTrigger>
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
        <TabsContent value="harga" className="mt-4">
          <HargaMarginTab store={data} />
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
  const [koreksiTarget, setKoreksiTarget] = useState<BahanBaku | null>(null);
  const [importOpen, setImportOpen] = useState(false);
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
            <p className="text-[0.8125rem] text-muted-foreground">
              Harga pokok dan stok diperbarui otomatis dari struk Telegram.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <UploadSimple size={14} />
              Impor CSV
            </Button>
            <Button type="button" size="sm" onClick={openNew}>
              <Plus size={14} weight="bold" />
              Tambah
            </Button>
          </div>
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
                        <Badge variant="destructive" className="h-4 px-1.5 text-[0.75rem]">
                          harga 0
                        </Badge>
                      ) : null}
                      {kosong ? (
                        <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                          stok kosong
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-[0.75rem] text-muted-foreground">
                      {formatRupiah(item.hargaPokokPerSatuan)} / {satuanLabel(item.satuan)} · stok{" "}
                      {formatQty(item.stokTersedia)} {satuanLabel(item.satuan)}
                      {item.isiKemasan > 1
                        ? ` · 1 ${item.satuanBeli || "kemasan"} = ${formatQty(item.isiKemasan)} ${item.satuan}`
                        : ""}
                    </p>
                    {item.stokMinimum > 0 &&
                    item.stokTersedia <= item.stokMinimum ? (
                      <p className="text-[0.75rem] font-semibold text-brick">
                        Di bawah stok minimum ({formatQty(item.stokMinimum)}{" "}
                        {satuanLabel(item.satuan)})
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setKoreksiTarget(item)}
                      aria-label={`Koreksi stok ${item.name}`}
                    >
                      <ArrowsDownUp size={14} />
                    </Button>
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

      <Dialog
        open={Boolean(koreksiTarget)}
        onOpenChange={(open) => {
          if (!open) setKoreksiTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {koreksiTarget ? (
            <KoreksiStokForm
              bahan={koreksiTarget}
              store={store}
              onCancel={() => setKoreksiTarget(null)}
              onSaved={() => setKoreksiTarget(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-lg">
          {importOpen ? (
            <ImporBahanCsvForm store={store} onClose={() => setImportOpen(false)} />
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

type BarisImporBahan = {
  nama: string;
  kategori: string;
  satuan: string;
  satuanBeli: string;
  isiKemasan: number;
  hargaPokok: number;
  stok: number;
  stokMinimum: number;
  supplier: string;
  aktif: boolean;
  existingId: string | null;
  error: string | null;
};

function ImporBahanCsvForm({
  store,
  onClose,
}: {
  store: StoreData;
  onClose: () => void;
}) {
  const upsertBahan = useUpsertBahanBaku();
  const [baris, setBaris] = useState<BarisImporBahan[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [selesai, setSelesai] = useState<string | null>(null);

  const valid = (baris ?? []).filter((row) => !row.error);

  const handleFile = async (file: File | undefined) => {
    setParseError(null);
    setSelesai(null);
    setBaris(null);
    if (!file) return;
    setFileName(file.name);

    try {
      const parsed = parseCsvText(await file.text());
      if (!parsed.headers.includes("nama")) {
        setParseError("Kolom 'nama' tidak ditemukan. Unduh template untuk format yang benar.");
        return;
      }

      const existingByNama = new Map(
        store.bahanBaku.map((item) => [item.name.toLowerCase(), item.id])
      );

      const hasil: BarisImporBahan[] = parsed.rows.map((row) => {
        const nama = (pickField(row, ["nama"]) ?? "").trim();
        const hargaRaw = pickField(row, ["harga_pokok", "hargapokok", "harga"]);
        const isiRaw = pickField(row, ["isi_kemasan", "isikemasan"]);
        const stokRaw = pickField(row, ["stok", "stok_tersedia"]);
        const minRaw = pickField(row, ["stok_minimum", "stokminimum", "minimum"]);
        const harga = hargaRaw === undefined ? 0 : csvNumber(hargaRaw);
        const isi = isiRaw === undefined ? 1 : csvNumber(isiRaw);
        const stok = stokRaw === undefined ? 0 : csvNumber(stokRaw);
        const min = minRaw === undefined ? 0 : csvNumber(minRaw);

        let error: string | null = null;
        if (nama.length < 2) error = "Nama minimal 2 karakter.";
        else if (Number.isNaN(harga) || harga < 0) error = "Harga pokok tidak valid.";
        else if (Number.isNaN(isi) || isi <= 0) error = "Isi kemasan harus lebih dari nol.";
        else if (Number.isNaN(stok) || stok < 0) error = "Stok tidak valid.";
        else if (Number.isNaN(min) || min < 0) error = "Stok minimum tidak valid.";

        return {
          nama,
          kategori: (pickField(row, ["kategori"]) ?? "").trim(),
          satuan: (pickField(row, ["satuan"]) ?? "pcs").trim() || "pcs",
          satuanBeli: (pickField(row, ["satuan_beli", "satuanbeli"]) ?? "").trim(),
          isiKemasan: Number.isNaN(isi) ? 1 : isi,
          hargaPokok: Number.isNaN(harga) ? 0 : harga,
          stok: Number.isNaN(stok) ? 0 : stok,
          stokMinimum: Number.isNaN(min) ? 0 : min,
          supplier: (pickField(row, ["supplier"]) ?? "").trim(),
          aktif: parseAktif(pickField(row, ["aktif"])),
          existingId: existingByNama.get(nama.toLowerCase()) ?? null,
          error,
        };
      });

      if (hasil.length === 0) {
        setParseError("Tidak ada baris data pada file.");
        return;
      }
      setBaris(hasil);
    } catch {
      setParseError("File tidak bisa dibaca. Pastikan formatnya CSV teks.");
    }
  };

  const handleImport = async () => {
    if (!baris) return;
    const gagal: string[] = [];
    let sukses = 0;

    for (const [index, row] of baris.entries()) {
      if (row.error) continue;
      setProgress(`Mengimpor ${index + 1} dari ${baris.length}: ${row.nama}`);
      try {
        await upsertBahan.mutateAsync({
          id: row.existingId ?? undefined,
          name: row.nama,
          satuan: row.satuan,
          hargaPokokPerSatuan: Math.round(row.hargaPokok),
          stokTersedia: row.existingId ? undefined : row.stok,
          kategori: row.kategori,
          satuanBeli: row.satuanBeli,
          isiKemasan: row.isiKemasan,
          supplier: row.supplier,
          aktif: row.aktif,
          stokMinimum: row.stokMinimum,
        });
        sukses++;
      } catch (err) {
        gagal.push(`${row.nama}: ${err instanceof Error ? err.message : "gagal"}`);
      }
    }

    setProgress(null);
    setSelesai(
      `${sukses} baris berhasil${gagal.length > 0 ? `, ${gagal.length} gagal` : ""}.`
    );
    if (gagal.length === 0) {
      toast.success("Impor selesai", { description: `${sukses} bahan dimuat.` });
      onClose();
    } else {
      toast.warning("Impor selesai dengan gagal", {
        description: gagal.slice(0, 3).join(" · "),
      });
    }
  };

  const handleTemplate = () => {
    downloadCsv(
      "template-bahan.csv",
      buildCsv(
        ["nama", "kategori", "satuan", "satuan_beli", "isi_kemasan", "harga_pokok", "stok", "stok_minimum", "supplier", "aktif"],
        [
          ["Tepung terigu", "Tepung", "kg", "karung", 25, 12000, 50, 5, "Toko Berkah", "ya"],
          ["Gula pasir", "Gula", "kg", "pack", 5, 15000, 20, 2, "", "ya"],
        ]
      )
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Impor bahan dari CSV</DialogTitle>
        <DialogDescription>
          Pratinjau dulu sebelum disimpan. Bahan dengan nama sama akan
          diperbarui tanpa mengubah stok yang sudah ada.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="file"
            accept=".csv,text/csv"
            className="h-11 max-w-xs"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <Button type="button" variant="outline" size="sm" onClick={handleTemplate}>
            <DownloadSimple size={14} />
            Template
          </Button>
        </div>
        <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
          Kolom: nama, kategori, satuan, satuan_beli, isi_kemasan, harga_pokok,
          stok, stok_minimum, supplier, aktif. Pemisah titik koma atau koma;
          angka desimal gunakan titik.
        </p>

        {fileName && baris ? (
          <p className="text-[0.8125rem] font-semibold text-foreground">
            {fileName} · {baris.length} baris ({valid.length} valid)
          </p>
        ) : null}

        {parseError ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {parseError}
          </p>
        ) : null}

        {baris ? (
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border/60">
            <div className="divide-y divide-border/60">
              {baris.map((row, index) => (
                <div key={index} className="flex items-center gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-foreground">
                      {row.nama || "(tanpa nama)"}
                    </p>
                    <p className="text-[0.75rem] text-muted-foreground">
                      {row.error ??
                        `${row.satuan} · ${formatRupiah(Math.round(row.hargaPokok))} · stok ${formatQty(row.stok)}`}
                    </p>
                  </div>
                  {row.error ? (
                    <Badge variant="destructive" className="h-4 px-1.5 text-[0.75rem]">
                      error
                    </Badge>
                  ) : row.existingId ? (
                    <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                      perbarui
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                      baru
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {selesai ? (
          <p className="rounded-lg bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-deep">
            {selesai}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={upsertBahan.isPending}>
          Batal
        </Button>
        <Button
          type="button"
          onClick={() => void handleImport()}
          disabled={!baris || valid.length === 0 || upsertBahan.isPending}
        >
          {upsertBahan.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          {progress ?? `Impor ${valid.length} baris`}
        </Button>
      </DialogFooter>
    </>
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
  const [kategori, setKategori] = useState(bahan?.kategori ?? "");
  const [satuan, setSatuan] = useState(bahan?.satuan ?? "kg");
  const [satuanBeli, setSatuanBeli] = useState(bahan?.satuanBeli ?? "");
  const [isiKemasan, setIsiKemasan] = useState(
    bahan ? formatQty(bahan.isiKemasan) : "1"
  );
  const [supplier, setSupplier] = useState(bahan?.supplier ?? "");
  const [stokMinimum, setStokMinimum] = useState(
    bahan ? formatQty(bahan.stokMinimum) : "0"
  );
  const [harga, setHarga] = useState(bahan?.hargaPokokPerSatuan ?? 0);
  const [stok, setStok] = useState(bahan ? formatQty(bahan.stokTersedia) : "0");
  const [aktif, setAktif] = useState(bahan?.aktif ?? true);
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
    if (!bahan && parseQty(stok) < 0) {
      setError("Stok awal tidak boleh negatif.");
      return;
    }
    if (parseQty(isiKemasan) <= 0) {
      setError("Isi kemasan harus lebih dari nol.");
      return;
    }

    try {
      await saveBahan.mutateAsync({
        id: bahan?.id,
        name: name.trim(),
        satuan: satuan.trim() || "pcs",
        hargaPokokPerSatuan: harga,
        stokTersedia: bahan ? undefined : parseQty(stok),
        kategori: kategori.trim(),
        satuanBeli: satuanBeli.trim(),
        isiKemasan: parseQty(isiKemasan),
        supplier: supplier.trim(),
        aktif,
        stokMinimum: Math.max(parseQty(stokMinimum), 0),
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
          Satuan dasar dipakai resep (kg/liter/pcs). Isi kemasan dipakai untuk
          mengubah harga beli menjadi harga per satuan dasar.
        </DialogDescription>
      </DialogHeader>

      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1">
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
            <Label htmlFor="bahan-kategori">Kategori</Label>
            <Input
              id="bahan-kategori"
              value={kategori}
              onChange={(event) => setKategori(event.target.value)}
              placeholder="Contoh: Tepung"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-supplier">Supplier</Label>
            <Input
              id="bahan-supplier"
              value={supplier}
              onChange={(event) => setSupplier(event.target.value)}
              placeholder="Opsional"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-satuan">Satuan dasar</Label>
            <Input
              id="bahan-satuan"
              value={satuan}
              onChange={(event) => setSatuan(event.target.value)}
              placeholder="kg / liter / pcs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-satuan-beli">Satuan beli</Label>
            <Input
              id="bahan-satuan-beli"
              value={satuanBeli}
              onChange={(event) => setSatuanBeli(event.target.value)}
              placeholder="pack / karung / kg"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-isi">Isi per kemasan</Label>
            <Input
              id="bahan-isi"
              value={isiKemasan}
              onChange={(event) => setIsiKemasan(event.target.value)}
              inputMode="decimal"
              placeholder="1"
            />
            <p className="text-[0.75rem] text-muted-foreground">
              1 {satuanBeli.trim() || "kemasan"} = {formatQty(parseQty(isiKemasan))}{" "}
              {satuan.trim() || "satuan"}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-minimum">Stok minimum</Label>
            <Input
              id="bahan-minimum"
              value={stokMinimum}
              onChange={(event) => setStokMinimum(event.target.value)}
              inputMode="decimal"
              placeholder="0"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="bahan-harga">Harga pokok per satuan dasar</Label>
          <CurrencyInput id="bahan-harga" value={harga} onValueChange={setHarga} />
        </div>

        {bahan ? (
          <div className="rounded-lg bg-cream-muted/60 px-3 py-2 text-[0.8125rem] text-muted-foreground">
            Stok sekarang {formatQty(bahan.stokTersedia)} {bahan.satuan}. Stok
            tidak diubah dari form ini; gunakan tombol koreksi stok agar setiap
            perubahan tercatat.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bahan-stok">Stok awal</Label>
            <Input
              id="bahan-stok"
              value={stok}
              onChange={(event) => setStok(event.target.value)}
              inputMode="decimal"
              placeholder="0"
            />
          </div>
        )}

        <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <input
            type="checkbox"
            checked={aktif}
            onChange={(event) => setAktif(event.target.checked)}
            className="size-4"
          />
          Bahan aktif dipakai di resep
        </label>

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

function KoreksiStokForm({
  bahan,
  store,
  onCancel,
  onSaved,
}: {
  bahan: BahanBaku;
  store: StoreData;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const koreksi = useKoreksiStokBahan();
  const [stokBaru, setStokBaru] = useState(formatQty(bahan.stokTersedia));
  const [alasan, setAlasan] = useState("Stok opname");
  const [error, setError] = useState<string | null>(null);

  const nilaiBaru = parseQty(stokBaru);
  const delta = nilaiBaru - bahan.stokTersedia;
  const riwayat = store.stokMutasi
    .filter((item) => item.bahanBakuId === bahan.id)
    .slice(0, 5);

  const handleSave = async () => {
    setError(null);

    if (nilaiBaru < 0) {
      setError("Stok baru tidak boleh negatif.");
      return;
    }
    if (alasan.trim().length < 3) {
      setError("Alasan koreksi wajib diisi.");
      return;
    }

    try {
      await koreksi.mutateAsync({
        bahanBakuId: bahan.id,
        stokBaru: nilaiBaru,
        alasan: alasan.trim(),
      });
      toast.success("Stok dikoreksi", {
        description: `${bahan.name}: ${formatQty(bahan.stokTersedia)} → ${formatQty(
          nilaiBaru
        )} ${bahan.satuan}`,
      });
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Koreksi stok {bahan.name}</DialogTitle>
        <DialogDescription>
          Setiap koreksi dicatat di buku mutasi beserta alasan dan waktunya.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-cream-muted/60 px-3 py-2">
            <p className="text-[0.75rem] font-bold tracking-wide text-muted-foreground uppercase">
              Stok sekarang
            </p>
            <p className="money text-sm font-extrabold text-foreground">
              {formatQty(bahan.stokTersedia)} {bahan.satuan}
            </p>
          </div>
          <div className="rounded-lg bg-brand-soft px-3 py-2">
            <p className="text-[0.75rem] font-bold tracking-wide text-brand-deep uppercase">
              Selisih
            </p>
            <p className="money text-sm font-extrabold text-brand-deep">
              {delta > 0 ? "+" : ""}
              {formatQty(delta)} {bahan.satuan}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="koreksi-stok">Stok baru ({bahan.satuan})</Label>
          <Input
            id="koreksi-stok"
            value={stokBaru}
            onChange={(event) => setStokBaru(event.target.value)}
            inputMode="decimal"
            autoFocus
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="koreksi-alasan">Alasan</Label>
          <Input
            id="koreksi-alasan"
            value={alasan}
            onChange={(event) => setAlasan(event.target.value)}
            placeholder="Contoh: Stok opname"
          />
        </div>

        {riwayat.length > 0 ? (
          <div className="rounded-lg border border-border/60">
            <p className="border-b border-border/60 px-3 py-2 text-[0.75rem] font-bold tracking-wide text-muted-foreground uppercase">
              Mutasi terakhir
            </p>
            <div className="divide-y divide-border/60">
              {riwayat.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 text-[0.8125rem]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">
                      {item.alasan || item.sumber}
                    </p>
                    <p className="text-[0.75rem] text-muted-foreground">
                      {formatDateLong(item.tanggal)} · {item.sumber}
                    </p>
                  </div>
                  <p
                    className={
                      item.delta >= 0
                        ? "money shrink-0 font-bold text-brand-deep"
                        : "money shrink-0 font-bold text-brick"
                    }
                  >
                    {item.delta > 0 ? "+" : ""}
                    {formatQty(item.delta)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={koreksi.isPending}>
          Batal
        </Button>
        <Button type="button" onClick={() => void handleSave()} disabled={koreksi.isPending}>
          {koreksi.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Simpan koreksi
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
  const [modePilihan, setModePilihan] = useState<"pcs" | "batch" | null>(null);
  const [yieldText, setYieldText] = useState<string | null>(null);
  const deleteResep = useDeleteResepProduk();
  const saveMode = useSaveModeResepProduk();

  const produk = store.products.find((item) => item.id === produkId) ?? null;
  const rows = store.resep.filter((item) => item.produkId === produkId);
  const bahanById = useMemo(() => {
    const map = new Map<string, BahanBaku>();
    for (const item of store.bahanBaku) map.set(item.id, item);
    return map;
  }, [store.bahanBaku]);
  const produkById = useMemo(() => {
    const map = new Map<string, Produk>();
    for (const item of store.products) map.set(item.id, item);
    return map;
  }, [store.products]);
  const marginById = useMemo(() => {
    const map = new Map<string, MarginItem>();
    for (const item of store.marginDashboard) map.set(item.produkId, item);
    return map;
  }, [store.marginDashboard]);

  const modeAktif = modePilihan ?? produk?.resepMode ?? "pcs";
  const yieldNilai =
    yieldText ??
    (produk?.batchYield ? formatQty(produk.batchYield) : "");
  const yieldAktif =
    modeAktif === "batch" ? Math.max(parseQty(yieldNilai), 0.001) : 1;
  const modeBerubah =
    modePilihan !== null && modePilihan !== (produk?.resepMode ?? "pcs");
  const yieldBerubah =
    modeAktif === "batch" &&
    parseQty(yieldNilai) !== (produk?.batchYield ?? null);
  const komponenOptions = singles.filter(
    (item) => item.id !== produkId && item.active
  );

  const handleSaveMode = async () => {
    if (!produkId) return;
    if (modeAktif === "batch" && parseQty(yieldNilai) <= 0) {
      toast.error("Hasil per batch harus lebih dari nol.");
      return;
    }
    try {
      await saveMode.mutateAsync({
        produkId,
        mode: modeAktif,
        batchYield: modeAktif === "batch" ? parseQty(yieldNilai) : null,
      });
      setModePilihan(null);
      setYieldText(null);
      toast.success("Mode resep disimpan", {
        description:
          modeAktif === "batch"
            ? `${produk?.name ?? "Produk"} · per batch (${formatQty(parseQty(yieldNilai))} pcs)`
            : `${produk?.name ?? "Produk"} · per pcs`,
      });
    } catch (err) {
      showApiError(err);
    }
  };

  const rincian = rows
    .map((row) => {
      const bahan =
        row.tipe === "bahan" && row.bahanBakuId
          ? bahanById.get(row.bahanBakuId)
          : null;
      const komponen =
        row.tipe === "produk" && row.produkKomponenId
          ? produkById.get(row.produkKomponenId) ?? null
          : null;
      const hargaSatuan = bahan
        ? bahan.hargaPokokPerSatuan
        : komponen
          ? marginById.get(komponen.id)?.hppRealPerPcs ?? 0
          : 0;
      const qtyEff = row.qty / yieldAktif;
      return {
        row,
        bahan: bahan ?? null,
        komponen,
        hargaSatuan,
        qtyEff,
        subtotal: Math.round(qtyEff * hargaSatuan),
        nama:
          bahan?.name ??
          komponen?.name ??
          (row.tipe === "produk" ? "Komponen sudah dihapus" : "Bahan sudah dihapus"),
      };
    })
    .sort((a, b) => a.nama.localeCompare(b.nama));

  const hppBahan = rincian.reduce((sum, item) => sum + item.subtotal, 0);
  const marginItem = store.marginDashboard.find((item) => item.produkId === produkId);
  const hppDasar = marginItem?.hppDasarPerPcs ?? hppBahan;
  const rbCost = marginItem?.rbCostPerPcs ?? 0;
  const hppReal = marginItem?.hppRealPerPcs ?? hppDasar;
  const biayaTambahan = Math.max(hppDasar - hppBahan, 0);
  const hargaJual = produk?.price ?? 0;
  const margin = hargaJual - hppReal;
  const marginPersen =
    marginItem?.marginPersen ??
    (hargaJual > 0 ? Math.round((margin / hargaJual) * 100) : 0);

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
            onChange={(event) => {
              setProdukId(event.target.value);
              setModePilihan(null);
              setYieldText(null);
            }}
            className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          >
            {pilihan.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.unit})
              </option>
            ))}
          </select>
          <p className="text-[0.8125rem] text-muted-foreground">
            HPP dihitung dari qty bahan/komponen dikali harga pokok saat ini.
          </p>
        </div>

        {produk?.type === "single" ? (
          <div className="mt-3 flex flex-col gap-2 rounded-xl bg-cream-muted/50 px-3.5 py-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
                <Label htmlFor="resep-mode">Mode qty resep</Label>
                <select
                  id="resep-mode"
                  value={modeAktif}
                  onChange={(event) =>
                    setModePilihan(event.target.value as "pcs" | "batch")
                  }
                  className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                >
                  <option value="pcs">Per pcs</option>
                  <option value="batch">Per batch</option>
                </select>
              </div>
              {modeAktif === "batch" ? (
                <div className="flex min-w-[140px] flex-1 flex-col gap-1.5">
                  <Label htmlFor="resep-yield">Hasil per batch (pcs)</Label>
                  <Input
                    id="resep-yield"
                    value={yieldNilai}
                    onChange={(event) => setYieldText(event.target.value)}
                    inputMode="decimal"
                    placeholder="Contoh: 50"
                  />
                </div>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleSaveMode()}
                disabled={(!modeBerubah && !yieldBerubah) || saveMode.isPending}
              >
                {saveMode.isPending ? (
                  <CircleNotch size={14} className="animate-spin" />
                ) : null}
                Simpan mode
              </Button>
            </div>
            <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
              {modeAktif === "batch"
                ? "Qty baris resep adalah kebutuhan untuk 1 batch. HPP per pcs membagi total batch dengan hasilnya."
                : "Qty baris resep adalah kebutuhan untuk 1 pcs produk."}{" "}
              Mengubah mode akan menafsirkan ulang qty baris yang sudah ada.
            </p>
          </div>
        ) : null}
      </section>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatCard
          icon={<Coins size={18} weight="duotone" />}
          label="HPP Real per pcs"
          value={formatRupiah(hppReal)}
          hint={`Dasar ${formatRupiah(hppDasar)} + RB ${formatRupiah(rbCost)}`}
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
          hint={
            hargaJual > 0
              ? `${marginPersen.toLocaleString("id-ID")}% dari harga jual`
              : "Harga jual belum diisi"
          }
          tone={margin < 0 ? "brick" : undefined}
        />
      </div>

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <header className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div>
            <h2 className="text-sm font-extrabold text-foreground">Komposisi resep</h2>
            <p className="text-[0.8125rem] text-muted-foreground">
              {rows.length > 0
                ? `${rows.length} baris untuk ${produk?.name ?? "produk ini"}`
                : "Belum ada baris pada resep produk ini"}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={openNew}
            disabled={store.bahanBaku.length === 0 && komponenOptions.length === 0}
          >
            <Plus size={14} weight="bold" />
            Tambah baris
          </Button>
        </header>

        {rows.length === 0 ? (
          <EmptyState
            icon={CookingPot}
            title="Resep belum diisi"
            description={
              modeAktif === "batch"
                ? "Tambahkan bahan atau produk komponen beserta kebutuhan per batch agar HPP per pcs bisa dihitung."
                : "Tambahkan bahan atau produk komponen beserta kebutuhan per pcs agar HPP bisa dihitung."
            }
            action={
              <Button type="button" size="sm" onClick={openNew}>
                <Plus size={14} weight="bold" />
                Tambah baris
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border/60">
            {rincian.map(({ row, bahan, komponen, hargaSatuan, qtyEff, subtotal, nama }) => (
              <div key={row.id} className="flex items-center gap-3 px-4 py-3">
                <span
                  className={
                    komponen
                      ? "flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep"
                      : "flex size-9 shrink-0 items-center justify-center rounded-lg bg-cream-muted text-cocoa"
                  }
                >
                  {komponen ? (
                    <CookingPot size={17} weight="duotone" />
                  ) : (
                    <Grains size={17} weight="duotone" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">
                    {nama}
                    {komponen ? (
                      <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[0.75rem] font-bold text-brand-deep">
                        komponen
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[0.75rem] text-muted-foreground">
                    {formatQty(row.qty)}{" "}
                    {satuanLabel(bahan?.satuan ?? komponen?.unit ?? "pcs")}{" "}
                    {modeAktif === "batch" ? "/ batch" : "/ pcs"} · efektif{" "}
                    {formatQty(qtyEff)} / pcs · {formatRupiah(hargaSatuan)} per{" "}
                    {satuanLabel(bahan?.satuan ?? komponen?.unit ?? "pcs")}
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
                    aria-label={`Ubah resep ${nama}`}
                    disabled={row.tipe === "bahan" ? !bahan : !komponen}
                  >
                    <PencilSimple size={14} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDeleteTarget(row)}
                    className="text-muted-foreground hover:bg-brick-soft hover:text-brick"
                    aria-label={`Hapus resep ${nama}`}
                  >
                    <Trash size={14} />
                  </Button>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 bg-cream-muted/40 px-4 py-3">
              <p className="text-xs font-bold text-foreground">Total bahan &amp; komponen</p>
              <p className="money text-sm font-extrabold text-foreground">
                {formatRupiah(hppBahan)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <p className="text-[0.8125rem] text-muted-foreground">
                Biaya langsung + kemasan
              </p>
              <p className="money text-xs font-bold text-foreground">
                {formatRupiah(biayaTambahan)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <p className="text-[0.8125rem] text-muted-foreground">HPP Dasar</p>
              <p className="money text-xs font-bold text-foreground">
                {formatRupiah(hppDasar)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <p className="text-[0.8125rem] text-muted-foreground">RB Cost</p>
              <p className="money text-xs font-bold text-foreground">
                {formatRupiah(rbCost)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 bg-brand-soft/50 px-4 py-3">
              <p className="text-xs font-bold text-brand-deep">HPP Real per pcs</p>
              <p className="money text-sm font-extrabold text-brand-deep">
                {formatRupiah(hppReal)}
              </p>
            </div>
          </div>
        )}
      </section>

      {hppReal === 0 && rows.length > 0 ? (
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
              batchYield={yieldAktif}
              modeBatch={modeAktif === "batch"}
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
        title="Hapus baris resep?"
        description={
          deleteTarget
            ? `${deleteTarget.tipe === "produk" ? produkById.get(deleteTarget.produkKomponenId ?? "")?.name ?? "Komponen" : bahanById.get(deleteTarget.bahanBakuId ?? "")?.name ?? "Bahan"} akan dihapus dari resep ${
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
  batchYield,
  modeBatch,
  onCancel,
  onSaved,
}: {
  produkId: string;
  resep: ResepItem | null;
  store: StoreData;
  batchYield: number;
  modeBatch: boolean;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveResep = useSaveResepProduk();
  const [tipe, setTipe] = useState<"bahan" | "produk">(resep?.tipe ?? "bahan");
  const [bahanBakuId, setBahanBakuId] = useState(
    resep?.bahanBakuId ?? store.bahanBaku[0]?.id ?? ""
  );
  const komponenOptions = store.products.filter(
    (item) => item.type === "single" && item.active && item.id !== produkId
  );
  const [komponenId, setKomponenId] = useState(
    resep?.produkKomponenId ?? komponenOptions[0]?.id ?? ""
  );
  const [qty, setQty] = useState(resep ? formatQty(resep.qty) : "1");
  const [error, setError] = useState<string | null>(null);

  const bahan = store.bahanBaku.find((item) => item.id === bahanBakuId) ?? null;
  const komponen =
    store.products.find((item) => item.id === komponenId) ?? null;
  const hargaSatuan =
    tipe === "bahan"
      ? bahan?.hargaPokokPerSatuan ?? 0
      : store.marginDashboard.find((item) => item.produkId === komponenId)
          ?.hppRealPerPcs ?? 0;
  const satuanDipakai =
    tipe === "bahan" ? bahan?.satuan ?? "pcs" : komponen?.unit ?? "pcs";
  const qtyEff = parseQty(qty) / (batchYield || 1);

  const handleSave = async () => {
    setError(null);

    if (parseQty(qty) <= 0) {
      setError(
        modeBatch ? "Qty per batch harus lebih dari nol." : "Qty per pcs harus lebih dari nol."
      );
      return;
    }
    if (tipe === "bahan" && !bahanBakuId) {
      setError("Pilih bahan baku terlebih dahulu.");
      return;
    }
    if (tipe === "produk" && !komponenId) {
      setError("Pilih produk komponen terlebih dahulu.");
      return;
    }

    try {
      await saveResep.mutateAsync({
        produkId,
        tipe,
        bahanBakuId: tipe === "bahan" ? bahanBakuId : null,
        produkKomponenId: tipe === "produk" ? komponenId : null,
        qty: parseQty(qty),
      });
      toast.success(resep ? "Resep diperbarui" : "Baris ditambahkan ke resep", {
        description: `${tipe === "bahan" ? bahan?.name ?? "Bahan" : komponen?.name ?? "Komponen"} · ${qty} ${satuanDipakai}${modeBatch ? " per batch" : " per pcs"}`,
      });
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{resep ? "Ubah qty resep" : "Tambah baris ke resep"}</DialogTitle>
        <DialogDescription>
          {modeBatch
            ? `Masukkan kebutuhan untuk 1 batch (hasil ${formatQty(batchYield)} pcs).`
            : "Masukkan kebutuhan untuk satu pcs produk."}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="resep-tipe">Jenis baris</Label>
          <select
            id="resep-tipe"
            value={tipe}
            onChange={(event) => setTipe(event.target.value as "bahan" | "produk")}
            disabled={Boolean(resep)}
            className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 md:text-sm"
          >
            <option value="bahan">Bahan baku</option>
            <option value="produk">Produk komponen (sub-resep)</option>
          </select>
        </div>

        {tipe === "bahan" ? (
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
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="resep-komponen">Produk komponen</Label>
            <select
              id="resep-komponen"
              value={komponenId}
              onChange={(event) => setKomponenId(event.target.value)}
              disabled={Boolean(resep)}
              className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 md:text-sm"
            >
              {komponenOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.unit})
                </option>
              ))}
            </select>
            <p className="text-[0.75rem] text-muted-foreground">
              Stok produk komponen dipotong saat produksi. Harga komponen
              memakai HPP Real-nya sendiri.
            </p>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="resep-qty">
            {modeBatch ? "Qty per batch" : "Qty per pcs"} ({satuanDipakai})
          </Label>
          <Input
            id="resep-qty"
            value={qty}
            onChange={(event) => setQty(event.target.value)}
            inputMode="decimal"
            placeholder="0"
            autoFocus
          />
          <p className="text-[0.8125rem] text-muted-foreground">
            Harga pokok {formatRupiah(hargaSatuan)} / {satuanDipakai} ·{" "}
            {formatRupiah(Math.round(qtyEff * hargaSatuan))} per pcs
            {modeBatch ? ` (efektif ${formatQty(qtyEff)} / pcs)` : ""}
          </p>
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
        description: `${hasil} pcs · HPP Real ${formatRupiah(
          result.hppRealPerPcs || result.hppPerPcs
        )} / pcs · total ${formatRupiah(result.totalHpp)}`,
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
        <p className="text-[0.8125rem] text-muted-foreground">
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
          <p className="text-[0.8125rem] text-muted-foreground">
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
                    <p className="text-[0.75rem] text-muted-foreground">
                      {formatDateLong(item.tanggal)} · {item.jumlahHasil} pcs ·{" "}
                      {formatRupiah(item.hppRealPerPcs || item.hppPerPcs)} / pcs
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
/* Tab 4: Harga & Margin                                               */
/* ------------------------------------------------------------------ */

function HargaMarginTab({ store }: { store: StoreData }) {
  const savePengaturan = useSavePengaturanToko();
  const [targetMargin, setTargetMargin] = useState(
    formatQty(store.pengaturan.targetMarginPersen)
  );
  const [rbMode, setRbMode] = useState<"persen" | "nominal">(
    store.pengaturan.rbMode
  );
  const [rbNilai, setRbNilai] = useState(formatQty(store.pengaturan.rbNilai));
  const [pembulatan, setPembulatan] = useState(String(store.pengaturan.pembulatan));
  const [error, setError] = useState<string | null>(null);
  const [biayaTarget, setBiayaTarget] = useState<MarginItem | null>(null);
  const [hargaTarget, setHargaTarget] = useState<MarginItem | null>(null);

  const aktif = store.marginDashboard.filter((item) => item.aktif);
  const diBawahTarget = aktif.filter((item) => item.diBawahTarget);
  const marginValid = aktif.filter((item) => item.marginPersen !== null);
  const rataMargin =
    marginValid.length > 0
      ? Math.round(
          (marginValid.reduce((sum, item) => sum + (item.marginPersen ?? 0), 0) /
            marginValid.length) *
            10
        ) / 10
      : 0;

  const produkById = useMemo(() => {
    const map = new Map<string, Produk>();
    for (const item of store.products) map.set(item.id, item);
    return map;
  }, [store.products]);

  const handleSaveSettings = async () => {
    setError(null);

    const margin = parseQty(targetMargin);
    const nilaiRb = parseQty(rbNilai);
    const langkah = Math.floor(parseQty(pembulatan));

    if (margin < 0 || margin >= 100) {
      setError("Target margin harus antara 0 dan 99 persen.");
      return;
    }
    if (nilaiRb < 0) {
      setError("Nilai RB tidak boleh negatif.");
      return;
    }
    if (langkah < 1) {
      setError("Pembulatan minimal Rp 1.");
      return;
    }

    try {
      await savePengaturan.mutateAsync({
        targetMarginPersen: margin,
        rbMode,
        rbNilai: nilaiRb,
        pembulatan: langkah,
      });
      toast.success("Pengaturan harga disimpan");
    } catch (err) {
      showApiError(err);
    }
  };

  const handleExportCsv = () => {
    const escapeCsv = (value: string | number) => {
      const text = String(value);
      return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };

    const header = [
      "Produk",
      "Tipe",
      "Aktif",
      "Harga Jual (Rp)",
      "HPP Dasar (Rp)",
      "RB Cost (Rp)",
      "HPP Real (Rp)",
      "Margin (%)",
      "Di Bawah Target",
      "Rekomendasi Harga (Rp)",
    ];

    const rows = store.marginDashboard.map((item) => [
      item.nama,
      item.tipe === "package" ? "Paket" : "Satuan",
      item.aktif ? "Ya" : "Tidak",
      item.hargaJual,
      item.hppDasarPerPcs,
      item.rbCostPerPcs,
      item.hppRealPerPcs,
      item.marginPersen === null ? "" : item.marginPersen,
      item.diBawahTarget ? "Ya" : "Tidak",
      item.rekomendasiHarga,
    ]);

    const csv = `\uFEFF${[header, ...rows]
      .map((row) => row.map(escapeCsv).join(";"))
      .join("\n")}`;

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hpp-margin-${dayKey(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV diunduh", {
      description: `${rows.length} produk diekspor.`,
    });
  };

  const contohDasar = 6500;
  const contohRb =
    rbMode === "nominal" ? parseQty(rbNilai) : Math.round((contohDasar * parseQty(rbNilai)) / 100);
  const contohReal = contohDasar + contohRb;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatCard
          icon={<Calculator size={18} weight="duotone" />}
          label="Produk aktif"
          value={`${aktif.length} produk`}
          hint={`${store.marginDashboard.length - aktif.length} nonaktif`}
        />
        <StatCard
          icon={<WarningCircle size={18} weight="duotone" />}
          label="Di bawah target"
          value={`${diBawahTarget.length} produk`}
          hint={`Target margin ${formatQty(parseQty(targetMargin))}%`}
          tone={diBawahTarget.length > 0 ? "brick" : undefined}
        />
        <StatCard
          icon={<ChartLineUp size={18} weight="duotone" />}
          label="Rata-rata margin"
          value={`${rataMargin.toLocaleString("id-ID")}%`}
          hint={marginValid.length > 0 ? `${marginValid.length} produk terhitung` : "Belum ada harga jual"}
        />
      </div>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-soft">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
            <SlidersHorizontal size={16} weight="duotone" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-foreground">Pengaturan default</h2>
            <p className="text-[0.8125rem] text-muted-foreground">
              Berlaku untuk semua produk, kecuali produk yang punya override RB sendiri.
            </p>
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="setting-margin">Target margin (%)</Label>
            <Input
              id="setting-margin"
              value={targetMargin}
              onChange={(event) => setTargetMargin(event.target.value)}
              inputMode="decimal"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="setting-rb-mode">Mode RB</Label>
            <select
              id="setting-rb-mode"
              value={rbMode}
              onChange={(event) => setRbMode(event.target.value as "persen" | "nominal")}
              className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            >
              <option value="persen">Persen dari HPP Dasar</option>
              <option value="nominal">Nominal tetap (Rp)</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="setting-rb-nilai">
              Nilai RB {rbMode === "persen" ? "(%)" : "(Rp)"}
            </Label>
            {rbMode === "nominal" ? (
              <CurrencyInput
                id="setting-rb-nilai"
                value={Math.round(parseQty(rbNilai))}
                onValueChange={(value) => setRbNilai(String(value))}
              />
            ) : (
              <Input
                id="setting-rb-nilai"
                value={rbNilai}
                onChange={(event) => setRbNilai(event.target.value)}
                inputMode="decimal"
              />
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="setting-pembulatan">Pembulatan harga</Label>
            <select
              id="setting-pembulatan"
              value={pembulatan}
              onChange={(event) => setPembulatan(event.target.value)}
              className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            >
              {[1, 50, 100, 500, 1000, 5000].map((value) => (
                <option key={value} value={value}>
                  Rp {value.toLocaleString("id-ID")}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 rounded-xl bg-cream-muted/50 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[0.8125rem] text-muted-foreground">
            Contoh: HPP Dasar {formatRupiah(contohDasar)} + RB{" "}
            {formatRupiah(contohRb)} = <b className="text-foreground">HPP Real {formatRupiah(contohReal)}</b>.
            Harga rekomendasi mengikuti target margin dan pembulatan.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleSaveSettings()}
            disabled={savePengaturan.isPending}
          >
            {savePengaturan.isPending ? (
              <CircleNotch size={16} className="animate-spin" />
            ) : null}
            Simpan pengaturan
          </Button>
        </div>

        {error ? (
          <p className="mt-3 rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <header className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div>
            <h2 className="text-sm font-extrabold text-foreground">HPP &amp; margin per produk</h2>
            <p className="text-[0.8125rem] text-muted-foreground">
              Harga jual tidak berubah otomatis. Terapkan rekomendasi hanya lewat tombol.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge variant="outline" className="h-5 px-2 text-[0.75rem]">
              {formatQty(parseQty(targetMargin))}% target
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={store.marginDashboard.length === 0}
            >
              <DownloadSimple size={14} />
              Ekspor CSV
            </Button>
          </div>
        </header>

        {store.marginDashboard.length === 0 ? (
          <EmptyState
            icon={ChartLineUp}
            title="Belum ada produk"
            description="Tambahkan produk dan resep terlebih dahulu agar HPP dan margin bisa dihitung."
          />
        ) : (
          <div className="divide-y divide-border/60">
            {store.marginDashboard.map((item) => (
              <div key={item.produkId} className="px-4 py-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-foreground">{item.nama}</p>
                      <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                        {item.tipe === "package" ? "Paket" : "Satuan"}
                      </Badge>
                      {!item.aktif ? (
                        <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                          nonaktif
                        </Badge>
                      ) : null}
                      {item.aktif && item.diBawahTarget ? (
                        <Badge variant="destructive" className="h-4 px-1.5 text-[0.75rem]">
                          di bawah target
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[0.75rem] text-muted-foreground">
                      HPP Dasar {formatRupiah(item.hppDasarPerPcs)} + RB{" "}
                      {formatRupiah(item.rbCostPerPcs)} = HPP Real{" "}
                      <b className="text-foreground">{formatRupiah(item.hppRealPerPcs)}</b>
                      {" · "}harga jual {formatRupiah(item.hargaJual)}
                    </p>
                    <p className="text-[0.75rem] text-muted-foreground">
                      Rekomendasi harga:{" "}
                      <b className="text-brand-deep">{formatRupiah(item.rekomendasiHarga)}</b>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <p
                      className={
                        item.diBawahTarget
                          ? "money text-base font-extrabold text-brick"
                          : "money text-base font-extrabold text-brand-deep"
                      }
                    >
                      {item.marginPersen === null
                        ? "—"
                        : `${item.marginPersen.toLocaleString("id-ID")}%`}
                    </p>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setBiayaTarget(item)}
                      >
                        Atur biaya
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setHargaTarget(item)}
                        disabled={item.rekomendasiHarga <= 0}
                      >
                        Terapkan harga
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <KanalPromoSection store={store} />

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <header className="border-b border-border/60 px-4 py-3">
          <h2 className="text-sm font-extrabold text-foreground">Riwayat perubahan harga</h2>
          <p className="text-[0.8125rem] text-muted-foreground">
            Setiap penerapan harga rekomendasi disimpan agar bisa ditelusuri.
          </p>
        </header>

        {store.hargaRiwayat.length === 0 ? (
          <EmptyState
            icon={ChartLineUp}
            title="Belum ada perubahan harga"
            description="Riwayat akan muncul setelah Anda menerapkan harga rekomendasi."
          />
        ) : (
          <div className="divide-y divide-border/60">
            {store.hargaRiwayat.slice(0, 8).map((item) => (
              <div key={item.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[#7c5a12]">
                  <ChartLineUp size={17} weight="duotone" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">
                    {produkById.get(item.produkId)?.name ?? "Produk"}
                  </p>
                  <p className="text-[0.75rem] text-muted-foreground">
                    {formatDateLong(item.createdAt)} · {item.sumber} · HPP Real{" "}
                    {formatRupiah(item.hppReal)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="money text-xs font-bold text-foreground">
                    {formatRupiah(item.hargaBaru)}
                  </p>
                  <p className="text-[0.75rem] text-muted-foreground line-through">
                    {formatRupiah(item.hargaLama)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Dialog
        open={Boolean(biayaTarget)}
        onOpenChange={(open) => {
          if (!open) setBiayaTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {biayaTarget ? (
            <ProdukBiayaForm
              item={biayaTarget}
              biaya={store.produkBiaya.find((row) => row.produkId === biayaTarget.produkId) ?? null}
              onCancel={() => setBiayaTarget(null)}
              onSaved={() => setBiayaTarget(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(hargaTarget)}
        onOpenChange={(open) => {
          if (!open) setHargaTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {hargaTarget ? (
            <TerapkanHargaForm
              item={hargaTarget}
              onCancel={() => setHargaTarget(null)}
              onSaved={() => setHargaTarget(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProdukBiayaForm({
  item,
  biaya,
  onCancel,
  onSaved,
}: {
  item: MarginItem;
  biaya: ProdukBiaya | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveBiaya = useSaveProdukBiaya();
  const [langsung, setLangsung] = useState(biaya?.biayaLangsungPerPcs ?? 0);
  const [kemasan, setKemasan] = useState(biaya?.biayaKemasanPerPcs ?? 0);
  const [rbMode, setRbMode] = useState<"default" | "persen" | "nominal">(
    biaya?.rbMode ?? "default"
  );
  const [rbNilai, setRbNilai] = useState(
    biaya?.rbNilai !== null && biaya?.rbNilai !== undefined
      ? formatQty(biaya.rbNilai)
      : ""
  );
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);

    if (langsung < 0 || kemasan < 0) {
      setError("Biaya tidak boleh negatif.");
      return;
    }
    if (rbMode !== "default" && parseQty(rbNilai) < 0) {
      setError("Nilai RB tidak boleh negatif.");
      return;
    }

    try {
      await saveBiaya.mutateAsync({
        produkId: item.produkId,
        biayaLangsungPerPcs: langsung,
        biayaKemasanPerPcs: kemasan,
        rbMode,
        rbNilai: rbMode === "default" ? null : parseQty(rbNilai),
      });
      toast.success("Biaya produk disimpan", {
        description: `${item.nama} · langsung ${formatRupiah(
          langsung
        )} + kemasan ${formatRupiah(kemasan)}`,
      });
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Biaya {item.nama}</DialogTitle>
        <DialogDescription>
          Biaya langsung dan kemasan dihitung per pcs. RB bisa mengikuti
          pengaturan toko atau dioverride di sini.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="biaya-langsung">Biaya langsung / pcs</Label>
            <CurrencyInput
              id="biaya-langsung"
              value={langsung}
              onValueChange={setLangsung}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="biaya-kemasan">Biaya kemasan / pcs</Label>
            <CurrencyInput
              id="biaya-kemasan"
              value={kemasan}
              onValueChange={setKemasan}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="biaya-rb-mode">RB Cost produk ini</Label>
          <select
            id="biaya-rb-mode"
            value={rbMode}
            onChange={(event) =>
              setRbMode(event.target.value as "default" | "persen" | "nominal")
            }
            className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            disabled={item.tipe === "package"}
          >
            <option value="default">Ikut pengaturan toko</option>
            <option value="persen">Persen dari HPP Dasar</option>
            <option value="nominal">Nominal tetap (Rp)</option>
          </select>
          {item.tipe === "package" ? (
            <p className="text-[0.75rem] text-muted-foreground">
              Produk paket tidak memakai RB tambahan; RB sudah ada di HPP Real
              tiap isi paket.
            </p>
          ) : null}
        </div>

        {rbMode !== "default" && item.tipe !== "package" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="biaya-rb-nilai">
              Nilai RB {rbMode === "persen" ? "(%)" : "(Rp)"}
            </Label>
            {rbMode === "nominal" ? (
              <CurrencyInput
                id="biaya-rb-nilai"
                value={Math.round(parseQty(rbNilai))}
                onValueChange={(value) => setRbNilai(String(value))}
              />
            ) : (
              <Input
                id="biaya-rb-nilai"
                value={rbNilai}
                onChange={(event) => setRbNilai(event.target.value)}
                inputMode="decimal"
                placeholder="Contoh: 35"
              />
            )}
          </div>
        ) : null}

        <div className="rounded-lg bg-cream-muted/60 px-3 py-2 text-[0.8125rem] text-muted-foreground">
          HPP Dasar sekarang {formatRupiah(item.hppDasarPerPcs)} · RB{" "}
          {formatRupiah(item.rbCostPerPcs)} · HPP Real{" "}
          <b className="text-foreground">{formatRupiah(item.hppRealPerPcs)}</b>
        </div>

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saveBiaya.isPending}>
          Batal
        </Button>
        <Button type="button" onClick={() => void handleSave()} disabled={saveBiaya.isPending}>
          {saveBiaya.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Simpan biaya
        </Button>
      </DialogFooter>
    </>
  );
}

function TerapkanHargaForm({
  item,
  onCancel,
  onSaved,
}: {
  item: MarginItem;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const terapkan = useTerapkanHargaProduk();
  const marginBaru =
    item.rekomendasiHarga > 0
      ? Math.round(
          ((item.rekomendasiHarga - item.hppRealPerPcs) * 100 * 10) /
            item.rekomendasiHarga
        ) / 10
      : 0;

  const handleApply = async () => {
    try {
      await terapkan.mutateAsync({
        produkId: item.produkId,
        harga: item.rekomendasiHarga,
        sumber: "rekomendasi",
      });
      toast.success("Harga diterapkan", {
        description: `${item.nama}: ${formatRupiah(item.hargaJual)} → ${formatRupiah(
          item.rekomendasiHarga
        )}`,
      });
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Terapkan harga {item.nama}</DialogTitle>
        <DialogDescription>
          Harga jual berubah hanya setelah Anda menekan tombol di bawah. Riwayat
          perubahan akan disimpan.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-cream-muted/60 px-3 py-2">
            <p className="text-[0.75rem] font-bold tracking-wide text-muted-foreground uppercase">
              Harga sekarang
            </p>
            <p className="money text-sm font-extrabold text-foreground">
              {formatRupiah(item.hargaJual)}
            </p>
            <p className="text-[0.75rem] text-muted-foreground">
              Margin {item.marginPersen === null ? "—" : `${item.marginPersen}%`}
            </p>
          </div>
          <div className="rounded-lg bg-brand-soft px-3 py-2">
            <p className="text-[0.75rem] font-bold tracking-wide text-brand-deep uppercase">
              Rekomendasi
            </p>
            <p className="money text-sm font-extrabold text-brand-deep">
              {formatRupiah(item.rekomendasiHarga)}
            </p>
            <p className="text-[0.75rem] text-brand-deep/80">
              Margin {marginBaru.toLocaleString("id-ID")}%
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-border/60 px-3 py-2 text-[0.8125rem] text-muted-foreground">
          HPP Dasar {formatRupiah(item.hppDasarPerPcs)} + RB{" "}
          {formatRupiah(item.rbCostPerPcs)} = HPP Real{" "}
          <b className="text-foreground">{formatRupiah(item.hppRealPerPcs)}</b>.
          Selisih harga {formatRupiah(item.rekomendasiHarga - item.hargaJual)}.
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={terapkan.isPending}>
          Batal
        </Button>
        <Button type="button" onClick={() => void handleApply()} disabled={terapkan.isPending}>
          {terapkan.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Terapkan {formatRupiah(item.rekomendasiHarga)}
        </Button>
      </DialogFooter>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Seksi kanal & promo (tab Harga & Margin)                            */
/* ------------------------------------------------------------------ */

function KanalPromoSection({ store }: { store: StoreData }) {
  const deleteKanal = useDeleteKanalPenjualan();
  const deleteRow = useDeleteProdukHargaKanal();
  const saveRow = useSaveProdukHargaKanal();
  const [kanalFormOpen, setKanalFormOpen] = useState(false);
  const [editingKanal, setEditingKanal] = useState<KanalPenjualan | null>(null);
  const [deleteKanalTarget, setDeleteKanalTarget] = useState<KanalPenjualan | null>(null);
  const [rowTarget, setRowTarget] = useState<HargaKanalItem | null>(null);
  const [deleteRowTarget, setDeleteRowTarget] = useState<HargaKanalItem | null>(null);
  const [addProdukId, setAddProdukId] = useState("");
  const [addKanalId, setAddKanalId] = useState("");

  const produkAktif = store.products.filter((item) => item.active);
  const kanalAktif = store.kanalPenjualan.filter((item) => item.aktif);
  const produkPilihan = addProdukId || produkAktif[0]?.id || "";
  const kanalPilihan =
    addKanalId || kanalAktif[0]?.id || store.kanalPenjualan[0]?.id || "";

  const selectClassName =
    "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

  const handleAddRow = async () => {
    if (!produkPilihan || !kanalPilihan) return;

    const sudahAda = store.produkHargaKanal.some(
      (row) => row.produkId === produkPilihan && row.kanalId === kanalPilihan
    );
    if (sudahAda) {
      toast.warning("Baris sudah ada", {
        description: "Produk ini sudah punya harga di kanal tersebut.",
      });
      return;
    }

    try {
      await saveRow.mutateAsync({
        produkId: produkPilihan,
        kanalId: kanalPilihan,
        hargaDaftarOverride: null,
        diskonPersen: 0,
        marginPersen: null,
        aktif: true,
      });
      toast.success("Baris kanal ditambahkan");
    } catch (err) {
      showApiError(err);
    }
  };

  const handleDeleteKanal = async () => {
    if (!deleteKanalTarget) return;
    try {
      await deleteKanal.mutateAsync(deleteKanalTarget.id);
      toast.success("Kanal dihapus", { description: deleteKanalTarget.nama });
      setDeleteKanalTarget(null);
    } catch (err) {
      showApiError(err);
    }
  };

  const handleDeleteRow = async () => {
    if (!deleteRowTarget) return;
    try {
      await deleteRow.mutateAsync(deleteRowTarget.id);
      toast.success("Harga kanal dihapus", {
        description: `${deleteRowTarget.nama} · ${deleteRowTarget.namaKanal}`,
      });
      setDeleteRowTarget(null);
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card shadow-soft">
      <header className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div>
          <h2 className="text-sm font-extrabold text-foreground">Kanal &amp; promo</h2>
          <p className="text-[0.8125rem] text-muted-foreground">
            Fee dihitung dari harga setelah diskon. Harga kanal hanya referensi —
            POS tetap memakai harga jual produk.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditingKanal(null);
            setKanalFormOpen(true);
          }}
        >
          <Plus size={14} />
          Kanal
        </Button>
      </header>

      {store.kanalPenjualan.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-sm font-bold text-foreground">Belum ada kanal penjualan</p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            Tambahkan kanal seperti GoFood, outlet, atau WhatsApp beserta fee-nya,
            lalu harga produk di kanal itu akan dihitung otomatis.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5 border-b border-border/60 px-4 py-3">
            {store.kanalPenjualan.map((kanal) => (
              <div
                key={kanal.id}
                className="flex items-center gap-1 rounded-full border border-border bg-cream-muted/50 py-1 pr-1 pl-3"
              >
                <span className="text-[0.8125rem] font-bold text-foreground">
                  {kanal.nama}
                </span>
                <span className="text-[0.75rem] text-muted-foreground">
                  {formatQty(kanal.feePersen)}%
                  {kanal.feeTetap > 0 ? ` + ${formatRupiah(kanal.feeTetap)}` : ""}
                  {!kanal.aktif ? " · nonaktif" : ""}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => {
                    setEditingKanal(kanal);
                    setKanalFormOpen(true);
                  }}
                  aria-label={`Ubah kanal ${kanal.nama}`}
                >
                  <PencilSimple size={12} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDeleteKanalTarget(kanal)}
                  aria-label={`Hapus kanal ${kanal.nama}`}
                >
                  <Trash size={12} />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 border-b border-border/60 px-4 py-3 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="kanal-add-produk">Produk</Label>
              <select
                id="kanal-add-produk"
                value={produkPilihan}
                onChange={(event) => setAddProdukId(event.target.value)}
                className={selectClassName}
              >
                {produkAktif.map((produk) => (
                  <option key={produk.id} value={produk.id}>
                    {produk.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="kanal-add-kanal">Kanal</Label>
              <select
                id="kanal-add-kanal"
                value={kanalPilihan}
                onChange={(event) => setAddKanalId(event.target.value)}
                className={selectClassName}
              >
                {store.kanalPenjualan.map((kanal) => (
                  <option key={kanal.id} value={kanal.id}>
                    {kanal.nama}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleAddRow()}
              disabled={!produkPilihan || !kanalPilihan || saveRow.isPending}
            >
              {saveRow.isPending ? (
                <CircleNotch size={14} className="animate-spin" />
              ) : (
                <Plus size={14} />
              )}
              Tambah baris
            </Button>
          </div>

          {store.hargaKanalDashboard.length === 0 ? (
            <EmptyState
              icon={ChartLineUp}
              title="Belum ada harga kanal"
              description="Pilih produk dan kanal lalu tekan Tambah baris. Produk yang tidak dijual di kanal tertentu tidak perlu dibuatkan baris."
            />
          ) : (
            <div className="divide-y divide-border/60">
              {store.hargaKanalDashboard.map((item) => {
                const diBawahTarget =
                  item.marginPersen !== null &&
                  item.marginPersen < item.marginTargetPersen;
                return (
                  <div key={item.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-foreground">
                            {item.nama}
                          </p>
                          <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                            {item.namaKanal}
                          </Badge>
                          {item.hargaDaftarOverride !== null ? (
                            <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                              harga manual
                            </Badge>
                          ) : null}
                          {!item.valid ? (
                            <Badge variant="destructive" className="h-4 px-1.5 text-[0.75rem]">
                              fee + margin terlalu besar
                            </Badge>
                          ) : null}
                          {!item.aktif || !item.aktifProduk || !item.aktifKanal ? (
                            <Badge variant="outline" className="h-4 px-1.5 text-[0.75rem]">
                              nonaktif
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[0.75rem] text-muted-foreground">
                          HPP Real {formatRupiah(item.hppRealPerPcs)} · Daftar{" "}
                          {formatRupiah(item.hargaDaftar)} (rekomendasi{" "}
                          {formatRupiah(item.hargaDaftarRekomendasi)}) · Diskon{" "}
                          {formatQty(item.diskonPersen)}%
                        </p>
                        <p className="text-[0.75rem] text-muted-foreground">
                          Bayar {formatRupiah(item.hargaBayar)} · Fee{" "}
                          {formatRupiah(item.feeNominal)} · Diterima{" "}
                          <b className="text-foreground">
                            {formatRupiah(item.diterima)}
                          </b>
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <p
                          className={
                            diBawahTarget
                              ? "money text-base font-extrabold text-brick"
                              : "money text-base font-extrabold text-brand-deep"
                          }
                        >
                          {item.marginPersen === null
                            ? "—"
                            : `${item.marginPersen.toLocaleString("id-ID")}%`}
                        </p>
                        <p className="money text-[0.75rem] text-muted-foreground">
                          {formatRupiah(item.marginRp)}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setRowTarget(item)}
                          >
                            Atur
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setDeleteRowTarget(item)}
                            aria-label={`Hapus harga ${item.nama} di ${item.namaKanal}`}
                          >
                            <Trash size={13} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog open={kanalFormOpen} onOpenChange={setKanalFormOpen}>
        <DialogContent className="sm:max-w-md">
          {kanalFormOpen ? (
            <KanalForm
              key={editingKanal?.id ?? "new"}
              kanal={editingKanal}
              onCancel={() => setKanalFormOpen(false)}
              onSaved={() => setKanalFormOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(rowTarget)}
        onOpenChange={(open) => {
          if (!open) setRowTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {rowTarget ? (
            <ProdukHargaKanalForm
              key={rowTarget.id}
              item={rowTarget}
              onCancel={() => setRowTarget(null)}
              onSaved={() => setRowTarget(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteKanalTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteKanalTarget(null);
        }}
        title="Hapus kanal ini?"
        description={
          deleteKanalTarget
            ? `${deleteKanalTarget.nama} akan dihapus. Kanal yang masih dipakai harga produk tidak bisa dihapus sebelum baris produknya dihapus.`
            : ""
        }
        pending={deleteKanal.isPending}
        onConfirm={() => void handleDeleteKanal()}
      />

      <ConfirmDialog
        open={Boolean(deleteRowTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteRowTarget(null);
        }}
        title="Hapus harga kanal ini?"
        description={
          deleteRowTarget
            ? `Harga ${deleteRowTarget.nama} di kanal ${deleteRowTarget.namaKanal} akan dihapus. Baris ini bisa ditambahkan lagi kapan saja.`
            : ""
        }
        pending={deleteRow.isPending}
        onConfirm={() => void handleDeleteRow()}
      />
    </section>
  );
}

function KanalForm({
  kanal,
  onCancel,
  onSaved,
}: {
  kanal: KanalPenjualan | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveKanal = useUpsertKanalPenjualan();
  const [nama, setNama] = useState(kanal?.nama ?? "");
  const [feePersen, setFeePersen] = useState(
    kanal ? formatQty(kanal.feePersen) : "0"
  );
  const [feeTetap, setFeeTetap] = useState(kanal?.feeTetap ?? 0);
  const [aktif, setAktif] = useState(kanal?.aktif ?? true);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    const fee = parseQty(feePersen);

    if (nama.trim().length < 2) {
      setError("Nama kanal minimal 2 karakter.");
      return;
    }
    if (fee < 0 || fee > 90) {
      setError("Fee persen harus antara 0 dan 90.");
      return;
    }
    if (feeTetap < 0) {
      setError("Fee tetap tidak boleh negatif.");
      return;
    }

    try {
      await saveKanal.mutateAsync({
        id: kanal?.id,
        nama: nama.trim(),
        feePersen: fee,
        feeTetap,
        aktif,
      });
      toast.success(kanal ? "Kanal diperbarui" : "Kanal ditambahkan");
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{kanal ? "Ubah kanal" : "Tambah kanal"}</DialogTitle>
        <DialogDescription>
          Fee kanal berlaku untuk semua produk di kanal ini dan dihitung dari
          harga setelah diskon.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kanal-nama">Nama kanal</Label>
          <Input
            id="kanal-nama"
            value={nama}
            onChange={(event) => setNama(event.target.value)}
            placeholder="Contoh: GoFood"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="kanal-fee-persen">Fee (%)</Label>
            <Input
              id="kanal-fee-persen"
              value={feePersen}
              onChange={(event) => setFeePersen(event.target.value)}
              inputMode="decimal"
              placeholder="20"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="kanal-fee-tetap">Fee tetap (Rp)</Label>
            <CurrencyInput
              id="kanal-fee-tetap"
              value={feeTetap}
              onValueChange={setFeeTetap}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <input
            type="checkbox"
            checked={aktif}
            onChange={(event) => setAktif(event.target.checked)}
            className="size-4"
          />
          Kanal aktif
        </label>

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saveKanal.isPending}>
          Batal
        </Button>
        <Button type="button" onClick={() => void handleSave()} disabled={saveKanal.isPending}>
          {saveKanal.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Simpan kanal
        </Button>
      </DialogFooter>
    </>
  );
}

function ProdukHargaKanalForm({
  item,
  onCancel,
  onSaved,
}: {
  item: HargaKanalItem;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveRow = useSaveProdukHargaKanal();
  const [pakaiManual, setPakaiManual] = useState(item.hargaDaftarOverride !== null);
  const [hargaManual, setHargaManual] = useState(
    item.hargaDaftarOverride ?? item.hargaDaftarRekomendasi
  );
  const [diskon, setDiskon] = useState(formatQty(item.diskonPersen));
  const [pakaiMarginSendiri, setPakaiMarginSendiri] = useState(
    item.marginPersenOverride !== null
  );
  const [margin, setMargin] = useState(
    item.marginPersenOverride !== null
      ? formatQty(item.marginPersenOverride)
      : formatQty(item.marginTargetPersen)
  );
  const [aktif, setAktif] = useState(item.aktif);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    const diskonNilai = parseQty(diskon);
    const marginNilai = parseQty(margin);

    if (diskonNilai < 0 || diskonNilai > 95) {
      setError("Diskon harus antara 0 dan 95 persen.");
      return;
    }
    if (pakaiManual && hargaManual <= 0) {
      setError("Harga daftar manual harus lebih dari nol.");
      return;
    }
    if (pakaiMarginSendiri && (marginNilai < 0 || marginNilai > 95)) {
      setError("Margin harus antara 0 dan 95 persen.");
      return;
    }

    try {
      await saveRow.mutateAsync({
        produkId: item.produkId,
        kanalId: item.kanalId,
        hargaDaftarOverride: pakaiManual ? hargaManual : null,
        diskonPersen: diskonNilai,
        marginPersen: pakaiMarginSendiri ? marginNilai : null,
        aktif,
      });
      toast.success("Harga kanal disimpan", {
        description: `${item.nama} · ${item.namaKanal} · diskon ${formatQty(diskonNilai)}%`,
      });
      onSaved();
    } catch (err) {
      showApiError(err);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {item.nama} di {item.namaKanal}
        </DialogTitle>
        <DialogDescription>
          Harga rekomendasi kanal dihitung live dari HPP Real, fee kanal, dan
          margin target. Fee dihitung dari harga setelah diskon.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="rounded-lg bg-cream-muted/60 px-3 py-2 text-[0.8125rem] text-muted-foreground">
          HPP Real {formatRupiah(item.hppRealPerPcs)} · Fee{" "}
          {formatQty(item.feePersen)}%
          {item.feeTetap > 0 ? ` + ${formatRupiah(item.feeTetap)}` : ""} ·
          rekomendasi daftar {formatRupiah(item.hargaDaftarRekomendasi)}
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <input
            type="checkbox"
            checked={pakaiManual}
            onChange={(event) => setPakaiManual(event.target.checked)}
            className="size-4"
          />
          Pakai harga daftar manual
        </label>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kanal-harga-manual">Harga daftar manual (Rp)</Label>
          <CurrencyInput
            id="kanal-harga-manual"
            value={hargaManual}
            onValueChange={setHargaManual}
            disabled={!pakaiManual}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kanal-diskon">Diskon promo (%)</Label>
          <Input
            id="kanal-diskon"
            value={diskon}
            onChange={(event) => setDiskon(event.target.value)}
            inputMode="decimal"
            placeholder="0"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <input
            type="checkbox"
            checked={pakaiMarginSendiri}
            onChange={(event) => setPakaiMarginSendiri(event.target.checked)}
            className="size-4"
          />
          Pakai margin sendiri (bukan target toko {formatQty(item.marginTargetPersen)}%)
        </label>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kanal-margin">Margin (%)</Label>
          <Input
            id="kanal-margin"
            value={margin}
            onChange={(event) => setMargin(event.target.value)}
            inputMode="decimal"
            disabled={!pakaiMarginSendiri}
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <input
            type="checkbox"
            checked={aktif}
            onChange={(event) => setAktif(event.target.checked)}
            className="size-4"
          />
          Baris aktif
        </label>

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-semibold text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saveRow.isPending}>
          Batal
        </Button>
        <Button type="button" onClick={() => void handleSave()} disabled={saveRow.isPending}>
          {saveRow.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Simpan
        </Button>
      </DialogFooter>
    </>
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
        <span className="text-[0.75rem] font-bold tracking-[0.12em] uppercase">
          {label}
        </span>
      </div>
      <p className="money mt-1.5 text-lg font-extrabold text-foreground">{value}</p>
      {hint ? <p className="text-[0.75rem] text-muted-foreground">{hint}</p> : null}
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
