import { getInsForgeBrowserClient } from "./insforge/client";
import type {
  ApiErrorCode,
  ExpenseInput,
  ID,
  Order,
  OrderInput,
  OrderStatus,
  PaymentMethod,
  ProductInput,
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

  let data: T | null = null;

  try {
    const response = await getInsForgeBrowserClient().database.rpc(
      functionName,
      args
    );

    if (response.error) {
      throw mapSdkError(response.error);
    }

    data = (response.data as T | null) ?? null;
  } catch (error) {
    throw mapSdkError(error);
  }

  if (!data || typeof data !== "object") {
    throw new ApiError("SERVER", "Respons server tidak dikenali.");
  }

  if (data.ok === false) {
    throw new ApiError(
      data.code ?? "SERVER",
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

    let response: Response;

    try {
      response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        cache: "no-store",
      });
    } catch {
      throw new ApiError(
        "OFFLINE",
        "Tidak ada koneksi internet. Perubahan belum tersimpan."
      );
    }

    const body = (await response.json().catch(() => null)) as
      | { user?: { email?: string; name?: string }; message?: string }
      | null;

    if (!response.ok || !body?.user?.email) {
      throw new ApiError(
        "INVALID_CREDENTIALS",
        body?.message ?? "Email atau kata sandi tidak cocok."
      );
    }

    return {
      email: body.user.email,
      name: body.user.name ?? body.user.email.split("@")[0],
      storeName: "",
    };
  },

  async logout(): Promise<void> {
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        cache: "no-store",
      });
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
};
