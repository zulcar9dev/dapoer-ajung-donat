import { signIn, signOut } from "next-auth/react";
import type {
  ApiErrorCode,
  DapurWarning,
  ExpenseInput,
  HppProduk,
  ID,
  Order,
  OrderInput,
  OrderStatus,
  PaymentMethod,
  ProductInput,
  RekomendasiHarga,
  Sale,
  SaleInput,
  Session,
  StockAdjustInput,
  StoreData,
} from "./types";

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

export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const demoCredentials = {
  email: process.env.NEXT_PUBLIC_DEMO_EMAIL ?? "",
  password: process.env.NEXT_PUBLIC_DEMO_PASSWORD ?? "",
};

const globalStore = globalThis as typeof globalThis & {
  __dapoerOffline?: boolean;
};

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

function isNetworkFailure(error: unknown) {
  if (typeof error !== "object" || error === null) return false;

  const candidate = error as { statusCode?: number; message?: string; name?: string };
  if (candidate.statusCode === 0) return true;
  if (candidate.name === "TypeError") return true;

  return /failed to fetch|network|fetch|load failed|timeout|econn|enotfound/i.test(
    candidate.message ?? ""
  );
}

function mapSdkError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  const candidate = error as { statusCode?: number; message?: string } | null;

  if (candidate?.statusCode === 401 || candidate?.statusCode === 403) {
    return new ApiError(
      "UNAUTHENTICATED",
      "Sesi berakhir. Silakan masuk kembali."
    );
  }

  if (isNetworkFailure(error)) {
    return new ApiError(
      "OFFLINE",
      "Tidak ada koneksi internet. Perubahan belum tersimpan."
    );
  }

  return new ApiError(
    "SERVER",
    candidate?.message || "Server tidak merespons dengan benar. Coba lagi."
  );
}

type RpcEnvelope = {
  ok?: boolean;
  code?: ApiErrorCode;
  message?: string;
  details?: unknown;
  store?: StoreData;
  sale?: Sale;
  order?: Order;
  storeName?: string;
};

async function call<T extends RpcEnvelope>(
  functionName: string,
  args: Record<string, unknown> = {}
): Promise<T> {
  guardConnection();

  let response: Response;

  try {
    response = await fetch("/api/rpc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: functionName, args }),
      cache: "no-store",
    });
  } catch (error) {
    throw mapSdkError(error);
  }

  let data: T | null = null;

  try {
    data = (await response.json()) as T;
  } catch {
    data = null;
  }

  if (!data || typeof data !== "object") {
    throw new ApiError(
      response.status === 401 ? "UNAUTHENTICATED" : "SERVER",
      "Respons server tidak dikenali."
    );
  }

  if (!response.ok || data.ok === false) {
    throw new ApiError(
      data.code ?? (response.status === 401 ? "UNAUTHENTICATED" : "SERVER"),
      data.message ?? "Permintaan tidak dapat diproses.",
      data.details
    );
  }

  return data;
}

function requestId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function requireStore<T extends RpcEnvelope>(result: T): StoreData {
  if (!result.store) {
    throw new ApiError("SERVER", "Data toko tidak ikut terkirim.");
  }

  return result.store;
}

export const api = {
  async login(email: string, password: string): Promise<Session> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new ApiError(
        "OFFLINE",
        "Tidak ada koneksi internet. Perubahan belum tersimpan."
      );
    }

    let result: { error?: string | null } | undefined;

    try {
      result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
    } catch {
      throw new ApiError(
        "OFFLINE",
        "Tidak ada koneksi internet. Perubahan belum tersimpan."
      );
    }

    if (!result || result.error) {
      throw new ApiError(
        "INVALID_CREDENTIALS",
        "Email atau kata sandi tidak cocok."
      );
    }

    return {
      email,
      name: email.split("@")[0],
      storeName: "",
    };
  },

  async logout(): Promise<void> {
    try {
      await signOut({ redirect: false });
    } catch {
      // Keluar tetap dilakukan di sisi klien walau jaringan bermasalah.
    }
  },

  async getStore(): Promise<StoreData> {
    const result = await call("get_store_snapshot");
    return requireStore(result);
  },

  async createSale(input: SaleInput): Promise<{ store: StoreData; sale: Sale }> {
    const result = await call("create_sale", {
      p_items: input.items,
      p_payment_method: input.paymentMethod,
      p_note: input.note ?? null,
      p_client_request_id: requestId(),
      p_kanal_id: input.kanalId ?? null,
    });

    if (!result.sale) {
      throw new ApiError("SERVER", "Data penjualan tidak lengkap.");
    }

    return { store: requireStore(result), sale: result.sale };
  },

  async cancelSale(saleId: ID): Promise<{ store: StoreData }> {
    const result = await call("cancel_sale", { p_sale_id: saleId });
    return { store: requireStore(result) };
  },

  async createOrder(input: OrderInput): Promise<{ store: StoreData; order: Order }> {
    const result = await call("create_order", {
      p_input: input,
      p_client_request_id: requestId(),
    });

    if (!result.order) {
      throw new ApiError("SERVER", "Data pesanan tidak lengkap.");
    }

    return { store: requireStore(result), order: result.order };
  },

  async updateOrder(
    orderId: ID,
    input: OrderInput
  ): Promise<{ store: StoreData; order: Order }> {
    const result = await call("update_order", {
      p_order_id: orderId,
      p_input: input,
    });

    if (!result.order) {
      throw new ApiError("SERVER", "Data pesanan tidak lengkap.");
    }

    return { store: requireStore(result), order: result.order };
  },

  async setOrderStatus(
    orderId: ID,
    status: OrderStatus,
    options?: { returnedItems?: Record<ID, number> }
  ): Promise<{ store: StoreData }> {
    const result = await call("set_order_status", {
      p_order_id: orderId,
      p_status: status,
      p_returned_items: options?.returnedItems ?? null,
    });

    return { store: requireStore(result) };
  },

  async addOrderPayment(
    orderId: ID,
    input: { amount: number; method: PaymentMethod }
  ): Promise<{ store: StoreData }> {
    const result = await call("add_order_payment", {
      p_order_id: orderId,
      p_amount: Math.round(input.amount),
      p_method: input.method,
      p_client_request_id: requestId(),
    });

    return { store: requireStore(result) };
  },

  async adjustStock(input: StockAdjustInput): Promise<{ store: StoreData }> {
    const result = await call("adjust_stock", {
      p_product_id: input.productId,
      p_mode: input.mode,
      p_amount: input.amount,
      p_reason: input.reason,
    });

    return { store: requireStore(result) };
  },

  async saveProduct(input: ProductInput): Promise<{ store: StoreData }> {
    const result = await call("save_product", { p_input: input });
    return { store: requireStore(result) };
  },

  async saveExpense(input: ExpenseInput): Promise<{ store: StoreData }> {
    const result = await call("save_expense", { p_input: input });
    return { store: requireStore(result) };
  },

  async deleteExpense(expenseId: ID): Promise<{ store: StoreData }> {
    const result = await call("delete_expense", { p_expense_id: expenseId });
    return { store: requireStore(result) };
  },

  async resetDemo(): Promise<{ store: StoreData }> {
    if (!isDemoMode) {
      throw new ApiError(
        "NOT_FOUND",
        "Reset data hanya tersedia di environment pengembangan."
      );
    }

    guardConnection();

    let response: Response;

    try {
      response = await fetch("/api/dev/reset", {
        method: "POST",
        cache: "no-store",
      });
    } catch {
      throw new ApiError(
        "OFFLINE",
        "Tidak ada koneksi internet. Perubahan belum tersimpan."
      );
    }

    const body = (await response.json().catch(() => null)) as
      | { store?: StoreData; message?: string }
      | null;

    if (!response.ok || !body?.store) {
      throw new ApiError(
        response.status === 401 ? "UNAUTHENTICATED" : "SERVER",
        body?.message ?? "Reset data gagal."
      );
    }

    return { store: body.store };
  },

  async upsertBahanBaku(input: {
    id?: string;
    name: string;
    satuan: string;
    hargaPokokPerSatuan: number;
    stokTersedia?: number;
    kategori?: string;
    satuanBeli?: string;
    isiKemasan?: number;
    supplier?: string;
    aktif?: boolean;
    stokMinimum?: number;
  }): Promise<{ store: StoreData }> {
    const result = await call("upsert_bahan_baku", { p_input: input });
    return { store: requireStore(result) };
  },

  async createPembelianBahan(input: {
    tanggal: string;
    catatan?: string;
    fileStrukUrl?: string;
    supplier?: string;
    sumber?: "manual" | "telegram" | "stok_awal";
    items: Array<{
      namaBahan: string;
      qty: number;
      satuan: string;
      satuanDasar?: string;
      isiKemasan?: number;
      hargaSatuan: number;
      subtotal: number;
    }>;
  }): Promise<{
    store: StoreData;
    id: string;
    totalHarga: number;
    bahanBakuBaru: number;
    bahanBakuDiperbarui: number;
    warnings: DapurWarning[];
  }> {
    const result = await call<
      {
        id: string;
        totalHarga: number;
        bahanBakuBaru?: number;
        bahanBakuDiperbarui?: number;
        warnings?: DapurWarning[];
      } & RpcEnvelope
    >("create_pembelian_bahan", {
      p_input: input,
      p_client_request_id: requestId(),
    });
    if (!result.id) throw new ApiError("SERVER", "Data pembelian tidak lengkap.");
    return {
      store: requireStore(result),
      id: result.id,
      totalHarga: result.totalHarga,
      bahanBakuBaru: result.bahanBakuBaru ?? 0,
      bahanBakuDiperbarui: result.bahanBakuDiperbarui ?? 0,
      warnings: result.warnings ?? [],
    };
  },

  async saveResepProduk(input: {
    produkId: string;
    tipe: "bahan" | "produk";
    bahanBakuId?: string | null;
    produkKomponenId?: string | null;
    qty: number;
  }): Promise<{ store: StoreData }> {
    const result = await call("save_resep_produk", { p_input: input });
    return { store: requireStore(result) };
  },

  async saveModeResepProduk(input: {
    produkId: string;
    mode: "pcs" | "batch";
    batchYield: number | null;
  }): Promise<{ store: StoreData }> {
    const result = await call("save_mode_resep_produk", { p_input: input });
    return { store: requireStore(result) };
  },

  async deleteResepProduk(id: string): Promise<{ store: StoreData }> {
    const result = await call("delete_resep_produk", { p_id: id });
    return { store: requireStore(result) };
  },

  async deleteBahanBaku(id: string): Promise<{ store: StoreData }> {
    const result = await call("delete_bahan_baku", { p_id: id });
    return { store: requireStore(result) };
  },

  async saveProduksiHarian(input: {
    produkId: string;
    tanggal: string;
    jumlahHasil: number;
    catatan?: string;
  }): Promise<{
    store: StoreData;
    hppPerPcs: number;
    hppDasarPerPcs: number;
    rbCostPerPcs: number;
    hppRealPerPcs: number;
    totalHpp: number;
    warnings: DapurWarning[];
  }> {
    const result = await call<
      {
        hppPerPcs?: number;
        hppDasarPerPcs?: number;
        rbCostPerPcs?: number;
        hppRealPerPcs?: number;
        totalHpp?: number;
        warnings?: DapurWarning[];
      } & RpcEnvelope
    >("save_produksi_harian", { p_input: input });
    return {
      store: requireStore(result),
      hppPerPcs: result.hppPerPcs ?? 0,
      hppDasarPerPcs: result.hppDasarPerPcs ?? 0,
      rbCostPerPcs: result.rbCostPerPcs ?? 0,
      hppRealPerPcs: result.hppRealPerPcs ?? 0,
      totalHpp: result.totalHpp ?? 0,
      warnings: result.warnings ?? [],
    };
  },

  async hitungHppProduk(produkId: string): Promise<HppProduk> {
    const result = await call<
      {
        hppPerPcs?: number;
        hppDasarPerPcs?: number;
        rbCostPerPcs?: number;
        hppRealPerPcs?: number;
        biayaLangsungPerPcs?: number;
        biayaKemasanPerPcs?: number;
        hargaJual?: number;
        marginPersen?: number | null;
        targetMarginPersen?: number;
        pembulatan?: number;
        rbMode?: string;
        rbNilai?: number;
        resepMode?: string;
        batchYield?: number | null;
        rincian?: HppProduk["rincian"];
      } & RpcEnvelope
    >("hitung_hpp_produk", { p_produk_id: produkId });
    return {
      produkId,
      hppPerPcs: result.hppPerPcs ?? 0,
      hppDasarPerPcs: result.hppDasarPerPcs ?? 0,
      rbCostPerPcs: result.rbCostPerPcs ?? 0,
      hppRealPerPcs: result.hppRealPerPcs ?? 0,
      biayaLangsungPerPcs: result.biayaLangsungPerPcs ?? 0,
      biayaKemasanPerPcs: result.biayaKemasanPerPcs ?? 0,
      hargaJual: result.hargaJual ?? 0,
      marginPersen: result.marginPersen ?? null,
      targetMarginPersen: result.targetMarginPersen ?? 30,
      pembulatan: result.pembulatan ?? 500,
      rbMode: result.rbMode ?? "persen",
      rbNilai: result.rbNilai ?? 0,
      resepMode: result.resepMode ?? "pcs",
      batchYield: result.batchYield ?? null,
      rincian: result.rincian ?? [],
    };
  },

  async savePengaturanToko(input: {
    targetMarginPersen: number;
    rbMode: "persen" | "nominal";
    rbNilai: number;
    pembulatan: number;
  }): Promise<{ store: StoreData }> {
    const result = await call("save_pengaturan_toko", { p_input: input });
    return { store: requireStore(result) };
  },

  async saveProdukBiaya(input: {
    produkId: string;
    biayaLangsungPerPcs: number;
    biayaKemasanPerPcs: number;
    rbMode: "default" | "persen" | "nominal";
    rbNilai?: number | null;
  }): Promise<{ store: StoreData }> {
    const result = await call("save_produk_biaya", { p_input: input });
    return { store: requireStore(result) };
  },

  async koreksiStokBahan(input: {
    bahanBakuId: string;
    stokBaru: number;
    alasan: string;
  }): Promise<{ store: StoreData }> {
    const result = await call("koreksi_stok_bahan", { p_input: input });
    return { store: requireStore(result) };
  },

  async rekomendasiHargaProduk(
    produkId: string,
    marginPersen?: number
  ): Promise<RekomendasiHarga> {
    const result = await call<
      {
        hppDasarPerPcs?: number;
        rbCostPerPcs?: number;
        hppRealPerPcs?: number;
        hargaSekarang?: number;
        marginPersen?: number;
        pembulatan?: number;
        rekomendasiHarga?: number;
      } & RpcEnvelope
    >("rekomendasi_harga_produk", {
      p_produk_id: produkId,
      p_margin_persen: marginPersen ?? null,
    });
    return {
      produkId,
      hppDasarPerPcs: result.hppDasarPerPcs ?? 0,
      rbCostPerPcs: result.rbCostPerPcs ?? 0,
      hppRealPerPcs: result.hppRealPerPcs ?? 0,
      hargaSekarang: result.hargaSekarang ?? 0,
      marginPersen: result.marginPersen ?? 0,
      pembulatan: result.pembulatan ?? 500,
      rekomendasiHarga: result.rekomendasiHarga ?? 0,
    };
  },

  async terapkanHargaProduk(
    produkId: string,
    harga?: number,
    sumber: "manual" | "rekomendasi" = "rekomendasi"
  ): Promise<{ store: StoreData; hargaBaru: number }> {
    const result = await call<
      { hargaBaru?: number } & RpcEnvelope
    >("terapkan_harga_produk", {
      p_produk_id: produkId,
      p_harga: harga ?? null,
      p_sumber: sumber,
    });
    return {
      store: requireStore(result),
      hargaBaru: result.hargaBaru ?? 0,
    };
  },

  async upsertKanalPenjualan(input: {
    id?: string;
    nama: string;
    feePersen: number;
    feeTetap: number;
    aktif: boolean;
  }): Promise<{ store: StoreData }> {
    const result = await call("upsert_kanal_penjualan", { p_input: input });
    return { store: requireStore(result) };
  },

  async deleteKanalPenjualan(id: string): Promise<{ store: StoreData }> {
    const result = await call("delete_kanal_penjualan", { p_id: id });
    return { store: requireStore(result) };
  },

  async saveProdukHargaKanal(input: {
    produkId: string;
    kanalId: string;
    hargaDaftarOverride: number | null;
    diskonPersen: number;
    marginPersen: number | null;
    aktif: boolean;
  }): Promise<{ store: StoreData }> {
    const result = await call("save_produk_harga_kanal", {
      p_input: input,
    });
    return { store: requireStore(result) };
  },

  async deleteProdukHargaKanal(id: string): Promise<{ store: StoreData }> {
    const result = await call("delete_produk_harga_kanal", { p_id: id });
    return { store: requireStore(result) };
  },
};
