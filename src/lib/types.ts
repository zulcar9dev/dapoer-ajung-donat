export type ID = string;

export type ProductType = "single" | "package";

export type ProductComponent = {
  productId: ID;
  quantity: number;
};

export type Product = {
  id: ID;
  name: string;
  category: string;
  type: ProductType;
  unit: string;
  price: number;
  description: string;
  active: boolean;
  components: ProductComponent[];
};

export type CartLine = {
  id: ID;
  productId: ID;
  quantity: number;
};

export type LineInput = {
  productId: ID;
  quantity: number;
};

export type PaymentMethod = "cash" | "transfer" | "qris";

export type SaleItemComponent = {
  productId: ID;
  productName: string;
  unit: string;
  quantity: number;
};

export type SaleItem = {
  productId: ID;
  productName: string;
  category: string;
  productType: ProductType;
  unit: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  components: SaleItemComponent[];
};

export type Sale = {
  id: ID;
  code: string;
  at: string;
  items: SaleItem[];
  total: number;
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

export type ReturnedItem = {
  productId: ID;
  productName: string;
  unit: string;
  quantity: number;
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
  status: OrderStatus;
  payments: OrderPayment[];
  completedAt?: string;
  cancelledAt?: string;
  returnedItems?: ReturnedItem[];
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
  productId: ID;
  productName: string;
  unit: string;
  delta: number;
  reason: string;
  source: StockSource;
  refCode?: string;
};

export type BahanBaku = {
  id: ID;
  name: string;
  satuan: string;
  hargaPokokPerSatuan: number;
  stokTersedia: number;
  updatedAt: string;
};

export type ResepItem = {
  id: ID;
  produkId: ID;
  bahanBakuId: ID;
  qtyPerPcs: number;
};

export type ProduksiHarian = {
  id: ID;
  produkId: ID;
  tanggal: string;
  jumlahHasil: number;
  catatan: string;
  hppPerPcs: number;
  totalHpp: number;
};

export type HppRincian = {
  bahanBakuId: ID;
  nama: string;
  satuan: string;
  qtyPerPcs: number;
  hargaPokokPerSatuan: number;
  subtotal: number;
};

export type HppProduk = {
  produkId: ID;
  hppPerPcs: number;
  rincian: HppRincian[];
};

export type DapurWarning = {
  nama: string;
  pesan: string;
};

export type StoreData = {
  storeName: string;
  products: Product[];
  sales: Sale[];
  orders: Order[];
  expenses: Expense[];
  stocks: Record<ID, number>;
  adjustments: StockAdjustment[];
  bahanBaku: BahanBaku[];
  resep: ResepItem[];
  produksiHarian: ProduksiHarian[];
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
  productId: ID;
  productName: string;
  unit: string;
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
  productId: ID;
  mode: "add" | "remove" | "set";
  amount: number;
  reason: string;
};

export type ProductInput = {
  id?: ID;
  name: string;
  category: string;
  type: ProductType;
  unit: string;
  price: number;
  description: string;
  active: boolean;
  components: ProductComponent[];
};

export type ExpenseInput = {
  id?: ID;
  date: string;
  amount: number;
  note: string;
};

export type PaymentStatus = "unpaid" | "partial" | "paid";
