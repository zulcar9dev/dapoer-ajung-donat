import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const OWNER_EMAIL = (process.env.SEED_OWNER_EMAIL ?? "ajung@dapoer.id")
  .trim()
  .toLowerCase();

function assert(condition, message) {
  if (!condition) throw new Error("GAGAL: " + message);
  console.log("OK  -", message);
}

function clientRequestId() {
  return crypto.randomUUID();
}

function futureIso(hours = 24) {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

async function rpc(userId, sql, values = []) {
  const rows = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`select set_config('app.user_id', ${userId}, true)`;
    return tx.$queryRawUnsafe(sql, ...values);
  });
  return rows[0]?.result ?? null;
}

const saleSql = "select public.create_sale($1::jsonb, $2::text, $3::text, $4::uuid) as result";
const orderSql = "select public.create_order($1::jsonb, $2::uuid) as result";
const statusSql = "select public.set_order_status($1::uuid, $2::text, $3::jsonb) as result";
const adjustSql = "select public.adjust_stock($1::uuid, $2::text, $3::integer, $4::text) as result";
const expenseSql = "select public.save_expense($1::jsonb) as result";
const resetSql = "select public.reset_demo_data($1::uuid) as result";

async function stockOf(productId) {
  const balance = await prisma.stockBalance.findUnique({ where: { productId } });
  return balance?.quantity ?? 0;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL wajib diisi.");

  const user = await prisma.user.findUnique({ where: { email: OWNER_EMAIL } });
  if (!user) throw new Error(`Akun seed ${OWNER_EMAIL} belum ada. Jalankan npm run seed dulu.`);

  const membership = await prisma.storeMember.findFirst({ where: { userId: user.id } });
  if (!membership) throw new Error("Keanggotaan toko tidak ditemukan.");
  const storeId = membership.storeId;
  const userId = user.id;

  const donat = await prisma.product.findFirst({ where: { storeId, type: "single" } });
  if (!donat) throw new Error("Produk satuan tidak ditemukan.");

  console.log(`Toko ${storeId} • produk ${donat.name} (${donat.id})\n`);

  // --- 1. Reset dan set stok dasar ---------------------------------------
  const reset1 = await rpc(userId, resetSql, [storeId]);
  assert(reset1?.ok === true, "reset_demo_data berhasil");

  await rpc(userId, adjustSql, [donat.id, "set", 1, "uji"]);
  assert((await stockOf(donat.id)) === 1, "stok disetel 1");

  // --- 2. Dua perangkat menjual stok terakhir bersamaan -------------------
  const [a, b] = await Promise.all([
    rpc(userId, saleSql, [JSON.stringify([{ productId: donat.id, quantity: 1 }]), "cash", null, clientRequestId()]),
    rpc(userId, saleSql, [JSON.stringify([{ productId: donat.id, quantity: 1 }]), "cash", null, clientRequestId()]),
  ]);

  const okCount = [a, b].filter((r) => r?.ok === true).length;
  assert(okCount === 1, "tepat satu penjualan berhasil pada stok terakhir");
  assert((await stockOf(donat.id)) === 0, "stok tidak negatif (berakhir 0)");

  const failed = [a, b].find((r) => r?.ok === false);
  assert(failed?.code === "INSUFFICIENT_STOCK", "penjualan yang kalah ditolak INSUFFICIENT_STOCK");

  // --- 3. Idempotensi client_request_id ----------------------------------
  await rpc(userId, adjustSql, [donat.id, "set", 5, "uji"]);
  const reqId = clientRequestId();
  const saleA = await rpc(userId, saleSql, [JSON.stringify([{ productId: donat.id, quantity: 2 }]), "cash", null, reqId]);
  const saleB = await rpc(userId, saleSql, [JSON.stringify([{ productId: donat.id, quantity: 2 }]), "cash", null, reqId]);
  assert(saleA?.ok === true && saleB?.ok === true, "penjualan idempoten mengembalikan sukses");
  assert(saleA?.sale?.id === saleB?.sale?.id, "permintaan ganda tidak membuat penjualan baru");
  assert((await stockOf(donat.id)) === 3, "stok hanya berkurang sekali");

  // --- 4. Pesanan: kurangi saat dibuat, selesai tanpa kurangi kedua kali --
  await rpc(userId, resetSql, [storeId]);
  await rpc(userId, adjustSql, [donat.id, "set", 10, "uji"]);

  const orderInput = {
    customerName: "Pelanggan Uji",
    customerPhone: "",
    scheduledAt: futureIso(24),
    fulfillment: "pickup",
    address: "",
    shippingCharged: 0,
    courierCost: 0,
    notes: "",
    items: [{ productId: donat.id, quantity: 2 }],
  };
  const orderRes = await rpc(userId, orderSql, [JSON.stringify(orderInput), clientRequestId()]);
  assert(orderRes?.ok === true, "pesanan dibuat");
  const orderId = orderRes.order.id;
  assert((await stockOf(donat.id)) === 8, "stok berkurang saat pesanan dibuat");

  const done = await rpc(userId, statusSql, [orderId, "completed", null]);
  assert(done?.ok === true, "pesanan ditandai selesai");
  assert((await stockOf(donat.id)) === 8, "stok tidak berkurang dua kali saat selesai");

  // --- 5. Pembatalan pesanan mengembalikan jumlah yang layak jual ---------
  const order2 = await rpc(userId, orderSql, [JSON.stringify({ ...orderInput, items: [{ productId: donat.id, quantity: 3 }] }), clientRequestId()]);
  assert(order2?.ok === true, "pesanan kedua dibuat");
  assert((await stockOf(donat.id)) === 5, "stok pesanan kedua berkurang");

  const cancelRes = await rpc(userId, statusSql, [order2.order.id, "cancelled", JSON.stringify({ [donat.id]: 2 })]);
  assert(cancelRes?.ok === true, "pesanan dibatalkan");
  assert((await stockOf(donat.id)) === 7, "stok dikembalikan sesuai jumlah yang dipilih (2)");

  // --- 6. Validasi tanggal biaya di level database ------------------------
  const future = new Date(Date.now() + 48 * 3600 * 1000);
  const futureDate = future.toISOString().slice(0, 10);
  const badExpense = await rpc(userId, expenseSql, [JSON.stringify({ date: futureDate, amount: 10000, note: "Uji" })]);
  assert(badExpense?.ok === false && badExpense?.code === "VALIDATION", "biaya bertanggal masa depan ditolak");

  // --- 7. Reset mengembalikan saldo ke pergerakan opening -----------------
  await rpc(userId, resetSql, [storeId]);
  const opening = await prisma.stockMovement.aggregate({
    where: { storeId, productId: donat.id, source: "opening" },
    _sum: { delta: true },
  });
  const expected = opening._sum.delta ?? 0;
  assert((await stockOf(donat.id)) === expected, `reset mengembalikan stok ke total opening (${expected})`);

  console.log("\nSemua uji konkurensi & integritas lulus.");
}

main()
  .catch((error) => {
    console.error("\n" + (error.message ?? error));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
