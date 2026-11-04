import { eachDayOfInterval, parseISO } from "date-fns";
import { dayKey } from "./format";
import type {
  CartLine,
  DonutSelection,
  ID,
  Order,
  PaymentMethod,
  PaymentStatus,
  Product,
  SaleItem,
  StoreData,
} from "./types";

export function findProduct(products: Product[], productId: ID) {
  return products.find((product) => product.id === productId);
}

export function lineSubtotal(product: Product, quantity: number) {
  return product.price * quantity;
}

export function cartSubtotal(products: Product[], lines: CartLine[]) {
  return lines.reduce((total, line) => {
    const product = findProduct(products, line.productId);
    return total + (product ? product.price * line.quantity : 0);
  }, 0);
}

export function cartDonutCount(products: Product[], lines: CartLine[]) {
  return lines.reduce((total, line) => {
    const product = findProduct(products, line.productId);
    return total + (product ? product.donutCount * line.quantity : 0);
  }, 0);
}

export function countDonutsByFlavor(donuts: DonutSelection[]) {
  const counts: Record<ID, number> = {};

  for (const donut of donuts) {
    counts[donut.flavorId] = (counts[donut.flavorId] ?? 0) + 1;
  }

  return counts;
}

export function countItemsByFlavor(items: SaleItem[]) {
  const counts: Record<ID, number> = {};

  for (const item of items) {
    for (const donut of item.donuts) {
      counts[donut.flavorId] = (counts[donut.flavorId] ?? 0) + 1;
    }
  }

  return counts;
}

export function mergeFlavorCounts(target: Record<ID, number>, source: Record<ID, number>) {
  for (const [flavorId, quantity] of Object.entries(source)) {
    target[flavorId] = (target[flavorId] ?? 0) + quantity;
  }

  return target;
}

export function resizeDonuts(
  donuts: DonutSelection[],
  targetCount: number,
  fallbackFlavorId: ID
) {
  if (donuts.length === targetCount) return donuts;
  if (donuts.length > targetCount) return donuts.slice(0, targetCount);

  const base =
    donuts[donuts.length - 1] ??
    ({ flavorId: fallbackFlavorId, toppingIds: [] } as DonutSelection);
  const additions = Array.from({ length: targetCount - donuts.length }, () => ({
    flavorId: base.flavorId,
    toppingIds: [...base.toppingIds],
  }));

  return [...donuts, ...additions];
}

export function orderPaid(order: Order) {
  return order.payments.reduce((total, payment) => total + payment.amount, 0);
}

export function orderDue(order: Order) {
  return order.subtotal + order.shippingCharged;
}

export function orderPaymentStatus(order: Order): PaymentStatus {
  const paid = orderPaid(order);

  if (paid <= 0) return "unpaid";
  if (paid < orderDue(order)) return "partial";
  return "paid";
}

export function orderRemaining(order: Order) {
  return Math.max(0, orderDue(order) - orderPaid(order));
}

export function reservedByFlavor(orders: Order[]) {
  const counts: Record<ID, number> = {};

  for (const order of orders) {
    if (order.status !== "new" && order.status !== "ready") continue;
    mergeFlavorCounts(counts, countItemsByFlavor(order.items));
  }

  return counts;
}

export type RangeSummary = {
  productRevenue: number;
  shippingRevenue: number;
  courierCost: number;
  expenses: number;
  profit: number;
  omzet: number;
  totalCost: number;
  saleCount: number;
  orderCount: number;
  transactionCount: number;
  donutsSold: number;
  byFlavor: Array<{ flavorId: ID; name: string; color: string; quantity: number }>;
  byProduct: Array<{
    productId: ID;
    name: string;
    quantity: number;
    donuts: number;
    revenue: number;
  }>;
  receivedByMethod: Record<PaymentMethod, number>;
  receivedTotal: number;
};

function emptyMethodRecord(): Record<PaymentMethod, number> {
  return { cash: 0, transfer: 0, qris: 0 };
}

export function summarizeRange(store: StoreData, from: string, to: string): RangeSummary {
  const flavorMap = new Map(store.flavors.map((flavor) => [flavor.id, flavor]));

  const byFlavorCount: Record<ID, number> = {};
  const byProduct: Record<
    ID,
    { productId: ID; name: string; quantity: number; donuts: number; revenue: number }
  > = {};

  let productRevenue = 0;
  let shippingRevenue = 0;
  let courierCost = 0;
  let saleCount = 0;
  let orderCount = 0;
  let donutsSold = 0;

  const receivedByMethod = emptyMethodRecord();

  const addItems = (items: SaleItem[]) => {
    for (const item of items) {
      const key = item.productId;
      const entry =
        byProduct[key] ??
        (byProduct[key] = {
          productId: key,
          name: item.productName,
          quantity: 0,
          donuts: 0,
          revenue: 0,
        });

      entry.quantity += item.quantity;
      entry.donuts += item.donuts.length;
      entry.revenue += item.lineTotal;
      donutsSold += item.donuts.length;

      for (const donut of item.donuts) {
        byFlavorCount[donut.flavorId] = (byFlavorCount[donut.flavorId] ?? 0) + 1;
      }
    }
  };

  for (const sale of store.sales) {
    if (sale.status !== "completed") continue;
    const key = dayKey(sale.at);
    if (key < from || key > to) continue;

    saleCount += 1;
    productRevenue += sale.total;
    receivedByMethod[sale.paymentMethod] += sale.total;
    addItems(sale.items);
  }

  for (const order of store.orders) {
    if (order.status === "completed") {
      const key = dayKey(order.completedAt ?? order.scheduledAt);
      if (key >= from && key <= to) {
        orderCount += 1;
        productRevenue += order.subtotal;
        shippingRevenue += order.shippingCharged;
        courierCost += order.courierCost;
        addItems(order.items);
      }
    }

    for (const payment of order.payments) {
      const key = dayKey(payment.at);
      if (key >= from && key <= to) {
        receivedByMethod[payment.method] += payment.amount;
      }
    }
  }

  let expenses = 0;
  for (const expense of store.expenses) {
    if (expense.date < from || expense.date > to) continue;
    expenses += expense.amount;
  }

  const byFlavor = Object.entries(byFlavorCount)
    .map(([flavorId, quantity]) => {
      const flavor = flavorMap.get(flavorId);
      return {
        flavorId,
        name: flavor?.name ?? "Rasa dihapus",
        color: flavor?.color ?? "#9c9287",
        quantity,
      };
    })
    .sort((a, b) => b.quantity - a.quantity);

  const productRows = Object.values(byProduct).sort((a, b) => b.revenue - a.revenue);

  const receivedTotal =
    receivedByMethod.cash + receivedByMethod.transfer + receivedByMethod.qris;
  const omzet = productRevenue + shippingRevenue;
  const totalCost = expenses + courierCost;

  return {
    productRevenue,
    shippingRevenue,
    courierCost,
    expenses,
    profit: omzet - totalCost,
    omzet,
    totalCost,
    saleCount,
    orderCount,
    transactionCount: saleCount + orderCount,
    donutsSold,
    byFlavor,
    byProduct: productRows,
    receivedByMethod,
    receivedTotal,
  };
}

export function summarizeDay(store: StoreData, date: Date | string) {
  const key = dayKey(date);
  return summarizeRange(store, key, key);
}

export function dailySeries(store: StoreData, days: Date[]) {
  return days.map((date) => {
    const summary = summarizeDay(store, date);
    return {
      date,
      key: dayKey(date),
      omzet: summary.omzet,
      productRevenue: summary.productRevenue,
      profit: summary.profit,
    };
  });
}

export function dateRangeKeys(from: Date, to: Date) {
  return eachDayOfInterval({ start: parseISO(dayKey(from)), end: parseISO(dayKey(to)) }).map(
    (date) => dayKey(date)
  );
}

export function stockStatus(quantity: number) {
  if (quantity <= 0) return "empty" as const;
  if (quantity <= 8) return "low" as const;
  return "ok" as const;
}
