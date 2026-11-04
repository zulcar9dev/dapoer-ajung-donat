import { format } from "date-fns";
import { countItemsByFlavor } from "./calc";
import { dayKey } from "./format";
import { createSeedData } from "./mock-data";
import type {
  ApiErrorCode,
  Expense,
  ExpenseInput,
  Flavor,
  FlavorInput,
  ID,
  LineInput,
  Order,
  OrderInput,
  OrderPayment,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductInput,
  Sale,
  SaleInput,
  SaleItem,
  Session,
  StockAdjustInput,
  StockAdjustment,
  StockShortage,
  StoreData,
  Topping,
  ToppingInput,
} from "./types";

const DEMO_EMAIL = "ajung@dapoer.id";
const DEMO_PASSWORD = "dapoer123";
const STORAGE_KEY = "dapoer_demo_db_v1";

const globalStore = globalThis as typeof globalThis & {
  __dapoerDb?: StoreData;
  __dapoerOffline?: boolean;
};

export class ApiError extends Error {
  code: ApiErrorCode;
  details?: unknown;

  constructor(code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
  }
}

function delay() {
  return new Promise((resolve) => {
    setTimeout(resolve, 220 + Math.random() * 300);
  });
}

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function isStoreData(value: unknown): value is StoreData {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Partial<StoreData>;

  return (
    typeof candidate.storeName === "string" &&
    Array.isArray(candidate.flavors) &&
    Array.isArray(candidate.toppings) &&
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.sales) &&
    Array.isArray(candidate.orders) &&
    Array.isArray(candidate.expenses) &&
    Array.isArray(candidate.adjustments) &&
    Boolean(candidate.stock) &&
    typeof candidate.stock === "object"
  );
}

function loadPersistedStore() {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    return isStoreData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function persistStore(store: StoreData) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Penyimpanan browser bisa penuh atau diblokir; demo tetap berjalan di memori.
  }
}

function db() {
  if (!globalStore.__dapoerDb) {
    globalStore.__dapoerDb = loadPersistedStore() ?? createSeedData();
  }

  return globalStore.__dapoerDb;
}

function isSimulatedOffline() {
  return globalStore.__dapoerOffline === true;
}

export function getOfflineSnapshot() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return isSimulatedOffline();
}

const connectivityListeners = new Set<() => void>();

function notifyConnectivity() {
  for (const listener of connectivityListeners) listener();
}

export function subscribeConnectivity(listener: () => void) {
  connectivityListeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      connectivityListeners.delete(listener);
    };
  }

  window.addEventListener("online", notifyConnectivity);
  window.addEventListener("offline", notifyConnectivity);

  return () => {
    connectivityListeners.delete(listener);
    window.removeEventListener("online", notifyConnectivity);
    window.removeEventListener("offline", notifyConnectivity);
  };
}

export function setSimulatedOffline(value: boolean) {
  globalStore.__dapoerOffline = value;
  notifyConnectivity();
}

function guardConnection() {
  if (getOfflineSnapshot()) {
    throw new ApiError(
      "OFFLINE",
      "Tidak ada koneksi internet. Perubahan belum tersimpan."
    );
  }
}

function guardRealConnection() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError(
      "OFFLINE",
      "Tidak ada koneksi internet. Perubahan belum tersimpan."
    );
  }
}

function invalid(message: string): never {
  throw new ApiError("VALIDATION", message);
}

function normalizeItems(store: StoreData, items: LineInput[]): SaleItem[] {
  if (!items.length) invalid("Tambahkan minimal satu produk.");

  return items.map((line) => {
    const product = store.products.find((item) => item.id === line.productId);

    if (!product) {
      throw new ApiError("NOT_FOUND", "Produk tidak ditemukan.");
    }

    if (!product.active) {
      invalid(`Produk "${product.name}" sedang tidak aktif.`);
    }

    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      invalid("Jumlah produk harus minimal 1.");
    }

    const required = product.donutCount * line.quantity;

    if (line.donuts.length !== required) {
      invalid(
        `${product.name} membutuhkan ${required} pilihan donat, saat ini ${line.donuts.length}.`
      );
    }

    const donuts = line.donuts.map((donut) => {
      const flavor = store.flavors.find((item) => item.id === donut.flavorId);

      if (!flavor) {
        throw new ApiError("NOT_FOUND", "Rasa donat tidak ditemukan.");
      }

      if (!flavor.active) {
        invalid(`Rasa "${flavor.name}" sedang tidak aktif.`);
      }

      const toppingIds = donut.toppingIds.filter((toppingId) =>
        store.toppings.some((topping) => topping.id === toppingId)
      );

      return { flavorId: donut.flavorId, toppingIds };
    });

    return {
      productId: product.id,
      productName: product.name,
      productType: product.type,
      unitPrice: product.price,
      quantity: line.quantity,
      donuts,
      lineTotal: product.price * line.quantity,
    };
  });
}

function neededByFlavor(items: SaleItem[]) {
  return countItemsByFlavor(items);
}

function checkAvailability(
  store: StoreData,
  needed: Record<ID, number>,
  extraAvailable: Record<ID, number> = {}
) {
  const shortages: StockShortage[] = [];

  for (const [flavorId, quantity] of Object.entries(needed)) {
    const available = (store.stock[flavorId] ?? 0) + (extraAvailable[flavorId] ?? 0);

    if (quantity > available) {
      const flavor = store.flavors.find((item) => item.id === flavorId);
      shortages.push({
        flavorId,
        flavorName: flavor?.name ?? "Rasa tidak dikenal",
        needed: quantity,
        available,
      });
    }
  }

  if (shortages.length) {
    throw new ApiError(
      "INSUFFICIENT_STOCK",
      "Stok donat tidak cukup. Periksa jumlah atau sesuaikan stok.",
      { shortages }
    );
  }
}

function applyStock(
  store: StoreData,
  changes: Record<ID, number>,
  reason: string,
  source: StockAdjustment["source"],
  refCode: string
) {
  const at = new Date().toISOString();

  for (const [flavorId, delta] of Object.entries(changes)) {
    if (!delta) continue;
    store.stock[flavorId] = (store.stock[flavorId] ?? 0) + delta;
    store.adjustments.unshift({
      id: makeId("adj"),
      at,
      flavorId,
      delta,
      reason,
      source,
      refCode,
    });
  }
}

function nextSaleCode(store: StoreData) {
  const today = dayKey(new Date());
  const count = store.sales.filter((sale) => dayKey(sale.at) === today).length;
  return `TRX-${format(new Date(), "ddMM")}-${String(count + 1).padStart(3, "0")}`;
}

function nextOrderCode(store: StoreData) {
  const today = dayKey(new Date());
  const count = store.orders.filter((order) => dayKey(order.createdAt) === today).length;
  return `PSN-${format(new Date(), "ddMM")}-${String(count + 1).padStart(3, "0")}`;
}

function totalsFromItems(items: SaleItem[]) {
  return {
    subtotal: items.reduce((total, item) => total + item.lineTotal, 0),
    donutCount: items.reduce((total, item) => total + item.donuts.length, 0),
  };
}

function validateOrderInput(store: StoreData, input: OrderInput) {
  const name = input.customerName.trim();

  if (name.length < 2) invalid("Nama pelanggan wajib diisi.");
  if (!input.scheduledAt) invalid("Waktu pesanan wajib diisi.");

  const scheduled = new Date(input.scheduledAt);
  if (Number.isNaN(scheduled.getTime())) invalid("Waktu pesanan tidak valid.");
  if (scheduled.getTime() < Date.now() - 5 * 60 * 1000) {
    invalid("Waktu pesanan tidak boleh di masa lalu.");
  }

  if (input.fulfillment === "delivery" && input.address.trim().length < 5) {
    invalid("Alamat pengiriman wajib diisi.");
  }

  if (input.shippingCharged < 0 || input.courierCost < 0) {
    invalid("Ongkos kirim dan biaya kurir tidak boleh negatif.");
  }

  if (input.fulfillment === "pickup") {
    input.shippingCharged = 0;
    input.courierCost = 0;
  }

  const items = normalizeItems(store, input.items);
  const totals = totalsFromItems(items);
  const total = totals.subtotal + input.shippingCharged;

  if (input.initialPayment && input.initialPayment.amount > total) {
    invalid("Pembayaran awal melebihi total pesanan.");
  }

  return { items, ...totals, total };
}

function paymentMethodValid(method: PaymentMethod) {
  return method === "cash" || method === "transfer" || method === "qris";
}

export const api = {
  async login(email: string, password: string): Promise<Session> {
    // Mode offline demo tidak boleh mengunci pengguna di luar aplikasi.
    guardRealConnection();
    await delay();

    if (
      email.trim().toLowerCase() !== DEMO_EMAIL ||
      password !== DEMO_PASSWORD
    ) {
      throw new ApiError(
        "INVALID_CREDENTIALS",
        "Email atau kata sandi tidak cocok. Gunakan akun demo di bawah."
      );
    }

    return {
      email: DEMO_EMAIL,
      name: "Ajung",
      storeName: "Dapoer Ajung",
    };
  },

  async getStore(): Promise<StoreData> {
    guardConnection();
    await delay();
    return clone(db());
  },

  async createSale(input: SaleInput): Promise<{ store: StoreData; sale: Sale }> {
    guardConnection();
    await delay();

    const store = db();
    const items = normalizeItems(store, input.items);
    const needed = neededByFlavor(items);
    checkAvailability(store, needed);

    const code = nextSaleCode(store);
    const totals = totalsFromItems(items);
    const sale: Sale = {
      id: makeId("sale"),
      code,
      at: new Date().toISOString(),
      items,
      total: totals.subtotal,
      donutCount: totals.donutCount,
      paymentMethod: input.paymentMethod,
      status: "completed",
      note: input.note?.trim() || undefined,
    };

    const changes: Record<ID, number> = {};
    for (const [flavorId, quantity] of Object.entries(needed)) {
      changes[flavorId] = -quantity;
    }

    applyStock(store, changes, "Penjualan langsung", "sale", code);
    store.sales.unshift(sale);

    persistStore(store);
    return { store: clone(store), sale: clone(sale) };
  },

  async cancelSale(saleId: ID): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const sale = store.sales.find((item) => item.id === saleId);

    if (!sale) throw new ApiError("NOT_FOUND", "Transaksi tidak ditemukan.");
    if (sale.status === "cancelled") {
      throw new ApiError("CONFLICT", "Transaksi ini sudah dibatalkan.");
    }

    const needed = neededByFlavor(sale.items);
    const changes: Record<ID, number> = {};
    for (const [flavorId, quantity] of Object.entries(needed)) {
      changes[flavorId] = quantity;
    }

    applyStock(store, changes, "Pembatalan penjualan", "sale-cancel", sale.code);
    sale.status = "cancelled";
    sale.cancelledAt = new Date().toISOString();

    persistStore(store);
    return { store: clone(store) };
  },

  async createOrder(input: OrderInput): Promise<{ store: StoreData; order: Order }> {
    guardConnection();
    await delay();

    const store = db();
    const { items, subtotal, donutCount, total } = validateOrderInput(store, input);
    const needed = neededByFlavor(items);
    checkAvailability(store, needed);

    const code = nextOrderCode(store);
    const payments: OrderPayment[] = [];

    if (input.initialPayment && input.initialPayment.amount > 0) {
      if (!paymentMethodValid(input.initialPayment.method)) {
        invalid("Metode pembayaran tidak valid.");
      }

      payments.push({
        id: makeId("pay"),
        at: new Date().toISOString(),
        amount: Math.round(input.initialPayment.amount),
        method: input.initialPayment.method,
      });
    }

    const order: Order = {
      id: makeId("order"),
      code,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      createdAt: new Date().toISOString(),
      scheduledAt: new Date(input.scheduledAt).toISOString(),
      fulfillment: input.fulfillment,
      address: input.fulfillment === "delivery" ? input.address.trim() : "",
      shippingCharged: Math.round(input.shippingCharged),
      courierCost: Math.round(input.courierCost),
      notes: input.notes.trim(),
      items,
      subtotal,
      total,
      donutCount,
      status: "new",
      payments,
    };

    const changes: Record<ID, number> = {};
    for (const [flavorId, quantity] of Object.entries(needed)) {
      changes[flavorId] = -quantity;
    }

    applyStock(store, changes, "Pesanan baru", "order", code);
    store.orders.unshift(order);

    persistStore(store);
    return { store: clone(store), order: clone(order) };
  },

  async updateOrder(
    orderId: ID,
    input: OrderInput
  ): Promise<{ store: StoreData; order: Order }> {
    guardConnection();
    await delay();

    const store = db();
    const order = store.orders.find((item) => item.id === orderId);

    if (!order) throw new ApiError("NOT_FOUND", "Pesanan tidak ditemukan.");
    if (order.status !== "new" && order.status !== "ready") {
      throw new ApiError("CONFLICT", "Pesanan yang sudah selesai tidak dapat diubah.");
    }

    const { items, subtotal, donutCount, total } = validateOrderInput(store, input);
    const paid = order.payments.reduce((sum, payment) => sum + payment.amount, 0);

    if (paid > total) {
      invalid("Total baru lebih kecil dari pembayaran yang sudah diterima.");
    }

    const oldNeeded = neededByFlavor(order.items);
    const newNeeded = neededByFlavor(items);
    const available: Record<ID, number> = {};
    const flavorIds = new Set([...Object.keys(oldNeeded), ...Object.keys(newNeeded)]);

    for (const flavorId of flavorIds) {
      available[flavorId] = (store.stock[flavorId] ?? 0) + (oldNeeded[flavorId] ?? 0);
    }

    checkAvailability(store, newNeeded, available);

    const changes: Record<ID, number> = {};
    for (const flavorId of flavorIds) {
      const delta = (oldNeeded[flavorId] ?? 0) - (newNeeded[flavorId] ?? 0);
      if (delta !== 0) changes[flavorId] = delta;
    }

    applyStock(store, changes, "Perubahan pesanan", "order-edit", order.code);

    order.customerName = input.customerName.trim();
    order.customerPhone = input.customerPhone.trim();
    order.scheduledAt = new Date(input.scheduledAt).toISOString();
    order.fulfillment = input.fulfillment;
    order.address = input.fulfillment === "delivery" ? input.address.trim() : "";
    order.shippingCharged = Math.round(input.shippingCharged);
    order.courierCost = Math.round(input.courierCost);
    order.notes = input.notes.trim();
    order.items = items;
    order.subtotal = subtotal;
    order.total = total;
    order.donutCount = donutCount;

    persistStore(store);
    return { store: clone(store), order: clone(order) };
  },

  async setOrderStatus(
    orderId: ID,
    status: OrderStatus,
    options?: { returnedByFlavor?: Record<ID, number> }
  ): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const order = store.orders.find((item) => item.id === orderId);

    if (!order) throw new ApiError("NOT_FOUND", "Pesanan tidak ditemukan.");
    if (order.status === status) return { store: clone(store) };

    const allowed: Record<OrderStatus, OrderStatus[]> = {
      new: ["ready", "completed", "cancelled"],
      ready: ["completed", "cancelled"],
      completed: [],
      cancelled: [],
    };

    if (!allowed[order.status].includes(status)) {
      throw new ApiError(
        "CONFLICT",
        `Status pesanan tidak dapat diubah dari ${order.status} ke ${status}.`
      );
    }

    if (status === "cancelled") {
      const ordered = countItemsByFlavor(order.items);
      const returned = options?.returnedByFlavor ?? ordered;
      const changes: Record<ID, number> = {};
      let totalReturned = 0;

      for (const [flavorId, quantity] of Object.entries(returned)) {
        const max = ordered[flavorId] ?? 0;
        const safe = Math.max(0, Math.min(max, Math.floor(quantity)));
        if (safe > 0) {
          changes[flavorId] = safe;
          totalReturned += safe;
        }
      }

      applyStock(store, changes, "Pembatalan pesanan", "order-cancel", order.code);
      order.status = "cancelled";
      order.cancelledAt = new Date().toISOString();
      order.returnedDonuts = totalReturned;
    } else if (status === "completed") {
      order.status = "completed";
      order.completedAt = new Date().toISOString();
    } else {
      order.status = status;
    }

    persistStore(store);
    return { store: clone(store) };
  },

  async addOrderPayment(
    orderId: ID,
    input: { amount: number; method: PaymentMethod }
  ): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const order = store.orders.find((item) => item.id === orderId);

    if (!order) throw new ApiError("NOT_FOUND", "Pesanan tidak ditemukan.");
    if (order.status === "cancelled") {
      throw new ApiError("CONFLICT", "Pesanan yang dibatalkan tidak menerima pembayaran.");
    }
    if (!paymentMethodValid(input.method)) invalid("Metode pembayaran tidak valid.");

    const amount = Math.round(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      invalid("Jumlah pembayaran harus lebih dari nol.");
    }

    const due = order.subtotal + order.shippingCharged;
    const paid = order.payments.reduce((sum, payment) => sum + payment.amount, 0);

    if (paid + amount > due) {
      invalid("Jumlah pembayaran melebihi sisa tagihan.");
    }

    order.payments.push({
      id: makeId("pay"),
      at: new Date().toISOString(),
      amount,
      method: input.method,
    });

    persistStore(store);
    return { store: clone(store) };
  },

  async adjustStock(input: StockAdjustInput): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const flavor = store.flavors.find((item) => item.id === input.flavorId);

    if (!flavor) throw new ApiError("NOT_FOUND", "Rasa tidak ditemukan.");
    if (!Number.isFinite(input.amount) || input.amount < 0) {
      invalid("Jumlah stok tidak valid.");
    }
    if (input.reason.trim().length < 3) invalid("Alasan penyesuaian wajib diisi.");

    const current = store.stock[flavor.id] ?? 0;
    const amount = Math.floor(input.amount);
    const delta =
      input.mode === "add" ? amount : input.mode === "remove" ? -amount : amount - current;

    if (current + delta < 0) {
      invalid("Stok tidak boleh kurang dari nol.");
    }

    if (delta === 0) return { store: clone(store) };

    store.stock[flavor.id] = current + delta;
    store.adjustments.unshift({
      id: makeId("adj"),
      at: new Date().toISOString(),
      flavorId: flavor.id,
      delta,
      reason: input.reason.trim(),
      source: "manual",
    });

    persistStore(store);
    return { store: clone(store) };
  },

  async saveProduct(input: ProductInput): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const name = input.name.trim();

    if (name.length < 2) invalid("Nama produk wajib diisi.");
    if (!Number.isFinite(input.price) || input.price <= 0) {
      invalid("Harga jual harus lebih dari nol.");
    }
    if (input.type === "package" && input.donutCount < 2) {
      invalid("Paket harus berisi minimal 2 donat.");
    }

    const product: Product = {
      id: input.id ?? makeId("prd"),
      name,
      type: input.type,
      donutCount: input.type === "single" ? 1 : Math.floor(input.donutCount),
      price: Math.round(input.price),
      description: input.description.trim(),
      active: input.active,
    };

    const index = store.products.findIndex((item) => item.id === product.id);
    if (index >= 0) {
      store.products[index] = product;
    } else {
      store.products.push(product);
    }

    persistStore(store);
    return { store: clone(store) };
  },

  async saveFlavor(input: FlavorInput): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const name = input.name.trim();

    if (name.length < 2) invalid("Nama rasa wajib diisi.");
    if (!/^#[0-9a-fA-F]{6}$/.test(input.color)) invalid("Warna rasa tidak valid.");

    const flavor: Flavor = {
      id: input.id ?? makeId("fla"),
      name,
      color: input.color,
      active: input.active,
    };

    const index = store.flavors.findIndex((item) => item.id === flavor.id);
    if (index >= 0) {
      store.flavors[index] = flavor;
    } else {
      store.flavors.push(flavor);
      store.stock[flavor.id] = 0;
    }

    persistStore(store);
    return { store: clone(store) };
  },

  async saveTopping(input: ToppingInput): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const name = input.name.trim();

    if (name.length < 2) invalid("Nama topping wajib diisi.");

    const topping: Topping = {
      id: input.id ?? makeId("top"),
      name,
      active: input.active,
    };

    const index = store.toppings.findIndex((item) => item.id === topping.id);
    if (index >= 0) {
      store.toppings[index] = topping;
    } else {
      store.toppings.push(topping);
    }

    persistStore(store);
    return { store: clone(store) };
  },

  async saveExpense(input: ExpenseInput): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const note = input.note.trim();

    if (!input.date) invalid("Tanggal biaya wajib diisi.");
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      invalid("Jumlah biaya harus lebih dari nol.");
    }
    if (note.length < 2) invalid("Keterangan biaya wajib diisi.");

    const expense: Expense = {
      id: input.id ?? makeId("exp"),
      date: input.date,
      amount: Math.round(input.amount),
      note,
      createdAt: new Date().toISOString(),
    };

    const index = store.expenses.findIndex((item) => item.id === expense.id);
    if (index >= 0) {
      store.expenses[index] = { ...store.expenses[index], ...expense };
    } else {
      store.expenses.unshift(expense);
    }

    persistStore(store);
    return { store: clone(store) };
  },

  async deleteExpense(expenseId: ID): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();

    const store = db();
    const exists = store.expenses.some((item) => item.id === expenseId);

    if (!exists) throw new ApiError("NOT_FOUND", "Biaya tidak ditemukan.");

    store.expenses = store.expenses.filter((item) => item.id !== expenseId);
    persistStore(store);
    return { store: clone(store) };
  },

  async resetDemo(): Promise<{ store: StoreData }> {
    guardConnection();
    await delay();
    globalStore.__dapoerDb = createSeedData();
    persistStore(globalStore.__dapoerDb);
    return { store: clone(globalStore.__dapoerDb) };
  },
};

export const demoCredentials = {
  email: DEMO_EMAIL,
  password: DEMO_PASSWORD,
};
