import { dayKey } from "./format";
import type {
  CartLine,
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

export function cartItemCount(lines: CartLine[]) {
  return lines.reduce((total, line) => total + line.quantity, 0);
}

export function componentRequirements(
  product: Product,
  quantity: number
): Record<ID, number> {
  if (product.type === "single") {
    return { [product.id]: quantity };
  }

  const requirements: Record<ID, number> = {};

  for (const component of product.components) {
    requirements[component.productId] =
      (requirements[component.productId] ?? 0) + component.quantity * quantity;
  }

  return requirements;
}

export function cartRequirements(products: Product[], lines: CartLine[]) {
  const requirements: Record<ID, number> = {};

  for (const line of lines) {
    const product = findProduct(products, line.productId);
    if (!product) continue;

    const lineRequirements = componentRequirements(product, line.quantity);
    for (const [productId, quantity] of Object.entries(lineRequirements)) {
      requirements[productId] = (requirements[productId] ?? 0) + quantity;
    }
  }

  return requirements;
}

export function itemRequirements(items: SaleItem[]) {
  const requirements: Record<ID, number> = {};

  for (const item of items) {
    for (const component of item.components) {
      requirements[component.productId] =
        (requirements[component.productId] ?? 0) + component.quantity;
    }
  }

  return requirements;
}

export function packageAvailability(product: Product, stocks: Record<ID, number>) {
  if (product.type === "single") {
    return stocks[product.id] ?? 0;
  }

  if (!product.components.length) return 0;

  return Math.min(
    ...product.components.map((component) =>
      Math.floor((stocks[component.productId] ?? 0) / component.quantity)
    )
  );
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

export function reservedStock(orders: Order[]) {
  const reserved: Record<ID, number> = {};

  for (const order of orders) {
    if (order.status !== "new" && order.status !== "ready") continue;

    for (const [productId, quantity] of Object.entries(itemRequirements(order.items))) {
      reserved[productId] = (reserved[productId] ?? 0) + quantity;
    }
  }

  return reserved;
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
  itemsSold: number;
  byProduct: Array<{
    productId: ID;
    name: string;
    category: string;
    unit: string;
    quantity: number;
    revenue: number;
  }>;
  byCategory: Array<{
    category: string;
    quantity: number;
    revenue: number;
  }>;
  receivedByMethod: Record<PaymentMethod, number>;
  receivedTotal: number;
};

function emptyMethodRecord(): Record<PaymentMethod, number> {
  return { cash: 0, transfer: 0, qris: 0 };
}

export function summarizeRange(store: StoreData, from: string, to: string): RangeSummary {
  const byProduct: Record<
    ID,
    {
      productId: ID;
      name: string;
      category: string;
      unit: string;
      quantity: number;
      revenue: number;
    }
  > = {};
  const byCategory: Record<
    string,
    { category: string; quantity: number; revenue: number }
  > = {};

  let productRevenue = 0;
  let shippingRevenue = 0;
  let courierCost = 0;
  let saleCount = 0;
  let orderCount = 0;
  let itemsSold = 0;

  const receivedByMethod = emptyMethodRecord();

  const addItems = (items: SaleItem[]) => {
    for (const item of items) {
      const key = item.productId;
      const entry =
        byProduct[key] ??
        (byProduct[key] = {
          productId: key,
          name: item.productName,
          category: item.category,
          unit: item.unit,
          quantity: 0,
          revenue: 0,
        });

      entry.quantity += item.quantity;
      entry.revenue += item.lineTotal;
      itemsSold += item.quantity;

      const categoryEntry =
        byCategory[item.category] ??
        (byCategory[item.category] = {
          category: item.category,
          quantity: 0,
          revenue: 0,
        });

      categoryEntry.quantity += item.quantity;
      categoryEntry.revenue += item.lineTotal;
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

  const productRows = Object.values(byProduct).sort((a, b) => b.revenue - a.revenue);
  const categoryRows = Object.values(byCategory).sort(
    (a, b) => b.revenue - a.revenue
  );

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
    itemsSold,
    byProduct: productRows,
    byCategory: categoryRows,
    receivedByMethod,
    receivedTotal,
  };
}

export function summarizeDay(store: StoreData, date: Date | string) {
  const key = dayKey(date);
  return summarizeRange(store, key, key);
}

export function dailySeries(store: StoreData, days: Array<Date | string>) {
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

function addDaysToKey(key: string, days: number) {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function dateRangeKeys(from: Date | string, to: Date | string) {
  const start = dayKey(from);
  const end = dayKey(to);
  const keys: string[] = [];

  for (let key = start; key <= end; key = addDaysToKey(key, 1)) {
    keys.push(key);
  }

  return keys;
}

export function stockStatus(quantity: number) {
  if (quantity <= 0) return "empty" as const;
  if (quantity <= 8) return "low" as const;
  return "ok" as const;
}
