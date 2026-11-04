import { addDays, set, startOfDay, subHours } from "date-fns";
import { dayKey } from "./format";
import type {
  DonutSelection,
  Expense,
  Flavor,
  Order,
  OrderPayment,
  OrderStatus,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  StockAdjustment,
  StoreData,
  Topping,
} from "./types";

const FLAVORS: Flavor[] = [
  { id: "fla-original", name: "Original Gula", color: "#E3A94A", active: true },
  { id: "fla-cokelat", name: "Cokelat Klasik", color: "#6B4226", active: true },
  { id: "fla-stroberi", name: "Stroberi", color: "#C85C6A", active: true },
  { id: "fla-keju", name: "Keju", color: "#EEC55B", active: true },
  { id: "fla-matcha", name: "Matcha", color: "#7E8E21", active: true },
  { id: "fla-tiramisu", name: "Tiramisu", color: "#8C6A4F", active: true },
];

const TOPPINGS: Topping[] = [
  { id: "top-gula", name: "Gula Halus", active: true },
  { id: "top-cokelat", name: "Cokelat Serut", active: true },
  { id: "top-keju", name: "Keju Parut", active: true },
  { id: "top-kacang", name: "Kacang Cincang", active: true },
  { id: "top-sprinkle", name: "Sprinkle Warna", active: true },
  { id: "top-oreo", name: "Oreo Remah", active: true },
  { id: "top-selai", name: "Selai Stroberi", active: true },
];

const PRODUCTS: Product[] = [
  {
    id: "prd-satuan",
    name: "Donat Satuan",
    type: "single",
    donutCount: 1,
    price: 8000,
    description: "Satu donat polos dengan rasa dan topping pilihan.",
    active: true,
  },
  {
    id: "prd-paket-4",
    name: "Paket 4",
    type: "package",
    donutCount: 4,
    price: 30000,
    description: "Empat donat, bebas pilih rasa.",
    active: true,
  },
  {
    id: "prd-paket-6",
    name: "Paket 6",
    type: "package",
    donutCount: 6,
    price: 44000,
    description: "Enam donat untuk ngobrol sore.",
    active: true,
  },
  {
    id: "prd-paket-12",
    name: "Paket 12",
    type: "package",
    donutCount: 12,
    price: 84000,
    description: "Dua belas donat, cocok untuk acara kecil.",
    active: true,
  },
  {
    id: "prd-paket-24",
    name: "Paket Kantor 24",
    type: "package",
    donutCount: 24,
    price: 158000,
    description: "Dua puluh empat donat untuk rapat atau syukuran.",
    active: true,
  },
];

const CUSTOMER_NAMES = [
  "Bu Rina",
  "Pak Dedi",
  "Mbak Sari",
  "Kantor Bumi",
  "Bu Tuti",
  "Pak Hendra",
  "Ibu Ratna",
  "Kak Nia",
  "Mas Bagas",
  "Bu Wulan",
];

const EXPENSE_NOTES = [
  "Gas elpiji",
  "Gula & tepung",
  "Kotak kemasan",
  "Listrik toko",
  "Parkir & bensin",
  "Sabun dan lap",
  "Es batu & pelengkap",
];

const FLAVOR_WEIGHTS = [30, 22, 15, 14, 10, 9];
const PRODUCT_IDS = ["prd-satuan", "prd-satuan", "prd-satuan", "prd-paket-6", "prd-paket-6", "prd-paket-4", "prd-paket-12", "prd-paket-24"];
const METHODS: PaymentMethod[] = ["cash", "cash", "cash", "qris", "qris", "transfer"];

function mulberry32(seed: number) {
  let value = seed;

  return function random() {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, list: T[]): T {
  return list[Math.floor(random() * list.length)];
}

function intBetween(random: () => number, min: number, max: number) {
  return min + Math.floor(random() * (max - min + 1));
}

function pickFlavor(random: () => number) {
  const total = FLAVOR_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
  let ticket = random() * total;

  for (let index = 0; index < FLAVORS.length; index += 1) {
    ticket -= FLAVOR_WEIGHTS[index];
    if (ticket <= 0) return FLAVORS[index];
  }

  return FLAVORS[0];
}

function makeDonuts(random: () => number, count: number): DonutSelection[] {
  return Array.from({ length: count }, () => {
    const flavor = pickFlavor(random);
    const toppings: string[] = [];

    if (random() < 0.38) {
      toppings.push(pick(random, TOPPINGS).id);
      if (random() < 0.15) {
        const second = pick(random, TOPPINGS).id;
        if (!toppings.includes(second)) toppings.push(second);
      }
    }

    return { flavorId: flavor.id, toppingIds: toppings };
  });
}

function buildItems(random: () => number): SaleItem[] {
  const lineCount = intBetween(random, 1, 3);
  const items: SaleItem[] = [];

  for (let index = 0; index < lineCount; index += 1) {
    const productId = pick(random, PRODUCT_IDS);
    const product = PRODUCTS.find((item) => item.id === productId) ?? PRODUCTS[0];
    const quantity =
      product.type === "single" ? intBetween(random, 1, 4) : random() < 0.18 ? 2 : 1;
    const donuts = makeDonuts(random, product.donutCount * quantity);

    items.push({
      productId: product.id,
      productName: product.name,
      productType: product.type,
      unitPrice: product.price,
      quantity,
      donuts,
      lineTotal: product.price * quantity,
    });
  }

  return items;
}

function itemsTotal(items: SaleItem[]) {
  return items.reduce((total, item) => total + item.lineTotal, 0);
}

function itemsDonutCount(items: SaleItem[]) {
  return items.reduce((total, item) => total + item.donuts.length, 0);
}

function makeSales(random: () => number, now: Date): Sale[] {
  const sales: Sale[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = addDays(startOfDay(now), -offset);
    const count = offset === 0 ? intBetween(random, 13, 18) : intBetween(random, 9, 16);

    for (let index = 0; index < count; index += 1) {
      const at = set(date, {
        hours: intBetween(random, 7, 19),
        minutes: intBetween(random, 0, 59),
        seconds: 0,
        milliseconds: 0,
      });

      if (at.getTime() > now.getTime()) continue;

      const items = buildItems(random);
      const code = `TRX-${dayKey(date).replaceAll("-", "").slice(4)}-${String(
        index + 1
      ).padStart(3, "0")}`;

      sales.push({
        id: `sale-${dayKey(date)}-${index}`,
        code,
        at: at.toISOString(),
        items,
        total: itemsTotal(items),
        donutCount: itemsDonutCount(items),
        paymentMethod: pick(random, METHODS),
        status: "completed",
      });
    }
  }

  return sales.sort((a, b) => b.at.localeCompare(a.at));
}

function makeOrders(random: () => number, now: Date): Order[] {
  const blueprints: Array<{
    offset: number;
    status: OrderStatus;
    hour: number;
    fulfillment: "pickup" | "delivery";
    paymentRatio: number;
  }> = [
    { offset: -6, status: "completed", hour: 10, fulfillment: "pickup", paymentRatio: 1 },
    { offset: -5, status: "completed", hour: 14, fulfillment: "delivery", paymentRatio: 1 },
    { offset: -4, status: "cancelled", hour: 11, fulfillment: "pickup", paymentRatio: 0 },
    { offset: -3, status: "completed", hour: 16, fulfillment: "pickup", paymentRatio: 1 },
    { offset: -2, status: "completed", hour: 9, fulfillment: "delivery", paymentRatio: 1 },
    { offset: -1, status: "completed", hour: 13, fulfillment: "pickup", paymentRatio: 1 },
    { offset: 0, status: "completed", hour: 9, fulfillment: "pickup", paymentRatio: 1 },
    { offset: 0, status: "new", hour: 15, fulfillment: "delivery", paymentRatio: 0.3 },
    { offset: 0, status: "ready", hour: 17, fulfillment: "pickup", paymentRatio: 0.5 },
    { offset: 1, status: "new", hour: 10, fulfillment: "pickup", paymentRatio: 0 },
    { offset: 1, status: "new", hour: 13, fulfillment: "delivery", paymentRatio: 0 },
  ];

  return blueprints.map((blueprint, index) => {
    const date = addDays(startOfDay(now), blueprint.offset);
    const scheduledAt = set(date, {
      hours: blueprint.hour,
      minutes: index % 2 === 0 ? 0 : 30,
      seconds: 0,
      milliseconds: 0,
    });
    const createdAt =
      scheduledAt.getTime() > now.getTime()
        ? subHours(now, 2)
        : subHours(scheduledAt, 5);
    const items = buildItems(random);
    const subtotal = itemsTotal(items);
    const delivery = blueprint.fulfillment === "delivery";
    const shippingCharged = delivery ? intBetween(random, 10, 20) * 1000 : 0;
    const courierCost = delivery ? intBetween(random, 8, 16) * 1000 : 0;
    const total = subtotal + shippingCharged;
    const status = blueprint.status;
    const customerName = pick(random, CUSTOMER_NAMES);

    const payments: OrderPayment[] = [];
    if (blueprint.paymentRatio > 0) {
      const rawAmount = Math.round((total * blueprint.paymentRatio) / 5000) * 5000;
      const amount = Math.min(total, Math.max(5000, rawAmount));
      payments.push({
        id: `pay-${index}-1`,
        at: subHours(scheduledAt, 2).toISOString(),
        amount,
        method: pick(random, METHODS),
      });
    }

    return {
      id: `order-${dayKey(date)}-${index}`,
      code: `PSN-${dayKey(date).replaceAll("-", "").slice(4)}-${String(index + 1).padStart(
        3,
        "0"
      )}`,
      customerName,
      customerPhone: `08${intBetween(random, 11, 89)}${intBetween(
        random,
        1000,
        9999
      )}${intBetween(random, 100, 999)}`,
      createdAt: createdAt.toISOString(),
      scheduledAt: scheduledAt.toISOString(),
      fulfillment: blueprint.fulfillment,
      address: delivery
        ? pick(random, [
            "Jl. Melati No. 12, Sukamaju",
            "Perum Griya Asri Blok C2",
            "Jl. Raya Cibaduyut No. 88",
            "Kantor Bumi, Lt. 2, Jl. Asia Afrika",
          ])
        : "",
      shippingCharged,
      courierCost,
      notes:
        random() < 0.35
          ? pick(random, [
              "Tolong pisahkan toppingnya.",
              "Diambil sebelum jam 4 sore.",
              "Tulis ucapan selamat ulang tahun.",
              "Jangan terlalu manis.",
            ])
          : "",
      items,
      subtotal,
      total,
      donutCount: itemsDonutCount(items),
      status,
      payments,
      completedAt:
        status === "completed" ? subHours(scheduledAt, -1).toISOString() : undefined,
      cancelledAt:
        status === "cancelled" ? subHours(scheduledAt, -2).toISOString() : undefined,
      returnedDonuts:
        status === "cancelled" ? Math.max(0, itemsDonutCount(items) - 2) : undefined,
    } satisfies Order;
  });
}

function makeExpenses(random: () => number, now: Date): Expense[] {
  const expenses: Expense[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = addDays(startOfDay(now), -offset);
    const count = offset === 0 ? 2 : intBetween(random, 1, 3);

    for (let index = 0; index < count; index += 1) {
      expenses.push({
        id: `exp-${dayKey(date)}-${index}`,
        date: dayKey(date),
        amount: intBetween(random, 3, 24) * 5000,
        note: pick(random, EXPENSE_NOTES),
        createdAt: set(date, {
          hours: intBetween(random, 7, 18),
          minutes: 0,
          seconds: 0,
          milliseconds: 0,
        }).toISOString(),
      });
    }
  }

  return expenses.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createSeedData(): StoreData {
  const now = new Date();
  const random = mulberry32(20261104);

  const sales = makeSales(random, now);
  const orders = makeOrders(random, now);
  const expenses = makeExpenses(random, now);

  const today = dayKey(now);
  const consumedToday: Record<string, number> = {};
  const adjustments: StockAdjustment[] = [];

  const addConsumption = (at: string, refCode: string, items: SaleItem[], source: StockAdjustment["source"], reason: string) => {
    for (const item of items) {
      for (const donut of item.donuts) {
        consumedToday[donut.flavorId] = (consumedToday[donut.flavorId] ?? 0) + 1;
        adjustments.push({
          id: `adj-${source}-${refCode}-${adjustments.length}`,
          at,
          flavorId: donut.flavorId,
          delta: -1,
          reason,
          source,
          refCode,
        });
      }
    }
  };

  for (const sale of sales) {
    if (dayKey(sale.at) !== today) continue;
    addConsumption(sale.at, sale.code, sale.items, "sale", "Penjualan langsung");
  }

  for (const order of orders) {
    if (dayKey(order.createdAt) !== today) continue;
    addConsumption(order.createdAt, order.code, order.items, "order", "Pesanan baru");
  }

  const desiredStock: Record<string, number> = {
    "fla-original": 34,
    "fla-cokelat": 22,
    "fla-stroberi": 14,
    "fla-keju": 18,
    "fla-matcha": 8,
    "fla-tiramisu": 5,
  };

  const stock: Record<string, number> = { ...desiredStock };

  for (const flavor of FLAVORS) {
    const opening = (desiredStock[flavor.id] ?? 0) + (consumedToday[flavor.id] ?? 0);
    adjustments.push({
      id: `adj-opening-${flavor.id}`,
      at: set(startOfDay(now), {
        hours: 5,
        minutes: 0,
        seconds: 0,
        milliseconds: 0,
      }).toISOString(),
      flavorId: flavor.id,
      delta: opening,
      reason: "Stok awal hari ini",
      source: "opening",
    });
  }

  return {
    storeName: "Dapoer Ajung",
    flavors: FLAVORS,
    toppings: TOPPINGS,
    products: PRODUCTS,
    sales,
    orders,
    expenses,
    stock,
    adjustments: adjustments.sort((a, b) => b.at.localeCompare(a.at)),
  };
}
