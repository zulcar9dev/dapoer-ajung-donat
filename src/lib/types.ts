export type ID = string;

export type Flavor = {
  id: ID;
  name: string;
  color: string;
  active: boolean;
};

export type Topping = {
  id: ID;
  name: string;
  active: boolean;
};

export type ProductType = "single" | "package";

export type Product = {
  id: ID;
  name: string;
  type: ProductType;
  donutCount: number;
  price: number;
  description: string;
  active: boolean;
};

export type DonutSelection = {
  flavorId: ID;
  toppingIds: ID[];
};

export type CartLine = {
  id: ID;
  productId: ID;
  quantity: number;
  donuts: DonutSelection[];
};

export type LineInput = {
  productId: ID;
  quantity: number;
  donuts: DonutSelection[];
};

export type PaymentMethod = "cash" | "transfer" | "qris";

export type SaleItem = {
  productId: ID;
  productName: string;
  productType: ProductType;
  unitPrice: number;
  quantity: number;
  donuts: DonutSelection[];
  lineTotal: number;
};

export type Sale = {
  id: ID;
  code: string;
  at: string;
  items: SaleItem[];
  total: number;
  donutCount: number;
  paymentMethod: PaymentMethod;
  status: "completed" | "cancelled";
  cancelledAt?: string;
  note?: string;
};

export type OrderStatus = "new" | "ready" | "completed" | "cancelled";
export type Fulfillment = "pickup" | "delivery";

export type OrderPayment = {
  id: ID;
  at: string;
  amount: number;
  method: PaymentMethod;
};

export type Order = {
  id: ID;
  code: string;
  customerName: string;
  customerPhone: string;
  createdAt: string;
  scheduledAt: string;
  fulfillment: Fulfillment;
  address: string;
  shippingCharged: number;
  courierCost: number;
  notes: string;
  items: SaleItem[];
  subtotal: number;
  total: number;
  donutCount: number;
  status: OrderStatus;
  payments: OrderPayment[];
  completedAt?: string;
  cancelledAt?: string;
  returnedDonuts?: number;
};

export type Expense = {
  id: ID;
  date: string;
  amount: number;
  note: string;
  createdAt: string;
};

export type StockSource =
  | "opening"
  | "sale"
  | "sale-cancel"
  | "order"
  | "order-edit"
  | "order-cancel"
  | "manual";

export type StockAdjustment = {
  id: ID;
  at: string;
  flavorId: ID;
  delta: number;
  reason: string;
  source: StockSource;
  refCode?: string;
};

export type StoreData = {
  storeName: string;
  flavors: Flavor[];
  toppings: Topping[];
  products: Product[];
  sales: Sale[];
  orders: Order[];
  expenses: Expense[];
  stock: Record<ID, number>;
  adjustments: StockAdjustment[];
};

export type Session = {
  email: string;
  name: string;
  storeName: string;
};

export type ApiErrorCode =
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "VALIDATION"
  | "INSUFFICIENT_STOCK"
  | "NOT_FOUND"
  | "CONFLICT"
  | "OFFLINE"
  | "SERVER";

export type StockShortage = {
  flavorId: ID;
  flavorName: string;
  needed: number;
  available: number;
};

export type SaleInput = {
  items: LineInput[];
  paymentMethod: PaymentMethod;
  note?: string;
};

export type OrderInput = {
  customerName: string;
  customerPhone: string;
  scheduledAt: string;
  fulfillment: Fulfillment;
  address: string;
  shippingCharged: number;
  courierCost: number;
  notes: string;
  items: LineInput[];
  initialPayment?: {
    amount: number;
    method: PaymentMethod;
  };
};

export type StockAdjustInput = {
  flavorId: ID;
  mode: "add" | "remove" | "set";
  amount: number;
  reason: string;
};

export type ProductInput = {
  id?: ID;
  name: string;
  type: ProductType;
  donutCount: number;
  price: number;
  description: string;
  active: boolean;
};

export type FlavorInput = {
  id?: ID;
  name: string;
  color: string;
  active: boolean;
};

export type ToppingInput = {
  id?: ID;
  name: string;
  active: boolean;
};

export type ExpenseInput = {
  id?: ID;
  date: string;
  amount: number;
  note: string;
};

export type PaymentStatus = "unpaid" | "partial" | "paid";
