import { prisma } from "@/lib/db";

/**
 * Jembatan ke fungsi bisnis PostgreSQL.
 *
 * Semua penulisan data (penjualan, pesanan, stok, biaya) tetap berupa fungsi SQL
 * yang atomik. Server hanya:
 *   1. memverifikasi sesi pengguna,
 *   2. menetapkan `app.user_id` pada transaksi (menggantikan `auth.uid()`),
 *   3. memanggil fungsi bisnis dan mengembalikan amplop JSON-nya.
 *
 * Klien tidak pernah menentukan harga atau store id; keduanya dihitung server.
 */

export type RpcEnvelope = {
  ok?: boolean;
  code?: string;
  message?: string;
  details?: unknown;
  [key: string]: unknown;
};

type RpcSpec = {
  sql: string;
  params: (args: Record<string, unknown>) => unknown[];
};

const specs: Record<string, RpcSpec> = {
  get_my_store: {
    sql: "select public.get_my_store() as result",
    params: () => [],
  },
  get_store_snapshot: {
    sql: "select public.get_store_snapshot() as result",
    params: () => [],
  },
  create_sale: {
    sql: "select public.create_sale($1::jsonb, $2::text, $3::text, $4::uuid, $5::uuid) as result",
    params: (a) => [
      JSON.stringify(a.p_items ?? []),
      a.p_payment_method ?? null,
      a.p_note ?? null,
      a.p_client_request_id ?? null,
      a.p_kanal_id ?? null,
    ],
  },
  cancel_sale: {
    sql: "select public.cancel_sale($1::uuid) as result",
    params: (a) => [a.p_sale_id ?? null],
  },
  create_order: {
    sql: "select public.create_order($1::jsonb, $2::uuid) as result",
    params: (a) => [
      JSON.stringify(a.p_input ?? {}),
      a.p_client_request_id ?? null,
    ],
  },
  update_order: {
    sql: "select public.update_order($1::uuid, $2::jsonb) as result",
    params: (a) => [
      a.p_order_id ?? null,
      JSON.stringify(a.p_input ?? {}),
    ],
  },
  set_order_status: {
    sql: "select public.set_order_status($1::uuid, $2::text, $3::jsonb) as result",
    params: (a) => [
      a.p_order_id ?? null,
      a.p_status ?? null,
      a.p_returned_items == null
        ? null
        : JSON.stringify(a.p_returned_items),
    ],
  },
  add_order_payment: {
    sql: "select public.add_order_payment($1::uuid, $2::integer, $3::text, $4::uuid) as result",
    params: (a) => [
      a.p_order_id ?? null,
      a.p_amount ?? null,
      a.p_method ?? null,
      a.p_client_request_id ?? null,
    ],
  },
  adjust_stock: {
    sql: "select public.adjust_stock($1::uuid, $2::text, $3::integer, $4::text) as result",
    params: (a) => [
      a.p_product_id ?? null,
      a.p_mode ?? null,
      a.p_amount ?? null,
      a.p_reason ?? null,
    ],
  },
  save_product: {
    sql: "select public.save_product($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  save_expense: {
    sql: "select public.save_expense($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  delete_expense: {
    sql: "select public.delete_expense($1::uuid) as result",
    params: (a) => [a.p_expense_id ?? null],
  },
  upsert_bahan_baku: {
    sql: "select public.upsert_bahan_baku($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  create_pembelian_bahan: {
    sql: "select public.create_pembelian_bahan($1::jsonb, $2::uuid) as result",
    params: (a) => [
      JSON.stringify(a.p_input ?? {}),
      a.p_client_request_id ?? null,
    ],
  },
  save_resep_produk: {
    sql: "select public.save_resep_produk($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  save_mode_resep_produk: {
    sql: "select public.save_mode_resep_produk($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  save_produksi_harian: {
    sql: "select public.save_produksi_harian($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  delete_bahan_baku: {
    sql: "select public.delete_bahan_baku($1::uuid) as result",
    params: (a) => [a.p_id ?? null],
  },
  delete_resep_produk: {
    sql: "select public.delete_resep_produk($1::uuid) as result",
    params: (a) => [a.p_id ?? null],
  },
  hitung_hpp_produk: {
    sql: "select public.hitung_hpp_produk($1::uuid) as result",
    params: (a) => [a.p_produk_id ?? null],
  },
  hitung_hpp_harian: {
    sql: "select public.hitung_hpp_harian($1::date) as result",
    params: (a) => [a.p_tanggal ?? null],
  },
  get_pengaturan_toko: {
    sql: "select public.get_pengaturan_toko() as result",
    params: () => [],
  },
  save_pengaturan_toko: {
    sql: "select public.save_pengaturan_toko($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  save_produk_biaya: {
    sql: "select public.save_produk_biaya($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  koreksi_stok_bahan: {
    sql: "select public.koreksi_stok_bahan($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  rekomendasi_harga_produk: {
    sql: "select public.rekomendasi_harga_produk($1::uuid, $2::numeric) as result",
    params: (a) => [a.p_produk_id ?? null, a.p_margin_persen ?? null],
  },
  terapkan_harga_produk: {
    sql: "select public.terapkan_harga_produk($1::uuid, $2::integer, $3::text) as result",
    params: (a) => [
      a.p_produk_id ?? null,
      a.p_harga ?? null,
      a.p_sumber ?? "rekomendasi",
    ],
  },
  upsert_kanal_penjualan: {
    sql: "select public.upsert_kanal_penjualan($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  delete_kanal_penjualan: {
    sql: "select public.delete_kanal_penjualan($1::uuid) as result",
    params: (a) => [a.p_id ?? null],
  },
  save_produk_harga_kanal: {
    sql: "select public.save_produk_harga_kanal($1::jsonb) as result",
    params: (a) => [JSON.stringify(a.p_input ?? {})],
  },
  delete_produk_harga_kanal: {
    sql: "select public.delete_produk_harga_kanal($1::uuid) as result",
    params: (a) => [a.p_id ?? null],
  },
};

export const rpcMethodNames = new Set(Object.keys(specs));

async function run<T>(
  userId: string,
  sql: string,
  values: unknown[],
  sumber?: string
): Promise<T | null> {
  const rows = await prisma.$transaction(async (tx) => {
    // `true` = pengaturan hanya berlaku untuk transaksi ini.
    await tx.$executeRaw`select set_config('app.user_id', ${userId}, true)`;
    if (sumber) {
      await tx.$executeRaw`select set_config('app.audit_sumber', ${sumber}, true)`;
    }
    return tx.$queryRawUnsafe<Array<{ result: T }>>(sql, ...values);
  });

  return rows[0]?.result ?? null;
}

export async function runRpc(
  userId: string,
  method: string,
  args: Record<string, unknown> = {},
  opts?: { sumber?: string }
): Promise<RpcEnvelope | null> {
  const spec = specs[method];
  if (!spec) return null;

  return run<RpcEnvelope>(userId, spec.sql, spec.params(args), opts?.sumber);
}

/**
 * Reset data demo. Hanya dipanggil route development setelah sesi diperiksa dan
 * store id diambil dari keanggotaan pengguna (bukan dari klien).
 */
export async function resetDemoData(
  userId: string,
  storeId: string
): Promise<RpcEnvelope | null> {
  return run<RpcEnvelope>(
    userId,
    "select public.reset_demo_data($1::uuid) as result",
    [storeId]
  );
}
