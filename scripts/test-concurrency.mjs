import { createAdminClient, createClient } from "@insforge/sdk";

const URL = process.env.NEXT_PUBLIC_INSFORGE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY;
const ADMIN_KEY = process.env.INSFORGE_API_KEY;
const EMAIL = process.env.SEED_OWNER_EMAIL ?? "ajung@dapoer.id";
const PASSWORD = process.env.SEED_OWNER_PASSWORD;
const OPENING_STOCK = Number(process.env.SEED_OPENING_STOCK ?? 96);

if (!URL || !ANON_KEY || !ADMIN_KEY || !PASSWORD) {
  throw new Error("Env uji belum lengkap. Periksa .env.local.");
}

const admin = createAdminClient({ baseUrl: URL, apiKey: ADMIN_KEY });

let passed = 0;
let failed = 0;
const failures = [];

function check(label, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    failures.push(label);
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

async function makeSession(label) {
  const client = createClient({ baseUrl: URL, anonKey: ANON_KEY });
  const { data, error } = await client.auth.signInWithPassword({
    email: EMAIL,
    password: PASSWORD,
  });

  if (error || !data?.user) {
    throw new Error(`Login ${label} gagal: ${error?.message ?? "tidak diketahui"}`);
  }

  return client;
}

async function rpc(client, name, args = {}) {
  const { data, error } = await client.database.rpc(name, args);

  if (error) {
    throw new Error(`RPC ${name} gagal: ${error.message ?? JSON.stringify(error)}`);
  }

  return data;
}

async function snapshot(client) {
  const result = await rpc(client, "get_store_snapshot");
  if (!result?.ok) {
    throw new Error(`Snapshot gagal: ${result?.message ?? "tidak diketahui"}`);
  }
  return result.store;
}

function stockOf(store, productId) {
  return store.stocks?.[productId] ?? 0;
}

function witaDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

async function main() {
  const clientA = await makeSession("sesi A");
  const clientB = await makeSession("sesi B");

  section("1. Identitas toko dan snapshot");
  const myStore = await rpc(clientA, "get_my_store");
  check("get_my_store mengembalikan toko", myStore?.ok === true && myStore.storeName === "Dapoer Ajung", JSON.stringify(myStore));

  const base = await snapshot(clientA);
  const donat = base.products.find((product) => product.type === "single");
  const paket = base.products.find((product) => product.type === "package" && product.components.length === 1);

  check("ada produk satuan", Boolean(donat), "produk satuan tidak ditemukan");
  check("ada produk paket", Boolean(paket), "produk paket tidak ditemukan");

  if (!donat || !paket) throw new Error("Data seed tidak lengkap.");

  section("2. Dua sesi menjual stok terakhir bersamaan");
  const setOne = await rpc(clientA, "adjust_stock", {
    p_product_id: donat.id,
    p_mode: "set",
    p_amount: 1,
    p_reason: "Uji konkurensi",
  });
  check("stok diatur menjadi 1", setOne?.ok === true && stockOf(setOne.store, donat.id) === 1, JSON.stringify(setOne));

  const saleArgs = (client) => [
    client,
    "create_sale",
    {
      p_items: [{ productId: donat.id, quantity: 1 }],
      p_payment_method: "cash",
      p_client_request_id: crypto.randomUUID(),
    },
  ];

  const [saleA, saleB] = await Promise.all([
    rpc(...saleArgs(clientA)),
    rpc(...saleArgs(clientB)),
  ]);

  const successes = [saleA, saleB].filter((result) => result?.ok === true);
  const failuresStock = [saleA, saleB].filter(
    (result) => result?.ok === false && result.code === "INSUFFICIENT_STOCK"
  );

  check("tepat satu penjualan berhasil", successes.length === 1, `sukses=${successes.length}`);
  check("tepat satu ditolak karena stok", failuresStock.length === 1, `ditolak=${failuresStock.length}`);

  const afterRace = await snapshot(clientA);
  check("stok akhir 0, tidak negatif", stockOf(afterRace, donat.id) === 0, `stok=${stockOf(afterRace, donat.id)}`);

  section("3. Idempotency dan pembatalan penjualan");
  await rpc(clientA, "adjust_stock", {
    p_product_id: donat.id,
    p_mode: "set",
    p_amount: 10,
    p_reason: "Persiapan uji idempotency",
  });

  const requestId = crypto.randomUUID();
  const first = await rpc(clientA, "create_sale", {
    p_items: [{ productId: donat.id, quantity: 1 }],
    p_payment_method: "qris",
    p_client_request_id: requestId,
  });
  const second = await rpc(clientA, "create_sale", {
    p_items: [{ productId: donat.id, quantity: 1 }],
    p_payment_method: "qris",
    p_client_request_id: requestId,
  });

  check("permintaan pertama berhasil", first?.ok === true, JSON.stringify(first));
  check("permintaan ulang mengembalikan transaksi yang sama", second?.ok === true && second.sale?.id === first.sale?.id, JSON.stringify(second));
  check("stok hanya berkurang sekali", stockOf(second.store, donat.id) === 9, `stok=${stockOf(second.store, donat.id)}`);

  const beforeCancel = stockOf(second.store, donat.id);
  const cancelled = await rpc(clientA, "cancel_sale", { p_sale_id: first.sale.id });
  check("pembatalan penjualan berhasil", cancelled?.ok === true, JSON.stringify(cancelled));
  check("stok kembali setelah pembatalan", stockOf(cancelled.store, donat.id) === beforeCancel + 1, `stok=${stockOf(cancelled.store, donat.id)}`);

  const cancelAgain = await rpc(clientA, "cancel_sale", { p_sale_id: first.sale.id });
  check("pembatalan ganda ditolak", cancelAgain?.ok === false && cancelAgain.code === "CONFLICT", JSON.stringify(cancelAgain));

  section("4. Siklus pesanan: buat, ubah, selesai, batal");
  await rpc(clientA, "adjust_stock", {
    p_product_id: donat.id,
    p_mode: "set",
    p_amount: 50,
    p_reason: "Persiapan uji pesanan",
  });

  const orderPayload = (quantity) => ({
    customerName: "Uji Otomatis",
    customerPhone: "081200000000",
    scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    fulfillment: "pickup",
    address: "",
    shippingCharged: 0,
    courierCost: 0,
    notes: "Pesanan uji",
    items: [{ productId: donat.id, quantity }],
  });

  const order = await rpc(clientA, "create_order", { p_input: orderPayload(1) });
  check("pesanan dibuat", order?.ok === true, JSON.stringify(order));
  check("stok terpotong saat pesanan dibuat", stockOf(order.store, donat.id) === 49, `stok=${stockOf(order.store, donat.id)}`);

  const updated = await rpc(clientA, "update_order", {
    p_order_id: order.order.id,
    p_input: orderPayload(2),
  });
  check("pesanan diubah", updated?.ok === true, JSON.stringify(updated));
  check("selisih stok diterapkan sekali", stockOf(updated.store, donat.id) === 48, `stok=${stockOf(updated.store, donat.id)}`);

  const paid = await rpc(clientA, "add_order_payment", {
    p_order_id: order.order.id,
    p_amount: 5000,
    p_method: "transfer",
    p_client_request_id: crypto.randomUUID(),
  });
  check("pembayaran pesanan tercatat", paid?.ok === true, JSON.stringify(paid));

  const overpay = await rpc(clientA, "add_order_payment", {
    p_order_id: order.order.id,
    p_amount: 999999,
    p_method: "cash",
    p_client_request_id: crypto.randomUUID(),
  });
  check("pembayaran melebihi tagihan ditolak", overpay?.ok === false && overpay.code === "VALIDATION", JSON.stringify(overpay));

  const beforeComplete = stockOf(paid.store, donat.id);
  const completed = await rpc(clientA, "set_order_status", {
    p_order_id: order.order.id,
    p_status: "completed",
  });
  check("pesanan selesai walau belum lunas", completed?.ok === true, JSON.stringify(completed));
  check("selesai tidak memotong stok lagi", stockOf(completed.store, donat.id) === beforeComplete, `stok=${stockOf(completed.store, donat.id)}`);

  const cancelCompleted = await rpc(clientA, "set_order_status", {
    p_order_id: order.order.id,
    p_status: "cancelled",
  });
  check("pesanan selesai tidak bisa dibatalkan", cancelCompleted?.ok === false && cancelCompleted.code === "CONFLICT", JSON.stringify(cancelCompleted));

  const order2 = await rpc(clientA, "create_order", { p_input: orderPayload(3) });
  const beforePartial = stockOf(order2.store, donat.id);
  const partial = await rpc(clientA, "set_order_status", {
    p_order_id: order2.order.id,
    p_status: "cancelled",
    p_returned_items: { [donat.id]: 1 },
  });
  check("pembatalan sebagian diterima", partial?.ok === true, JSON.stringify(partial));
  check(
    "hanya jumlah yang dikembalikan masuk stok",
    stockOf(partial.store, donat.id) === beforePartial + 1,
    `sebelum=${beforePartial}, sesudah=${stockOf(partial.store, donat.id)}`
  );

  section("5. Produk, biaya, dan reset");
  const lockedEdit = await rpc(clientA, "save_product", {
    p_input: {
      id: donat.id,
      name: donat.name,
      category: donat.category,
      type: donat.type,
      unit: "pcs",
      price: donat.price,
      description: donat.description,
      active: donat.active,
      components: [],
    },
  });
  check("tipe/satuan produk terpakai terkunci", lockedEdit?.ok === false && lockedEdit.code === "CONFLICT", JSON.stringify(lockedEdit));

  const expense = await rpc(clientA, "save_expense", {
    p_input: { date: witaDateKey(), amount: 15000, note: "Uji biaya" },
  });
  check("biaya dibuat", expense?.ok === true, JSON.stringify(expense));

  const futureExpense = await rpc(clientA, "save_expense", {
    p_input: {
      date: witaDateKey(new Date(Date.now() + 86_400_000)),
      amount: 1000,
      note: "Uji biaya masa depan",
    },
  });
  check(
    "tanggal biaya masa depan ditolak",
    futureExpense?.ok === false && futureExpense.code === "VALIDATION",
    JSON.stringify(futureExpense)
  );

  const removed = await rpc(clientA, "delete_expense", {
    p_expense_id: expense.store.expenses.find((item) => item.note === "Uji biaya")?.id,
  });
  check("biaya dihapus", removed?.ok === true, JSON.stringify(removed));

  // Reset hanya boleh lewat admin key, bukan sesi authenticated biasa.
  const reset = await rpc(admin, "reset_demo_data", {
    p_store_id: myStore.storeId,
  });
  check("reset data berhasil", reset?.ok === true, JSON.stringify(reset));
  check(
    "stok kembali ke stok awal",
    stockOf(reset.store, donat.id) === OPENING_STOCK,
    `stok=${stockOf(reset.store, donat.id)}, awal=${OPENING_STOCK}`
  );
  check("transaksi uji dibersihkan", reset.store.sales.length === 0 && reset.store.orders.length === 0, `sales=${reset.store.sales.length}, orders=${reset.store.orders.length}`);

  section("Ringkasan");
  console.log(`  Lulus: ${passed}`);
  console.log(`  Gagal: ${failed}`);

  if (failed > 0) {
    console.log("\nUji gagal:");
    for (const failure of failures) console.log(`  - ${failure}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("\nUji berhenti karena kesalahan:");
  console.error(error.message ?? error);
  process.exitCode = 1;
});
