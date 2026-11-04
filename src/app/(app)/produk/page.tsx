"use client";

import { useState } from "react";
import {
  Cake,
  CircleNotch,
  PencilSimple,
  Plus,
  Sparkle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { FlavorDot, IconBubble } from "@/components/shared/flavor-dot";
import { CurrencyInput } from "@/components/shared/currency-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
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
  showApiError,
  useSaveFlavor,
  useSaveProduct,
  useSaveTopping,
  useStore,
} from "@/lib/hooks";
import { formatRupiah } from "@/lib/format";
import type {
  Flavor,
  Product,
  ProductType,
  Topping,
} from "@/lib/types";
import { cn } from "cn";

const PALETTE = [
  "#E3A94A",
  "#6B4226",
  "#C85C6A",
  "#EEC55B",
  "#7E8E21",
  "#8C6A4F",
  "#5B7FA6",
  "#8E6BB0",
  "#D07A3A",
  "#4E8C7A",
];

type TabValue = "products" | "flavors" | "toppings";

export default function ProdukPage() {
  const { data, isLoading, isError, refetch } = useStore();
  const [tab, setTab] = useState<TabValue>("products");

  const [productOpen, setProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [flavorOpen, setFlavorOpen] = useState(false);
  const [editingFlavor, setEditingFlavor] = useState<Flavor | null>(null);
  const [toppingOpen, setToppingOpen] = useState(false);
  const [editingTopping, setEditingTopping] = useState<Topping | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const saveProduct = useSaveProduct();
  const saveFlavor = useSaveFlavor();
  const saveTopping = useSaveTopping();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-11 w-72 rounded-xl" />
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

  const toggleFlavor = async (flavor: Flavor) => {
    setBusyId(flavor.id);
    try {
      await saveFlavor.mutateAsync({ ...flavor, active: !flavor.active });
      toast.success(flavor.active ? "Rasa dinonaktifkan" : "Rasa diaktifkan", {
        description: flavor.name,
      });
    } catch (error) {
      showApiError(error);
    } finally {
      setBusyId(null);
    }
  };

  const toggleTopping = async (topping: Topping) => {
    setBusyId(topping.id);
    try {
      await saveTopping.mutateAsync({ ...topping, active: !topping.active });
      toast.success(topping.active ? "Topping dinonaktifkan" : "Topping diaktifkan", {
        description: topping.name,
      });
    } catch (error) {
      showApiError(error);
    } finally {
      setBusyId(null);
    }
  };

  const openCreate = () => {
    if (tab === "products") {
      setEditingProduct(null);
      setProductOpen(true);
    } else if (tab === "flavors") {
      setEditingFlavor(null);
      setFlavorOpen(true);
    } else {
      setEditingTopping(null);
      setToppingOpen(true);
    }
  };

  const actionLabel =
    tab === "products"
      ? "Tambah produk"
      : tab === "flavors"
        ? "Tambah rasa"
        : "Tambah topping";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kelola"
        title="Produk & rasa"
        description="Atur produk yang dijual, daftar rasa donat, dan pilihan topping."
        actions={
          <Button type="button" onClick={openCreate}>
            <Plus size={16} weight="bold" />
            {actionLabel}
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)}>
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="products">Produk</TabsTrigger>
          <TabsTrigger value="flavors">Rasa</TabsTrigger>
          <TabsTrigger value="toppings">Topping</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="mt-3">
          {data.products.length === 0 ? (
            <EmptyState
              icon={Cake}
              title="Belum ada produk"
              description="Tambahkan donat satuan atau paket untuk mulai berjualan."
              action={
                <Button type="button" variant="outline" onClick={openCreate}>
                  <Plus size={16} />
                  Tambah produk
                </Button>
              }
            />
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {data.products.map((product) => (
                <div
                  key={product.id}
                  className={cn(
                    "flex flex-col rounded-2xl border border-border bg-card p-4",
                    !product.active && "opacity-70"
                  )}
                >
                  <div className="flex items-start justify-between">
                    <IconBubble
                      icon={Cake}
                      tone={product.active ? "brand" : "cocoa"}
                    />
                    <Switch
                      checked={product.active}
                      onCheckedChange={() => toggleProduct(product)}
                      disabled={busyId === product.id}
                      aria-label={`Aktifkan ${product.name}`}
                    />
                  </div>

                  <p className="mt-3 font-heading text-sm font-bold text-foreground">
                    {product.name}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-cream-muted px-2 py-0.5 text-[0.62rem] font-bold text-cocoa">
                      {product.type === "single"
                        ? "Donat satuan"
                        : `Paket ${product.donutCount} donat`}
                    </span>
                    {!product.active ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[0.62rem] font-bold text-muted-foreground">
                        Nonaktif
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-2 line-clamp-2 min-h-8 text-[0.66rem] leading-relaxed text-muted-foreground">
                    {product.description || "Tanpa keterangan."}
                  </p>

                  <div className="mt-3 flex items-end justify-between border-t border-border pt-3">
                    <div>
                      <p className="text-[0.58rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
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
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="flavors" className="mt-3">
          {data.flavors.length === 0 ? (
            <EmptyState
              icon={Cake}
              title="Belum ada rasa"
              description="Tambahkan rasa donat agar bisa dipilih saat penjualan."
            />
          ) : (
            <div className="divide-y divide-border/70 rounded-2xl border border-border bg-card">
              {data.flavors.map((flavor) => (
                <div
                  key={flavor.id}
                  className={cn(
                    "flex items-center gap-3 p-3.5",
                    !flavor.active && "opacity-70"
                  )}
                >
                  <span
                    className="size-9 shrink-0 rounded-full ring-2 ring-white/80"
                    style={{ backgroundColor: flavor.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground">
                      {flavor.name}
                    </p>
                    <p className="text-[0.64rem] text-muted-foreground">
                      Stok {data.stock[flavor.id] ?? 0} donat
                      {!flavor.active ? " · nonaktif" : ""}
                    </p>
                  </div>
                  <Switch
                    checked={flavor.active}
                    onCheckedChange={() => toggleFlavor(flavor)}
                    disabled={busyId === flavor.id}
                    aria-label={`Aktifkan ${flavor.name}`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setEditingFlavor(flavor);
                      setFlavorOpen(true);
                    }}
                    aria-label={`Ubah ${flavor.name}`}
                  >
                    <PencilSimple size={15} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="toppings" className="mt-3">
          {data.toppings.length === 0 ? (
            <EmptyState
              icon={Sparkle}
              title="Belum ada topping"
              description="Tambahkan topping agar bisa dipilih per donat."
            />
          ) : (
            <div className="divide-y divide-border/70 rounded-2xl border border-border bg-card">
              {data.toppings.map((topping) => (
                <div
                  key={topping.id}
                  className={cn(
                    "flex items-center gap-3 p-3.5",
                    !topping.active && "opacity-70"
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[#7c5a12]">
                    <Sparkle size={17} weight="duotone" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground">
                      {topping.name}
                    </p>
                    <p className="text-[0.64rem] text-muted-foreground">
                      Harga sudah termasuk donat
                      {!topping.active ? " · nonaktif" : ""}
                    </p>
                  </div>
                  <Switch
                    checked={topping.active}
                    onCheckedChange={() => toggleTopping(topping)}
                    disabled={busyId === topping.id}
                    aria-label={`Aktifkan ${topping.name}`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setEditingTopping(topping);
                      setToppingOpen(true);
                    }}
                    aria-label={`Ubah ${topping.name}`}
                  >
                    <PencilSimple size={15} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
        Produk yang pernah dipakai dalam transaksi tidak dihapus permanen. Gunakan
        sakelar aktif untuk menyembunyikannya tanpa merusak riwayat.
      </p>

      <ProductDialog
        open={productOpen}
        onOpenChange={setProductOpen}
        product={editingProduct}
      />
      <FlavorDialog
        open={flavorOpen}
        onOpenChange={setFlavorOpen}
        flavor={editingFlavor}
      />
      <ToppingDialog
        open={toppingOpen}
        onOpenChange={setToppingOpen}
        topping={editingTopping}
      />
    </div>
  );
}

function ProductDialog({
  open,
  onOpenChange,
  product,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open ? (
          <ProductForm
            key={product?.id ?? "new"}
            product={product}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ProductForm({
  product,
  onCancel,
  onSaved,
}: {
  product: Product | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveProduct = useSaveProduct();
  const [name, setName] = useState(product?.name ?? "");
  const [type, setType] = useState<ProductType>(product?.type ?? "single");
  const [donutCount, setDonutCount] = useState(product?.donutCount ?? 6);
  const [price, setPrice] = useState(product?.price ?? 0);
  const [description, setDescription] = useState(product?.description ?? "");
  const [active, setActive] = useState(product?.active ?? true);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);

    if (name.trim().length < 2) {
      setError("Nama produk wajib diisi.");
      return;
    }
    if (price <= 0) {
      setError("Harga jual harus lebih dari nol.");
      return;
    }
    if (type === "package" && donutCount < 2) {
      setError("Paket harus berisi minimal 2 donat.");
      return;
    }

    try {
      await saveProduct.mutateAsync({
        id: product?.id,
        name,
        type,
        donutCount: type === "single" ? 1 : donutCount,
        price,
        description,
        active,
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
          Produk menentukan harga jual. Rasa dipilih saat transaksi.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-name">Nama produk</Label>
          <Input
            id="product-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Paket 6"
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold text-foreground">Jenis produk</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setType("single")}
              className={cn(
                "rounded-lg border px-3 py-2.5 text-xs font-bold transition-colors",
                type === "single"
                  ? "border-brand bg-brand-soft text-brand-deep"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              Donat satuan
            </button>
            <button
              type="button"
              onClick={() => setType("package")}
              className={cn(
                "rounded-lg border px-3 py-2.5 text-xs font-bold transition-colors",
                type === "package"
                  ? "border-brand bg-brand-soft text-brand-deep"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              Paket
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {type === "package" ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-count">Isi donat</Label>
              <Input
                id="product-count"
                type="number"
                min={2}
                max={100}
                value={donutCount}
                onChange={(event) =>
                  setDonutCount(Math.max(2, Number(event.target.value) || 2))
                }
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
            <p className="text-[0.64rem] text-muted-foreground">
              Produk nonaktif tidak muncul saat penjualan.
            </p>
          </div>
          <Switch checked={active} onCheckedChange={setActive} />
        </div>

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

function FlavorDialog({
  open,
  onOpenChange,
  flavor,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flavor: Flavor | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <FlavorForm
            key={flavor?.id ?? "new"}
            flavor={flavor}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FlavorForm({
  flavor,
  onCancel,
  onSaved,
}: {
  flavor: Flavor | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveFlavor = useSaveFlavor();
  const [name, setName] = useState(flavor?.name ?? "");
  const [color, setColor] = useState(flavor?.color ?? PALETTE[0]);
  const [active, setActive] = useState(flavor?.active ?? true);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);

    if (name.trim().length < 2) {
      setError("Nama rasa wajib diisi.");
      return;
    }

    try {
      await saveFlavor.mutateAsync({ id: flavor?.id, name, color, active });
      toast.success(flavor ? "Rasa diperbarui" : "Rasa ditambahkan", {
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
        <DialogTitle>{flavor ? "Ubah rasa" : "Tambah rasa"}</DialogTitle>
        <DialogDescription>
          Warna membantu membedakan rasa di daftar stok dan keranjang.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-cream-muted/40 p-3">
          <FlavorDot color={color} size="lg" className="size-10" />
          <div>
            <p className="text-sm font-bold text-foreground">
              {name.trim() || "Nama rasa"}
            </p>
            <p className="text-[0.64rem] text-muted-foreground">
              Pratinjau warna rasa
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="flavor-name">Nama rasa</Label>
          <Input
            id="flavor-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Cokelat Klasik"
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold text-foreground">Warna</p>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`Pilih warna ${swatch}`}
                className={cn(
                  "size-8 rounded-full ring-2 ring-offset-2 ring-offset-card transition-transform",
                  color === swatch ? "ring-brand-deep" : "ring-transparent"
                )}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-cream-muted/40 px-3.5 py-3">
          <div>
            <p className="text-xs font-bold text-foreground">Rasa aktif</p>
            <p className="text-[0.64rem] text-muted-foreground">
              Rasa nonaktif tidak muncul saat penjualan.
            </p>
          </div>
          <Switch checked={active} onCheckedChange={setActive} />
        </div>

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
        <Button type="button" onClick={handleSave} disabled={saveFlavor.isPending}>
          {saveFlavor.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : null}
          Simpan rasa
        </Button>
      </DialogFooter>
    </>
  );
}

function ToppingDialog({
  open,
  onOpenChange,
  topping,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topping: Topping | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <ToppingForm
            key={topping?.id ?? "new"}
            topping={topping}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ToppingForm({
  topping,
  onCancel,
  onSaved,
}: {
  topping: Topping | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveTopping = useSaveTopping();
  const [name, setName] = useState(topping?.name ?? "");
  const [active, setActive] = useState(topping?.active ?? true);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);

    if (name.trim().length < 2) {
      setError("Nama topping wajib diisi.");
      return;
    }

    try {
      await saveTopping.mutateAsync({ id: topping?.id, name, active });
      toast.success(topping ? "Topping diperbarui" : "Topping ditambahkan", {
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
        <DialogTitle>{topping ? "Ubah topping" : "Tambah topping"}</DialogTitle>
        <DialogDescription>
          Harga topping sudah termasuk harga donat, jadi tidak menambah total.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="topping-name">Nama topping</Label>
          <Input
            id="topping-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Keju Parut"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-cream-muted/40 px-3.5 py-3">
          <div>
            <p className="text-xs font-bold text-foreground">Topping aktif</p>
            <p className="text-[0.64rem] text-muted-foreground">
              Topping nonaktif tidak muncul saat memilih donat.
            </p>
          </div>
          <Switch checked={active} onCheckedChange={setActive} />
        </div>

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
        <Button type="button" onClick={handleSave} disabled={saveTopping.isPending}>
          {saveTopping.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : (
            <Sparkle size={16} />
          )}
          Simpan topping
        </Button>
      </DialogFooter>
    </>
  );
}
