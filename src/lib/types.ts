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
  resepMode: "pcs" | "batch";
  batchYield: number | null;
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
  kanalId?: ID | null;
  kanalNama?: string | null;
  feeKanal?: number;
  diterima?: number;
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
  kanalId?: ID | null;
  kanalNama?: string | null;
  feeKanal?: number;
  diterima?: number;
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
  kategori: string;
  satuan: string;
  satuanBeli: string;
  isiKemasan: number;
  supplier: string;
  aktif: boolean;
  stokMinimum: number;
  hargaPokokPerSatuan: number;
  stokTersedia: number;
  updatedAt: string;
};

export type BahanBakuHarga = {
  id: ID;
  bahanBakuId: ID;
  harga: number;
  sumber: "awal" | "pembelian" | "manual" | "koreksi";
  createdAt: string;
};

export type BahanBakuStokMutasi = {
  id: ID;
  bahanBakuId: ID;
  tanggal: string;
  delta: number;
  stokSetelah: number;
  sumber: "awal" | "pembelian" | "produksi" | "koreksi";
  alasan: string;
  refType?: string | null;
  refId?: ID | null;
  createdAt: string;
};

export type PengaturanToko = {
  targetMarginPersen: number;
  rbMode: "persen" | "nominal";
  rbNilai: number;
  pembulatan: number;
};

export type ProdukBiaya = {
  produkId: ID;
  biayaLangsungPerPcs: number;
  biayaKemasanPerPcs: number;
  rbMode: "default" | "persen" | "nominal";
  rbNilai: number | null;
};

export type ProdukHargaRiwayat = {
  id: ID;
  produkId: ID;
  hargaLama: number;
  hargaBaru: number;
  hppReal: number;
  marginPersen: number | null;
  sumber: "manual" | "rekomendasi";
  createdAt: string;
};

export type MarginItem = {
  produkId: ID;
  nama: string;
  tipe: ProductType;
  aktif: boolean;
  hargaJual: number;
  hppDasarPerPcs: number;
  rbCostPerPcs: number;
  hppRealPerPcs: number;
  marginPersen: number | null;
  diBawahTarget: boolean;
  rekomendasiHarga: number;
};

export type RekomendasiHarga = {
  produkId: ID;
  hppDasarPerPcs: number;
  rbCostPerPcs: number;
  hppRealPerPcs: number;
  hargaSekarang: number;
  marginPersen: number;
  pembulatan: number;
  rekomendasiHarga: number;
};

export type KanalPenjualan = {
  id: ID;
  nama: string;
  feePersen: number;
  feeTetap: number;
  aktif: boolean;
  createdAt: string;
};

export type ProdukHargaKanal = {
  id: ID;
  produkId: ID;
  kanalId: ID;
  hargaDaftarOverride: number | null;
  diskonPersen: number;
  marginPersen: number | null;
  aktif: boolean;
};

export type HargaKanalItem = {
  id: ID;
  produkId: ID;
  nama: string;
  tipe: ProductType;
  aktifProduk: boolean;
  kanalId: ID;
  namaKanal: string;
  aktifKanal: boolean;
  hppRealPerPcs: number;
  feePersen: number;
  feeTetap: number;
  marginTargetPersen: number;
  diskonPersen: number;
  hargaTransaksiRekomendasi: number;
  hargaDaftarRekomendasi: number;
  hargaDaftar: number;
  hargaDaftarOverride: number | null;
  marginPersenOverride: number | null;
  hargaBayar: number;
  feeNominal: number;
  diterima: number;
  marginRp: number;
  marginPersen: number | null;
  valid: boolean;
  aktif: boolean;
};

export type PeranAnggota = "owner" | "admin" | "kasir";

export type AnggotaToko = {
  userId: ID;
  email: string;
  nama: string;
  role: string;
  createdAt: string;
};

export type AuditLogItem = {
  id: ID;
  userId: ID | null;
  aksi: string;
  entitas: string;
  entitasId: ID | null;
  detail: Record<string, unknown>;
  sumber: string;
  createdAt: string;
};

export type ResepItem = {
  id: ID;
  produkId: ID;
  tipe: "bahan" | "produk";
  bahanBakuId: ID | null;
  produkKomponenId: ID | null;
  qty: number;
};

export type ProduksiHarian = {
  id: ID;
  produkId: ID;
  tanggal: string;
  jumlahHasil: number;
  catatan: string;
  hppPerPcs: number;
  totalHpp: number;
  hppDasarPerPcs: number;
  rbCostPerPcs: number;
  hppRealPerPcs: number;
};

export type HppRincian = {
  bahanBakuId?: ID;
  produkId?: ID;
  nama: string;
  satuan?: string;
  qtyPerPcs?: number;
  qty?: number;
  hargaPokokPerSatuan?: number;
  hppRealPerPcs?: number;
  subtotal: number;
};

export type HppProduk = {
  produkId: ID;
  hppPerPcs: number;
  hppDasarPerPcs: number;
  rbCostPerPcs: number;
  hppRealPerPcs: number;
  biayaLangsungPerPcs: number;
  biayaKemasanPerPcs: number;
  hargaJual: number;
  marginPersen: number | null;
  targetMarginPersen: number;
  pembulatan: number;
  rbMode: string;
  rbNilai: number;
  resepMode: string;
  batchYield: number | null;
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
  bahanHarga: BahanBakuHarga[];
  stokMutasi: BahanBakuStokMutasi[];
  resep: ResepItem[];
  produkBiaya: ProdukBiaya[];
  hargaRiwayat: ProdukHargaRiwayat[];
  marginDashboard: MarginItem[];
  pengaturan: PengaturanToko;
  produksiHarian: ProduksiHarian[];
  kanalPenjualan: KanalPenjualan[];
  produkHargaKanal: ProdukHargaKanal[];
  hargaKanalDashboard: HargaKanalItem[];
  peranSaya: string;
  anggotaToko: AnggotaToko[];
  auditLog: AuditLogItem[];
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
  kanalId?: ID | null;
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
  kanalId?: ID | null;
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
