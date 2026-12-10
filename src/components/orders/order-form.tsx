"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarBlank,
  CircleNotch,
  ClipboardText,
  Notebook,
  ShoppingBagOpen,
  Storefront,
  Truck,
  User,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { ProductPicker } from "@/components/sales/product-picker";
import { CartLines } from "@/components/sales/cart-lines";
import { CurrencyInput } from "@/components/shared/currency-input";
import { PaymentMethodPicker } from "@/components/shared/payment-method-picker";
import { StockConflictDialog } from "@/components/shared/stock-conflict-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  getShortages,
  showApiError,
  useCreateOrder,
  useUpdateOrder,
} from "@/lib/hooks";
import {
  cartItemCount,
  cartRequirements,
  cartSubtotal,
  itemRequirements,
} from "@/lib/calc";
import {
  dayKey,
  formatRupiah,
  formatTime,
  parseWitaDateTime,
} from "@/lib/format";
import type {
  CartLine,
  Fulfillment,
  Order,
  OrderInput,
  PaymentMethod,
  Product,
  SaleItem,
  StockShortage,
  StoreData,
} from "@/lib/types";
import { cn } from "cn";

function makeLineId() {
  return `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function itemsToLines(items: SaleItem[]): CartLine[] {
  return items.map((item) => ({
    id: makeLineId(),
    productId: item.productId,
    quantity: item.quantity,
  }));
}

function defaultSchedule() {
  const target = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const [hour] = formatTime(target).split(":").map(Number);

  if (hour >= 21) {
    const tomorrow = new Date(target.getTime() + 24 * 60 * 60 * 1000);
    return { date: dayKey(tomorrow), time: "09:00" };
  }

  return {
    date: dayKey(target),
    time: `${String(hour).padStart(2, "0")}:00`,
  };
}

type FormErrors = Partial<
  Record<"name" | "schedule" | "address" | "items" | "payment", string>
>;

export function OrderForm({
  store,
  order,
  mode,
}: {
  store: StoreData;
  order?: Order;
  mode: "create" | "edit";
}) {
  const router = useRouter();
  const createOrder = useCreateOrder();
  const updateOrder = useUpdateOrder();

  const initialSchedule = order
    ? {
        date: dayKey(order.scheduledAt),
        time: formatTime(order.scheduledAt),
      }
    : defaultSchedule();

  const [customerName, setCustomerName] = useState(order?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(order?.customerPhone ?? "");
  const [date, setDate] = useState(initialSchedule.date);
  const [time, setTime] = useState(initialSchedule.time);
  const [fulfillment, setFulfillment] = useState<Fulfillment>(
    order?.fulfillment ?? "pickup"
  );
  const [address, setAddress] = useState(order?.address ?? "");
  const [shippingCharged, setShippingCharged] = useState(
    order?.shippingCharged ?? 0
  );
  const [courierCost, setCourierCost] = useState(order?.courierCost ?? 0);
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [lines, setLines] = useState<CartLine[]>(
    order ? itemsToLines(order.items) : []
  );
  const [initialPayment, setInitialPayment] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [kanalId, setKanalId] = useState(order?.kanalId ?? "");

  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [shortages, setShortages] = useState<StockShortage[]>([]);
  const [conflictOpen, setConflictOpen] = useState(false);

  const kanalAktif = store.kanalPenjualan.filter((item) => item.aktif);
  const products = useMemo(() => {
    if (!kanalId) return store.products;
    const hargaKanal = new Map<string, number>();
    for (const row of store.hargaKanalDashboard) {
      if (row.kanalId === kanalId && row.aktif && row.valid) {
        hargaKanal.set(row.produkId, row.hargaBayar);
      }
    }
    if (hargaKanal.size === 0) return store.products;
    return store.products.map((product) => {
      const harga = hargaKanal.get(product.id);
      return harga !== undefined ? { ...product, price: harga } : product;
    });
  }, [store, kanalId]);
  const subtotal = cartSubtotal(products, lines);
  const itemCount = cartItemCount(lines);
  const total = subtotal + (fulfillment === "delivery" ? shippingCharged : 0);
  const kanalPilihan = kanalAktif.find((item) => item.id === kanalId) ?? null;
  const feeEstimasi = kanalPilihan
    ? lines.reduce((sum, line) => {
        const product = products.find((item) => item.id === line.productId);
        if (!product) return sum;
        return (
          sum +
          Math.round(
            (product.price * line.quantity * Number(kanalPilihan.feePersen)) / 100
          ) +
          kanalPilihan.feeTetap * line.quantity
        );
      }, 0)
    : 0;
  const pending = createOrder.isPending || updateOrder.isPending;

  // Stok pesanan lama sudah terpotong, jadi picker hanya perlu menahan
  // tambahan kebutuhan keranjang di atas pesanan awal.
  const pickerReserved = useMemo(() => {
    const cartNeeds = cartRequirements(products, lines);
    const originalNeeds = order ? itemRequirements(order.items) : {};
    const productIds = new Set([
      ...Object.keys(cartNeeds),
      ...Object.keys(originalNeeds),
    ]);

    return Object.fromEntries(
      [...productIds].map((productId) => [
        productId,
        (cartNeeds[productId] ?? 0) - (originalNeeds[productId] ?? 0),
      ])
    );
  }, [products, lines, order]);

  const addProduct = (product: Product) => {
    setLines((current) => {
      const existing = current.find((line) => line.productId === product.id);

      if (existing) {
        return current.map((line) =>
          line.id === existing.id ? { ...line, quantity: line.quantity + 1 } : line
        );
      }

      return [...current, { id: makeLineId(), productId: product.id, quantity: 1 }];
    });
    setErrors((current) => ({ ...current, items: undefined }));
  };

  const handleQuantityChange = (lineId: string, quantity: number) => {
    setLines(
      lines.map((line) => (line.id === lineId ? { ...line, quantity } : line))
    );
  };

  const validate = () => {
    const next: FormErrors = {};
    const scheduled = parseWitaDateTime(date, time);

    if (customerName.trim().length < 2) {
      next.name = "Nama pelanggan wajib diisi.";
    }

    if (!date || !time || Number.isNaN(scheduled.getTime())) {
      next.schedule = "Tanggal dan jam pesanan wajib diisi.";
    } else if (scheduled.getTime() < Date.now() - 5 * 60 * 1000) {
      next.schedule = "Waktu pesanan tidak boleh di masa lalu.";
    }

    if (fulfillment === "delivery" && address.trim().length < 5) {
      next.address = "Alamat pengiriman wajib diisi.";
    }

    if (!lines.length) {
      next.items = "Tambahkan minimal satu produk.";
    }

    if (mode === "create" && initialPayment > total) {
      next.payment = "Pembayaran awal melebihi total pesanan.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    setFormError(null);

    if (!validate()) return;

    const scheduled = parseWitaDateTime(date, time);
    const input: OrderInput = {
      customerName,
      customerPhone,
      scheduledAt: scheduled.toISOString(),
      fulfillment,
      address,
      shippingCharged: fulfillment === "delivery" ? shippingCharged : 0,
      courierCost: fulfillment === "delivery" ? courierCost : 0,
      notes,
      items: lines.map((line) => ({
        productId: line.productId,
        quantity: line.quantity,
      })),
      kanalId: kanalId || null,
      initialPayment:
        mode === "create" && initialPayment > 0
          ? { amount: initialPayment, method: paymentMethod }
          : undefined,
    };

    try {
      if (mode === "create") {
        const result = await createOrder.mutateAsync(input);
        toast.success("Pesanan dibuat", {
          description: "Stok produk sudah dipesan untuk pesanan ini.",
        });
        router.push(`/pesanan/${result.order.id}`);
      } else if (order) {
        await updateOrder.mutateAsync({ orderId: order.id, input });
        toast.success("Pesanan diperbarui", {
          description: "Stok lama dilepas dan stok baru sudah dialokasikan.",
        });
        router.push(`/pesanan/${order.id}`);
      }
    } catch (error) {
      const list = getShortages(error);
      if (list.length) {
        setShortages(list);
        setConflictOpen(true);
        return;
      }

      if (error instanceof Error) setFormError(error.message);
      showApiError(error);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Pesanan"
        title={mode === "create" ? "Buat pesanan" : "Ubah pesanan"}
        description={
          mode === "create"
            ? "Catat pesanan untuk diambil atau dikirim pada waktu mendatang."
            : "Perubahan akan mengganti alokasi stok lama dengan yang baru."
        }
        actions={
          <Button
            type="button"
            variant="outline"
            render={
              <Link href={order ? `/pesanan/${order.id}` : "/pesanan"} />
            }
          >
            Batal
          </Button>
        }
      />

      {formError ? (
        <div className="rounded-xl border border-brick/20 bg-brick-soft px-4 py-3 text-xs font-medium text-brick">
          {formError}
        </div>
      ) : null}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start"
      >
        <div className="flex flex-col gap-4">
          <Section
            icon={User}
            title="Pelanggan"
            description="Nama wajib diisi. Nomor HP membantu saat pesanan siap."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="customer-name">Nama pelanggan</Label>
                <Input
                  id="customer-name"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Contoh: Bu Rina"
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name ? (
                  <p className="text-xs font-medium text-brick">{errors.name}</p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="customer-phone">Nomor HP (opsional)</Label>
                <Input
                  id="customer-phone"
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="08xx xxxx xxxx"
                  inputMode="tel"
                />
              </div>
            </div>

            <div className="mt-3 flex max-w-sm flex-col gap-1.5">
              <Label htmlFor="order-kanal">Sumber penjualan (kanal)</Label>
              <select
                id="order-kanal"
                value={kanalId}
                onChange={(event) => setKanalId(event.target.value)}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
              >
                <option value="">Langsung (harga normal)</option>
                {kanalAktif.map((kanal) => (
                  <option key={kanal.id} value={kanal.id}>
                    {kanal.nama} — fee {kanal.feePersen}%
                    {kanal.feeTetap > 0
                      ? ` + Rp ${kanal.feeTetap.toLocaleString("id-ID")}`
                      : ""}
                  </option>
                ))}
              </select>
              <p className="text-[0.75rem] text-muted-foreground">
                Produk dengan baris kanal memakai harga bayar kanal; fee
                tercatat otomatis di pesanan.
              </p>
            </div>
          </Section>

          <Section
            icon={CalendarBlank}
            title="Waktu & pemenuhan"
            description="Tentukan kapan pesanan harus siap dan cara pemenuhannya."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="order-date">Tanggal</Label>
                <Input
                  id="order-date"
                  type="date"
                  value={date}
                  min={dayKey(new Date())}
                  onChange={(event) => setDate(event.target.value)}
                  aria-invalid={Boolean(errors.schedule)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="order-time">Jam</Label>
                <Input
                  id="order-time"
                  type="time"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  aria-invalid={Boolean(errors.schedule)}
                />
              </div>
            </div>
            {errors.schedule ? (
              <p className="mt-1.5 text-xs font-medium text-brick">
                {errors.schedule}
              </p>
            ) : null}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFulfillment("pickup")}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left text-xs font-bold transition-colors",
                  fulfillment === "pickup"
                    ? "border-brand bg-brand-soft text-brand-deep"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <Storefront size={19} weight={fulfillment === "pickup" ? "fill" : "regular"} />
                Diambil sendiri
              </button>
              <button
                type="button"
                onClick={() => setFulfillment("delivery")}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left text-xs font-bold transition-colors",
                  fulfillment === "delivery"
                    ? "border-brand bg-brand-soft text-brand-deep"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <Truck size={19} weight={fulfillment === "delivery" ? "fill" : "regular"} />
                Dikirim kurir
              </button>
            </div>

            {fulfillment === "delivery" ? (
              <div className="mt-3 flex flex-col gap-3 rounded-xl border border-dashed border-border bg-cream-muted/40 p-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="order-address">Alamat pengiriman</Label>
                  <Textarea
                    id="order-address"
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    placeholder="Tulis alamat lengkap dan patokan."
                    className="min-h-20 bg-card"
                    aria-invalid={Boolean(errors.address)}
                  />
                  {errors.address ? (
                    <p className="text-xs font-medium text-brick">{errors.address}</p>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="shipping-charged">Ongkir dibayar pelanggan</Label>
                    <CurrencyInput
                      id="shipping-charged"
                      value={shippingCharged}
                      onValueChange={setShippingCharged}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="courier-cost">Biaya kurir</Label>
                    <CurrencyInput
                      id="courier-cost"
                      value={courierCost}
                      onValueChange={setCourierCost}
                    />
                  </div>
                </div>
                <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
                  Ongkir pelanggan masuk ke omzet. Biaya kurir dicatat terpisah
                  sebagai biaya.
                </p>
              </div>
            ) : null}
          </Section>

          <Section
            icon={ShoppingBagOpen}
            title="Item pesanan"
            description="Pilih produk satuan atau paket, lalu atur jumlahnya."
          >
            <ProductPicker
              products={products}
              stocks={store.stocks}
              reserved={pickerReserved}
              onSelect={addProduct}
            />

            {errors.items ? (
              <p className="mt-2 text-xs font-medium text-brick">{errors.items}</p>
            ) : null}

            <div className="mt-3 border-t border-dashed border-border pt-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold text-foreground">
                  Item dipilih
                </p>
                <p className="text-[0.8125rem] text-muted-foreground">
                  {lines.length} baris · {itemCount} item
                </p>
              </div>
              <CartLines
                lines={lines}
                products={products}
                onQuantityChange={handleQuantityChange}
                onRemove={(lineId) =>
                  setLines(lines.filter((line) => line.id !== lineId))
                }
                disabled={pending}
              />
            </div>
          </Section>

          <Section
            icon={Notebook}
            title="Catatan"
            description="Opsional. Misalnya ucapan, permintaan khusus, atau patokan alamat."
          >
            <Textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Contoh: tulis ucapan selamat ulang tahun."
            />
          </Section>
        </div>

        <aside className="lg:sticky lg:top-6">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
            <div className="flex items-center gap-2">
              <ClipboardText size={18} className="text-brand-deep" />
              <h2 className="font-heading text-sm font-bold text-foreground">
                Ringkasan pesanan
              </h2>
            </div>

            <dl className="mt-3 flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Subtotal produk</dt>
                <dd className="money font-semibold text-foreground">
                  {formatRupiah(subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Ongkir pelanggan</dt>
                <dd className="money font-semibold text-foreground">
                  {formatRupiah(fulfillment === "delivery" ? shippingCharged : 0)}
                </dd>
              </div>
              {kanalPilihan ? (
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">
                    Fee {kanalPilihan.nama} (estimasi)
                  </dt>
                  <dd className="money font-semibold text-brick">
                    −{formatRupiah(feeEstimasi)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between border-t border-border pt-2">
                <dt className="text-sm font-bold text-foreground">Total</dt>
                <dd className="money text-lg font-extrabold text-brand-deep">
                  {formatRupiah(total)}
                </dd>
              </div>
            </dl>

            {mode === "create" ? (
              <div className="mt-4 border-t border-dashed border-border pt-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="initial-payment" className="text-xs">
                    Pembayaran awal
                  </Label>
                  <span className="text-[0.75rem] text-muted-foreground">
                    Opsional
                  </span>
                </div>
                <CurrencyInput
                  id="initial-payment"
                  value={initialPayment}
                  onValueChange={setInitialPayment}
                  className="mt-1.5"
                />
                {errors.payment ? (
                  <p className="mt-1.5 text-xs font-medium text-brick">
                    {errors.payment}
                  </p>
                ) : null}

                {initialPayment > 0 ? (
                  <>
                    <div className="mt-2">
                      <PaymentMethodPicker
                        value={paymentMethod}
                        onChange={setPaymentMethod}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between rounded-lg bg-cream-muted/60 px-3 py-2 text-xs">
                      <span className="text-muted-foreground">Sisa tagihan</span>
                      <span className="money font-bold text-foreground">
                        {formatRupiah(Math.max(0, total - initialPayment))}
                      </span>
                    </div>
                  </>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 rounded-xl bg-cream-muted/60 px-3.5 py-3 text-[0.8125rem] leading-relaxed text-muted-foreground">
                Pembayaran dicatat dari halaman rincian pesanan agar riwayatnya
                tetap rapi.
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={pending}
              className="mt-4 w-full justify-center"
            >
              {pending ? (
                <>
                  <CircleNotch size={17} className="animate-spin" />
                  Menyimpan…
                </>
              ) : mode === "create" ? (
                "Simpan pesanan"
              ) : (
                "Simpan perubahan"
              )}
            </Button>

            <p className="mt-2 text-center text-[0.75rem] leading-relaxed text-muted-foreground">
              Stok produk langsung dipesan saat pesanan disimpan.
            </p>
          </div>
        </aside>

        <div className="h-20 lg:hidden" />
      </form>

      <div
        className="fixed inset-x-0 z-30 px-4 md:hidden"
        style={{ bottom: "calc(66px + env(safe-area-inset-bottom))" }}
      >
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-brand-deep py-2 pr-2 pl-4 text-cream shadow-lifted">
          <div>
            <p className="text-[0.75rem] font-bold tracking-[0.12em] text-cream/60 uppercase">
              Total pesanan
            </p>
            <p className="money text-sm font-extrabold">{formatRupiah(total)}</p>
          </div>
          <Button
            type="button"
            variant="gold"
            onClick={() => void handleSubmit()}
            disabled={pending}
            className="shrink-0"
          >
            {pending ? (
              <CircleNotch size={16} className="animate-spin" />
            ) : (
              <ClipboardText size={16} />
            )}
            {mode === "create" ? "Simpan" : "Simpan ubah"}
          </Button>
        </div>
      </div>

      <StockConflictDialog
        open={conflictOpen}
        onOpenChange={setConflictOpen}
        shortages={shortages}
      />
    </div>
  );
}

function Section({
  icon: IconComponent,
  title,
  description,
  children,
}: {
  icon: typeof User;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
          <IconComponent size={18} weight="duotone" />
        </span>
        <div>
          <h2 className="font-heading text-sm font-bold text-foreground">{title}</h2>
          <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
