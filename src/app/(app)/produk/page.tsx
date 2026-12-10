"use client";

import { useState } from "react";
import {
  Cake,
  CircleNotch,
  DownloadSimple,
  PencilSimple,
  Plus,
  UploadSimple,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { IconBubble } from "@/components/shared/icon-bubble";
import { CurrencyInput } from "@/components/shared/currency-input";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { showApiError, useSaveProduct, useStore } from "@/lib/hooks";
import { formatRupiah } from "@/lib/format";
import {
  buildCsv,
  csvNumber,
  downloadCsv,
  parseAktif,
  parseCsvText,
  pickField,
} from "@/lib/csv";
import type { ID, Product, ProductType, StoreData } from "@/lib/types";
import { cn } from "cn";

function productHasTransactions(store: StoreData, productId: ID) {
  return (
    store.sales.some((sale) =>
      sale.items.some((item) => item.productId === productId)
    ) ||
    store.orders.some((order) =>
      order.items.some((item) => item.productId === productId)
    )
  );
}

function productIsLocked(store: StoreData, product: Product) {
  return (
    productHasTransactions(store, product.id) ||
    (store.stocks[product.id] ?? 0) > 0
  );
}

function activePackageUsing(store: StoreData, productId: ID) {
  return store.products.find(
    (product) =>
      product.type === "package" &&
      product.active &&
      product.components.some((component) => component.productId === productId)
  );
}

export default function ProdukPage() {
  const { data, isLoading, isError, refetch } = useStore();

  const [productOpen, setProductOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const saveProduct = useSaveProduct();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-44 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Kelola" title="Produk" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Produk belum bisa dimuat</p>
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

  const toggleProduct = async (product: Product) => {
    setBusyId(product.id);
    try {
      await saveProduct.mutateAsync({ ...product, active: !product.active });
      toast.success(product.active ? "Produk dinonaktifkan" : "Produk diaktifkan", {
        description: product.name,
      });
    } catch (error) {
      showApiError(error);
    } finally {
      setBusyId(null);
    }
  };

  const openCreate = () => {
    setEditingProduct(null);
    setProductOpen(true);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kelola"
        title="Produk"
        description="Atur produk satuan dan paket. Paket berisi produk satuan; stok paket mengikuti isinya."
        actions={
          <div className="flex shrink-0 items-center gap-1.5">
            <Button type="button" variant="outline" onClick={() => setImportOpen(true)}>
              <UploadSimple size={16} />
              Impor CSV
            </Button>
            <Button type="button" onClick={openCreate}>
              <Plus size={16} weight="bold" />
              Tambah produk
            </Button>
          </div>
        }
      />

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-lg">
          {importOpen ? (
            <ImporProdukCsvForm store={data} onClose={() => setImportOpen(false)} />
          ) : null}
        </DialogContent>
      </Dialog>

      {data.products.length === 0 ? (
        <EmptyState
          icon={Cake}
          title="Belum ada produk"
          description="Tambahkan produk satuan atau paket untuk mulai berjualan."
          action={
            <Button type="button" variant="outline" onClick={openCreate}>
              <Plus size={16} />
              Tambah produk
            </Button>
          }
        />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {data.products.map((product) => {
            const packageUsing = activePackageUsing(data, product.id);
            const toggleLocked = Boolean(packageUsing) && product.active;

            return (
              <div
                key={product.id}
                className={cn(
                  "flex flex-col rounded-2xl border border-border bg-card p-4",
                  !product.active && "opacity-70"
                )}
              >
                <div className="flex items-start justify-between">
                  <IconBubble icon={Cake} tone={product.active ? "brand" : "cocoa"} />
                  <Switch
                    checked={product.active}
                    onCheckedChange={() => toggleProduct(product)}
                    disabled={busyId === product.id || toggleLocked}
                    aria-label={`Aktifkan ${product.name}`}
                    title={
                      toggleLocked
                        ? `Tidak bisa dinonaktifkan: masih dipakai ${packageUsing?.name}`
                        : undefined
                    }
                  />
                </div>

                <p className="mt-3 font-heading text-sm font-bold text-foreground">
                  {product.name}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-cream-muted px-2 py-0.5 text-[0.75rem] font-bold text-cocoa">
                    {product.category}
                  </span>
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[0.75rem] font-bold text-brand-deep">
                    {product.type === "single"
                      ? `Satuan ${product.unit}`
                      : "Paket"}
                  </span>
                  {!product.active ? (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[0.75rem] font-bold text-muted-foreground">
                      Nonaktif
                    </span>
                  ) : null}
                  {toggleLocked ? (
                    <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[0.75rem] font-bold text-[#7c5a12]">
                      Isi {packageUsing?.name}
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 line-clamp-2 min-h-8 text-[0.8125rem] leading-relaxed text-muted-foreground">
                  {product.description || "Tanpa keterangan."}
                </p>

                {product.type === "package" ? (
                  <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">
                    Isi:{" "}
                    {product.components
                      .map((component) => {
                        const source = data.products.find(
                          (item) => item.id === component.productId
                        );
                        return `${component.quantity} ${source?.unit ?? "unit"} ${source?.name ?? "Produk"}`;
                      })
                      .join(" + ") || "belum diatur"}
                  </p>
                ) : (
                  <p className="mt-1 text-[0.8125rem] text-muted-foreground">
                    Stok tersedia: {data.stocks[product.id] ?? 0} {product.unit}
                  </p>
                )}

                <div className="mt-auto flex items-end justify-between border-t border-border pt-3">
                  <div>
                    <p className="text-[0.75rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                      Harga jual
                    </p>
                    <p className="money mt-0.5 text-base font-extrabold text-brand-deep">
                      {formatRupiah(product.price)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingProduct(product);
                      setProductOpen(true);
                    }}
                  >
                    <PencilSimple size={14} />
                    Ubah
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
        Produk yang pernah dipakai dalam transaksi tidak dihapus permanen. Gunakan
        sakelar aktif untuk menyembunyikannya tanpa merusak riwayat. Paket hanya
        boleh berisi produk satuan, bukan paket lain.
      </p>

      <ProductDialog
        open={productOpen}
        onOpenChange={setProductOpen}
        product={editingProduct}
        store={data}
      />
    </div>
  );
}

function ProductDialog({
  open,
  onOpenChange,
  product,
  store,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  store: StoreData;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {open ? (
          <ProductForm
            key={product?.id ?? "new"}
            product={product}
            store={store}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type BarisImporProduk = {
  nama: string;
  kategori: string;
  unit: string;
  harga: number;
  deskripsi: string;
  aktif: boolean;
  error: string | null;
};

function ImporProdukCsvForm({
  store,
  onClose,
}: {
  store: StoreData;
  onClose: () => void;
}) {
  const saveProduct = useSaveProduct();
  const [baris, setBaris] = useState<BarisImporProduk[] | null>(null);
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

      const existingNames = new Set(
        store.products.map((item) => item.name.toLowerCase())
      );

      const hasil: BarisImporProduk[] = parsed.rows.map((row) => {
        const nama = (pickField(row, ["nama"]) ?? "").trim();
        const kategori = (pickField(row, ["kategori"]) ?? "").trim();
        const tipeRaw = (pickField(row, ["tipe", "jenis"]) ?? "satuan")
          .trim()
          .toLowerCase();
        const hargaRaw = pickField(row, ["harga", "harga_jual", "hargajual"]);
        const harga = hargaRaw === undefined ? Number.NaN : csvNumber(hargaRaw);

        let error: string | null = null;
        if (nama.length < 2) error = "Nama minimal 2 karakter.";
        else if (existingNames.has(nama.toLowerCase()))
          error = "Nama sudah dipakai produk lain.";
        else if (kategori.length < 2)
          error = "Kategori minimal 2 karakter.";
        else if (tipeRaw === "paket" || tipeRaw === "package")
          error = "Paket tidak bisa diimpor (butuh isi) — buat lewat Tambah produk.";
        else if (!["single", "satuan", ""].includes(tipeRaw))
          error = "Tipe harus satuan.";
        else if (Number.isNaN(harga) || harga <= 0)
          error = "Harga jual harus lebih dari nol.";

        return {
          nama,
          kategori,
          unit: (pickField(row, ["satuan", "unit"]) ?? "pcs").trim() || "pcs",
          harga: Number.isNaN(harga) ? 0 : harga,
          deskripsi: (pickField(row, ["deskripsi", "keterangan"]) ?? "").trim(),
          aktif: parseAktif(pickField(row, ["aktif"])),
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
        await saveProduct.mutateAsync({
          name: row.nama,
          category: row.kategori,
          type: "single",
          unit: row.unit,
          price: Math.round(row.harga),
          description: row.deskripsi,
          active: row.aktif,
          components: [],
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
      toast.success("Impor selesai", { description: `${sukses} produk dimuat.` });
      onClose();
    } else {
      toast.warning("Impor selesai dengan gagal", {
        description: gagal.slice(0, 3).join(" · "),
      });
    }
  };

  const handleTemplate = () => {
    downloadCsv(
      "template-produk.csv",
      buildCsv(
        ["nama", "kategori", "tipe", "satuan", "harga", "deskripsi", "aktif"],
        [
          ["Donat gula", "Donat", "satuan", "pcs", 3000, "Donat gula klasik", "ya"],
          ["Roti cokelat", "Roti", "satuan", "pcs", 8000, "", "ya"],
        ]
      )
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Impor produk dari CSV</DialogTitle>
        <DialogDescription>
          Pratinjau dulu sebelum disimpan. Hanya produk satuan; paket dibuat
          manual lewat Tambah produk. Nama yang sudah dipakai dilewati.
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
          Kolom: nama, kategori, tipe (satuan), satuan, harga, deskripsi,
          aktif. Pemisah titik koma atau koma; angka desimal gunakan titik.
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
                        `${row.kategori} · ${formatRupiah(Math.round(row.harga))} · ${row.unit}`}
                    </p>
                  </div>
                  <span
                    className={
                      row.error
                        ? "shrink-0 rounded-full bg-brick-soft px-2 py-0.5 text-[0.75rem] font-bold text-brick"
                        : "shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[0.75rem] font-bold text-brand-deep"
                    }
                  >
                    {row.error ? "error" : "baru"}
                  </span>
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
        <Button type="button" variant="outline" onClick={onClose} disabled={saveProduct.isPending}>
          Batal
        </Button>
        <Button
          type="button"
          onClick={() => void handleImport()}
          disabled={!baris || valid.length === 0 || saveProduct.isPending}
        >
          {saveProduct.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          {progress ?? `Impor ${valid.length} baris`}
        </Button>
      </DialogFooter>
    </>
  );
}

function ProductForm({
  product,
  store,
  onCancel,
  onSaved,
}: {
  product: Product | null;
  store: StoreData;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveProduct = useSaveProduct();
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? "Donat");
  const [type, setType] = useState<ProductType>(product?.type ?? "single");
  const [unit, setUnit] = useState(product?.unit ?? "buah");
  const [price, setPrice] = useState(product?.price ?? 0);
  const [description, setDescription] = useState(product?.description ?? "");
  const [active, setActive] = useState(product?.active ?? true);
  const [components, setComponents] = useState<Record<ID, number>>(() =>
    Object.fromEntries(
      (product?.components ?? []).map((component) => [
        component.productId,
        component.quantity,
      ])
    )
  );
  const [error, setError] = useState<string | null>(null);
  const typeLocked = product ? productIsLocked(store, product) : false;
  const packageUsing = product ? activePackageUsing(store, product.id) : undefined;
  const activeLocked = Boolean(product?.active && packageUsing);

  const singleProducts = store.products.filter(
    (item) =>
      item.type === "single" &&
      item.id !== product?.id &&
      (item.active || (components[item.id] ?? 0) > 0)
  );

  const selectedComponents = singleProducts
    .map((item) => ({ productId: item.id, quantity: components[item.id] ?? 0 }))
    .filter((component) => component.quantity > 0);
  const inactiveComponents = selectedComponents
    .map((component) =>
      store.products.find((item) => item.id === component.productId)
    )
    .filter((item): item is Product => Boolean(item && !item.active));

  const handleSave = async () => {
    setError(null);

    if (name.trim().length < 2) {
      setError("Nama produk wajib diisi.");
      return;
    }
    if (category.trim().length < 2) {
      setError("Kategori produk wajib diisi.");
      return;
    }
    if (type === "single" && unit.trim().length < 1) {
      setError("Satuan stok wajib diisi.");
      return;
    }
    if (price <= 0) {
      setError("Harga jual harus lebih dari nol.");
      return;
    }
    if (type === "package" && selectedComponents.length === 0) {
      setError("Paket harus memiliki minimal satu produk isi.");
      return;
    }
    if (type === "package" && inactiveComponents.length > 0) {
      setError(
        `Keluarkan produk nonaktif dari isi paket: ${inactiveComponents
          .map((item) => item.name)
          .join(", ")}.`
      );
      return;
    }

    try {
      await saveProduct.mutateAsync({
        id: product?.id,
        name,
        category,
        type,
        unit: type === "single" ? unit : "paket",
        price,
        description,
        active,
        components: type === "package" ? selectedComponents : [],
      });
      toast.success(product ? "Produk diperbarui" : "Produk ditambahkan", {
        description: name,
      });
      onSaved();
    } catch (mutationError) {
      showApiError(mutationError);
      if (mutationError instanceof Error) setError(mutationError.message);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{product ? "Ubah produk" : "Tambah produk"}</DialogTitle>
        <DialogDescription>
          Produk satuan punya stok sendiri. Paket berisi produk satuan dan
          ketersediaannya dihitung dari stok isi.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-name">Nama produk</Label>
          <Input
            id="product-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Donat atau Paket 6"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-category">Kategori</Label>
          <Input
            id="product-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Contoh: Donat"
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold text-foreground">Jenis produk</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setType("single")}
              disabled={typeLocked}
              className={cn(
                "rounded-lg border px-3 py-2.5 text-xs font-bold transition-colors",
                type === "single"
                  ? "border-brand bg-brand-soft text-brand-deep"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
                typeLocked && "cursor-not-allowed opacity-60"
              )}
            >
              Produk satuan
            </button>
            <button
              type="button"
              onClick={() => setType("package")}
              disabled={typeLocked}
              className={cn(
                "rounded-lg border px-3 py-2.5 text-xs font-bold transition-colors",
                type === "package"
                  ? "border-brand bg-brand-soft text-brand-deep"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
                typeLocked && "cursor-not-allowed opacity-60"
              )}
            >
              Paket
            </button>
          </div>
          {typeLocked ? (
            <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
              Jenis dan satuan dikunci karena produk sudah dipakai dalam transaksi
              atau masih memiliki stok.
            </p>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {type === "single" ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-unit">Satuan stok</Label>
              <Input
                id="product-unit"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                placeholder="buah, pcs, kotak"
                disabled={typeLocked}
              />
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-price">Harga jual</Label>
            <CurrencyInput
              id="product-price"
              value={price}
              onValueChange={setPrice}
            />
          </div>
        </div>

        {type === "package" ? (
          <div className="rounded-xl border border-dashed border-border bg-cream-muted/40 p-3">
            <p className="text-xs font-bold text-foreground">Isi paket</p>
            <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
              Tentukan jumlah tiap produk satuan. Atur 0 untuk mengeluarkan produk
              dari paket.
            </p>

            {singleProducts.length === 0 ? (
              <p className="mt-2 rounded-lg bg-card px-3 py-2 text-[0.8125rem] text-muted-foreground ring-1 ring-border">
                Belum ada produk satuan. Tambahkan produk satuan lebih dulu.
              </p>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                {singleProducts.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-lg bg-card px-3 py-2 ring-1 ring-border"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {item.name}
                      </p>
                      <p className="text-[0.75rem] text-muted-foreground">
                        {item.unit}
                        {!item.active
                          ? " · nonaktif, keluarkan dari paket"
                          : ""}
                      </p>
                    </div>
                    <QuantityStepper
                      value={components[item.id] ?? 0}
                      onChange={(value) =>
                        setComponents((current) => ({
                          ...current,
                          [item.id]: value,
                        }))
                      }
                      min={0}
                      max={99}
                      size="sm"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-description">Keterangan (opsional)</Label>
          <Textarea
            id="product-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Contoh: cocok untuk acara kantor."
            className="min-h-20"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-cream-muted/40 px-3.5 py-3">
          <div>
            <p className="text-xs font-bold text-foreground">Produk aktif</p>
            <p className="text-[0.8125rem] text-muted-foreground">
              Produk nonaktif tidak muncul saat penjualan.
            </p>
          </div>
          <Switch
            checked={active}
            onCheckedChange={setActive}
            disabled={activeLocked}
          />
        </div>

        {activeLocked ? (
          <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
            Produk tidak dapat dinonaktifkan karena masih dipakai paket aktif{" "}
            {packageUsing?.name}. Nonaktifkan paket tersebut lebih dulu.
          </p>
        ) : null}

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-medium text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Batal
        </Button>
        <Button
          type="button"
          onClick={handleSave}
          disabled={saveProduct.isPending}
        >
          {saveProduct.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : (
            <Cake size={16} />
          )}
          Simpan produk
        </Button>
      </DialogFooter>
    </>
  );
}
