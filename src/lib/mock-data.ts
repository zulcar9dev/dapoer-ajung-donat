import { addDays, set, startOfDay, subHours } from "date-fns";
import { itemRequirements } from "./calc";
import { dayKey } from "./format";
import type {
  Expense,
  ID,
  Order,
  OrderPayment,
  OrderStatus,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  StockAdjustment,
  StoreData,
} from "./types";

const DONAT_ID = "prd-donat-polos";

const PRODUCTS: Product[] = [
  {
    id: DONAT_ID,
    name: "Donat Polos",
    category: "Donat",
    type: "single",
    unit: "buah",
    price: 8000,
    description: "Donat polos siap jual. Harga sama untuk semua donat.",
    active: true,
    components: [],
  },
  {
    id: "prd-paket-4",
    name: "Paket 4",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 30000,
    description: "Empat donat polos dalam satu paket.",
    active: true,
    components: [{ productId: DONAT_ID, quantity: 4 }],
  },
  {
    id: "prd-paket-6",
    name: "Paket 6",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 44000,
    description: "Enam donat polos untuk ngobrol sore.",
    active: true,
    components: [{ productId: DONAT_ID, quantity: 6 }],
  },
  {
    id: "prd-paket-12",
    name: "Paket 12",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 84000,
    description: "Dua belas donat polos, cocok untuk acara kecil.",
    active: true,
    components: [{ productId: DONAT_ID, quantity: 12 }],
  },
  {
    id: "prd-paket-24",
    name: "Paket Kantor 24",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 158000,
    description: "Dua puluh empat donat polos untuk rapat atau syukuran.",
    active: true,
    components: [{ productId: DONAT_ID, quantity: 24 }],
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

const PRODUCT_IDS = [
  DONAT_ID,
  DONAT_ID,
  DONAT_ID,
  "prd-paket-6",
  "prd-paket-6",
  "prd-paket-4",
  "prd-paket-12",
  "prd-paket-24",
];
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

function makeSaleItem(product: Product, quantity: number): SaleItem {
  const components =
    product.type === "single"
      ? [
          {
            productId: product.id,
            productName: product.name,
            unit: product.unit,
            quantity,
          },
        ]
      : product.components.map((component) => {
          const source = PRODUCTS.find((item) => item.id === component.productId);

          return {
            productId: component.productId,
            productName: source?.name ?? "Produk",
            unit: source?.unit ?? "buah",
            quantity: component.quantity * quantity,
          };
        });

  return {
    productId: product.id,
    productName: product.name,
    category: product.category,
    productType: product.type,
    unit: product.unit,
    unitPrice: product.price,
    quantity,
    lineTotal: product.price * quantity,
    components,
  };
}

function buildItems(random: () => number): SaleItem[] {
  const lineCount = intBetween(random, 1, 3);
  const items: SaleItem[] = [];

  for (let index = 0; index < lineCount; index += 1) {
    const productId = pick(random, PRODUCT_IDS);
    const product = PRODUCTS.find((item) => item.id === productId) ?? PRODUCTS[0];
    const quantity =
      product.type === "single" ? intBetween(random, 1, 4) : random() < 0.18 ? 2 : 1;

    items.push(makeSaleItem(product, quantity));
  }

  return items;
}

function itemsTotal(items: SaleItem[]) {
  return items.reduce((total, item) => total + item.lineTotal, 0);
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

    const requirements = itemRequirements(items);
    const returnedItems =
      status === "cancelled"
        ? Object.entries(requirements)
            .map(([productId, quantity]) => {
              const product = PRODUCTS.find((item) => item.id === productId);
              return {
                productId,
                productName: product?.name ?? "Produk",
                unit: product?.unit ?? "buah",
                quantity: Math.max(0, quantity - 2),
              };
            })
            .filter((item) => item.quantity > 0)
        : undefined;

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
              "Tolong pisahkan paketnya.",
              "Diambil sebelum jam 4 sore.",
              "Tulis ucapan selamat ulang tahun.",
              "Jangan terlalu manis.",
            ])
          : "",
      items,
      subtotal,
      total,
      status,
      payments,
      completedAt:
        status === "completed" ? subHours(scheduledAt, -1).toISOString() : undefined,
      cancelledAt:
        status === "cancelled" ? subHours(scheduledAt, -2).toISOString() : undefined,
      returnedItems,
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
  const adjustments: StockAdjustment[] = [];
  const todayDeltas: Record<ID, number> = {};

  const productFor = (productId: ID) =>
    PRODUCTS.find((product) => product.id === productId);

  const addMovement = (
    productId: ID,
    at: string,
    delta: number,
    reason: string,
    source: StockAdjustment["source"],
    refCode: string
  ) => {
    const product = productFor(productId);
    if (!product) return;

    todayDeltas[productId] = (todayDeltas[productId] ?? 0) + delta;
    adjustments.push({
      id: `adj-${source}-${refCode}-${productId}-${adjustments.length}`,
      at,
      productId,
      productName: product.name,
      unit: product.unit,
      delta,
      reason,
      source,
      refCode,
    });
  };

  for (const sale of sales) {
    if (dayKey(sale.at) !== today) continue;

    for (const [productId, quantity] of Object.entries(itemRequirements(sale.items))) {
      addMovement(
        productId,
        sale.at,
        -quantity,
        "Penjualan langsung",
        "sale",
        sale.code
      );
    }
  }

  for (const order of orders) {
    if (dayKey(order.createdAt) !== today) continue;

    for (const [productId, quantity] of Object.entries(itemRequirements(order.items))) {
      addMovement(
        productId,
        order.createdAt,
        -quantity,
        "Pesanan baru",
        "order",
        order.code
      );
    }

    if (order.status === "cancelled" && order.returnedItems) {
      for (const returned of order.returnedItems) {
        addMovement(
          returned.productId,
          order.cancelledAt ?? order.createdAt,
          returned.quantity,
          "Pembatalan pesanan",
          "order-cancel",
          order.code
        );
      }
    }
  }

  const targetStock = 96;
  const stocks: Record<ID, number> = {};
  const stockProducts = PRODUCTS.filter((product) => product.type === "single");

  for (const product of stockProducts) {
    const opening = targetStock - (todayDeltas[product.id] ?? 0);
    stocks[product.id] = targetStock;

    adjustments.push({
      id: `adj-opening-${product.id}`,
      at: set(startOfDay(now), {
        hours: 5,
        minutes: 0,
        seconds: 0,
        milliseconds: 0,
      }).toISOString(),
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      delta: opening,
      reason: "Stok awal hari ini",
      source: "opening",
    });
  }

  return {
    storeName: "Dapoer Ajung",
    products: PRODUCTS,
    sales,
    orders,
    expenses,
    stocks,
    adjustments: adjustments.sort((a, b) => b.at.localeCompare(a.at)),
  };
}
