import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { runRpc } from "@/server/rpc";

/**
 * Asisten operasional Telegram.
 *
 * Perintah baca hanya membaca snapshot toko. Perintah tulis (terapkan harga,
 * koreksi stok) hanya membuat usulan aksi di `telegram_pending_aksi`; data
 * baru ditulis lewat RPC setelah pemilik menekan tombol konfirmasi. Klaim
 * aksi dilakukan atomik (pending -> processing) agar tidak tertulis ganda.
 */

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;

type SnapshotProduct = {
  id: string;
  name: string;
  type: string;
  unit: string;
  price: number;
  active: boolean;
};

type SnapshotBahan = {
  id: string;
  name: string;
  satuan: string;
  satuanBeli: string;
  isiKemasan: number;
  stokMinimum: number;
  hargaPokokPerSatuan: number;
  stokTersedia: number;
  aktif: boolean;
};

type SnapshotMargin = {
  produkId: string;
  nama: string;
  tipe: string;
  aktif: boolean;
  hargaJual: number;
  hppDasarPerPcs: number;
  rbCostPerPcs: number;
  hppRealPerPcs: number;
  marginPersen: number | null;
  diBawahTarget: boolean;
  rekomendasiHarga: number;
};

type SnapshotSale = {
  at: string;
  total: number;
  status: string;
};

type SnapshotProduksi = {
  tanggal: string;
  jumlahHasil: number;
  totalHpp: number;
};

type SnapshotHarga = {
  bahanBakuId: string;
  harga: number;
  sumber: string;
  createdAt: string;
};

type SnapshotMutasi = {
  bahanBakuId: string;
  tanggal: string;
  delta: number;
  stokSetelah: number;
  sumber: string;
  alasan: string;
  createdAt: string;
};

type SnapshotKanal = {
  id: string;
  nama: string;
  feePersen: number;
  feeTetap: number;
  aktif: boolean;
};

type SnapshotHargaKanal = {
  id: string;
  produkId: string;
  kanalId: string;
  nama: string;
  namaKanal: string;
  feePersen: number;
  feeTetap: number;
  diskonPersen: number;
  hargaDaftar: number;
  hargaBayar: number;
  diterima: number;
  marginPersen: number | null;
  valid: boolean;
  aktif: boolean;
};

export type AssistantSnapshot = {
  storeName: string;
  products: SnapshotProduct[];
  stocks: Record<string, number>;
  bahanBaku: SnapshotBahan[];
  marginDashboard: SnapshotMargin[];
  sales: SnapshotSale[];
  produksiHarian: SnapshotProduksi[];
  bahanHarga: SnapshotHarga[];
  stokMutasi: SnapshotMutasi[];
  kanalPenjualan: SnapshotKanal[];
  hargaKanalDashboard: SnapshotHargaKanal[];
};

export type AssistantReply = {
  text: string;
  replyMarkup?: unknown;
  /** Bila diisi, webhook mengirim file ini sebagai dokumen, bukan pesan teks. */
  document?: {
    filename: string;
    content: string;
  };
};

export async function resolveOwnerUserId(): Promise<string | null> {
  const configured = process.env.TELEGRAM_OWNER_USER_ID?.trim();
  if (configured) return configured;

  const user = await prisma.user.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return user?.id ?? null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function rupiah(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

export function formatQty(value: number): string {
  return String(Math.round(value * 1000) / 1000).replace(".", ",");
}

function formatDate(value: string | Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function businessDayKey(offsetDays = 0): string {
  const at = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

function businessDayKeyOf(value: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export async function loadSnapshot(userId: string): Promise<AssistantSnapshot | null> {
  const result = await runRpc(userId, "get_store_snapshot", {});
  if (!result?.ok || !result.store) return null;
  return result.store as unknown as AssistantSnapshot;
}

export function findProduct(snapshot: AssistantSnapshot, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return { match: null, candidates: [] as SnapshotProduct[] };

  const exact = snapshot.products.find(
    (product) => product.name.toLowerCase() === needle
  );
  if (exact) return { match: exact, candidates: [] as SnapshotProduct[] };

  const candidates = snapshot.products.filter((product) =>
    product.name.toLowerCase().includes(needle)
  );
  return {
    match: candidates.length === 1 ? candidates[0] : null,
    candidates,
  };
}

export function findBahan(snapshot: AssistantSnapshot, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return { match: null, candidates: [] as SnapshotBahan[] };

  const exact = snapshot.bahanBaku.find(
    (bahan) => bahan.name.toLowerCase() === needle
  );
  if (exact) return { match: exact, candidates: [] as SnapshotBahan[] };

  const candidates = snapshot.bahanBaku.filter((bahan) =>
    bahan.name.toLowerCase().includes(needle)
  );
  return {
    match: candidates.length === 1 ? candidates[0] : null,
    candidates,
  };
}

function lowStockBahan(snapshot: AssistantSnapshot): SnapshotBahan[] {
  return snapshot.bahanBaku
    .filter(
      (bahan) =>
        bahan.aktif && bahan.stokMinimum > 0 && bahan.stokTersedia <= bahan.stokMinimum
    )
    .sort((a, b) => {
      const ratioA = a.stokMinimum > 0 ? a.stokTersedia / a.stokMinimum : 0;
      const ratioB = b.stokMinimum > 0 ? b.stokTersedia / b.stokMinimum : 0;
      return ratioA - ratioB;
    });
}

function formatLowStock(snapshot: AssistantSnapshot): string {
  const items = lowStockBahan(snapshot);
  if (items.length === 0) return "";
  return items
    .slice(0, 6)
    .map(
      (bahan) =>
        `• ${escapeHtml(bahan.name)} — ${formatQty(bahan.stokTersedia)} ${bahan.satuan} (min ${formatQty(
          bahan.stokMinimum
        )} ${bahan.satuan})`
    )
    .join("\n");
}

/**
 * Dipakai webhook setelah pembelian disimpan untuk memberi peringatan stok.
 */
export function formatStockAlerts(store: unknown): string {
  if (!store || typeof store !== "object") return "";
  const snapshot = store as Partial<AssistantSnapshot>;
  if (!Array.isArray(snapshot.bahanBaku)) return "";
  return formatLowStock(snapshot as AssistantSnapshot);
}

function buildMenu(snapshot: AssistantSnapshot): AssistantReply {
  return {
    text: [
      "🍩 <b>Asisten Dapoer Ajung</b>",
      `Toko: <b>${escapeHtml(snapshot.storeName)}</b>`,
      "",
      "Pilih perintah:",
      "/hpp <i>nama produk</i> — rincian HPP",
      "/harga <i>nama produk</i> [margin] — rekomendasi harga (+ tombol terapkan)",
      "/terapkan <i>nama produk</i> [margin] — terapkan harga rekomendasi",
      "/stok [nama bahan] — stok bahan",
      "/bahan <i>nama bahan</i> — riwayat harga &amp; mutasi",
      "/koreksi <i>nama bahan</i> — koreksi stok (wajib alasan)",
      "/ringkasan — rekap hari ini",
      "/ekspor — kirim CSV HPP &amp; margin",
      "/kanal <i>nama produk</i> — harga per kanal",
      "/batal — batalkan struk/aksi yang menunggu",
      "Atau tanya biasa, contoh: <i>\"stok tepung berapa?\"</i>",
      "Atau catat bahan: kirim daftar seperti <i>\"1 Tepung terigu 1.000 gram Rp17.200/kg\"</i>",
      "Atau catat: <i>\"catat pesanan Bu Rina, 10 donat, besok jam 3 sore\"</i>",
      "",
      "Perubahan harga/stok hanya disimpan setelah Anda menekan tombol konfirmasi.",
      "",
      "Atau kirim <b>foto struk pembelian</b>.",
    ].join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "📊 Cek HPP", callback_data: "menu_hpp" },
          { text: "📦 Cek stok", callback_data: "menu_stok" },
        ],
        [
          { text: "🧾 Rekap hari ini", callback_data: "menu_ringkasan" },
          { text: "📤 Ekspor CSV", callback_data: "menu_ekspor" },
        ],
      ],
    },
  };
}

function formatHpp(
  snapshot: AssistantSnapshot,
  product: SnapshotProduct,
  detail: Record<string, unknown>
): AssistantReply {
  const rincian = Array.isArray(detail.rincian)
    ? (detail.rincian as Array<Record<string, unknown>>)
    : [];
  const lines = rincian.slice(0, 8).map((row) => {
    if (product.type === "package") {
      return `• ${escapeHtml(String(row.nama ?? "Isi"))} × ${formatQty(
        Number(row.qty ?? 0)
      )} = ${rupiah(Number(row.subtotal ?? 0))}`;
    }
    return `• ${escapeHtml(String(row.nama ?? "Bahan"))} ${formatQty(
      Number(row.qtyPerPcs ?? 0)
    )} ${String(row.satuan ?? "")} × ${rupiah(
      Number(row.hargaPokokPerSatuan ?? 0)
    )} = ${rupiah(Number(row.subtotal ?? 0))}`;
  });

  const margin = detail.marginPersen;
  const rbMode = String(detail.rbMode ?? "persen");

  return {
    text: [
      `🧮 <b>HPP ${escapeHtml(product.name)}</b>`,
      product.type === "package" ? "<i>Produk paket</i>" : "<i>Produk satuan</i>",
      "",
      ...lines,
      lines.length > 0 ? "" : "",
      `Bahan          ${rupiah(Number(detail.hargaBahanPerPcs ?? rincian.reduce((sum, row) => sum + Number(row.subtotal ?? 0), 0)))}`,
      `Langsung       ${rupiah(Number(detail.biayaLangsungPerPcs ?? 0))}`,
      `Kemasan        ${rupiah(Number(detail.biayaKemasanPerPcs ?? 0))}`,
      `<b>HPP Dasar      ${rupiah(Number(detail.hppDasarPerPcs ?? 0))}</b>`,
      `RB ${rbMode === "nominal" ? "nominal" : `${formatQty(Number(detail.rbNilai ?? 0))}%`}        ${rupiah(Number(detail.rbCostPerPcs ?? 0))}`,
      `<b>HPP Real       ${rupiah(Number(detail.hppRealPerPcs ?? 0))}</b>`,
      "",
      `Harga jual     ${rupiah(Number(detail.hargaJual ?? product.price))}`,
      `Margin         ${margin === null || margin === undefined ? "—" : `${Number(margin).toLocaleString("id-ID")}%`}`,
    ].join("\n"),
  };
}

function formatHarga(
  snapshot: AssistantSnapshot,
  product: SnapshotProduct,
  detail: Record<string, unknown>
): AssistantReply {
  const hppReal = Number(detail.hppRealPerPcs ?? 0);
  const rekomendasi = Number(detail.rekomendasiHarga ?? 0);
  const margin = Number(detail.marginPersen ?? 0);
  const marginSekarang =
    Number(detail.hargaSekarang ?? 0) > 0
      ? ((Number(detail.hargaSekarang ?? 0) - hppReal) /
          Number(detail.hargaSekarang ?? 1)) *
        100
      : null;

  return {
    text: [
      `💰 <b>Rekomendasi harga ${escapeHtml(product.name)}</b>`,
      "",
      `HPP Real       ${rupiah(hppReal)}`,
      `Target margin  ${margin.toLocaleString("id-ID")}%`,
      `Pembulatan     ${rupiah(Number(detail.pembulatan ?? 500))}`,
      "",
      `Harga sekarang ${rupiah(Number(detail.hargaSekarang ?? 0))}`,
      `Rekomendasi    <b>${rupiah(rekomendasi)}</b>`,
      marginSekarang === null
        ? "Margin sekarang —"
        : `Margin sekarang ${(Math.round(marginSekarang * 10) / 10).toLocaleString("id-ID")}%`,
      "",
      "<i>Harga belum diubah. Terapkan lewat tombol di tab Harga &amp; Margin pada web.</i>",
    ].join("\n"),
  };
}

function formatStok(snapshot: AssistantSnapshot, query: string): AssistantReply {
  if (query) {
    const { match, candidates } = findBahan(snapshot, query);
    if (!match) {
      return {
        text:
          candidates.length > 1
            ? [
                "Bahan yang cocok lebih dari satu:",
                ...candidates.slice(0, 10).map((bahan) => `• ${escapeHtml(bahan.name)}`),
                "",
                "Ketik nama yang lebih spesifik.",
              ].join("\n")
            : `Bahan "${escapeHtml(query)}" tidak ditemukan.`,
      };
    }

    const isLow = match.stokMinimum > 0 && match.stokTersedia <= match.stokMinimum;
    return {
      text: [
        `📦 <b>${escapeHtml(match.name)}</b>`,
        "",
        `Stok        ${formatQty(match.stokTersedia)} ${match.satuan}`,
        `Minimum     ${formatQty(match.stokMinimum)} ${match.satuan}`,
        `Harga       ${rupiah(match.hargaPokokPerSatuan)} / ${match.satuan}`,
        match.isiKemasan > 1
          ? `Kemasan     1 ${match.satuanBeli || "kemasan"} = ${formatQty(
              match.isiKemasan
            )} ${match.satuan}`
          : "",
        "",
        isLow ? "⚠️ <b>Stok di bawah minimum.</b>" : "✅ Stok di atas minimum.",
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }

  const sorted = [...snapshot.bahanBaku]
    .filter((bahan) => bahan.aktif)
    .sort((a, b) => {
      const aLow = a.stokMinimum > 0 && a.stokTersedia <= a.stokMinimum;
      const bLow = b.stokMinimum > 0 && b.stokTersedia <= b.stokMinimum;
      if (aLow !== bLow) return aLow ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  return {
    text: [
      `📦 <b>Stok bahan (${sorted.length})</b>`,
      "",
      ...sorted
        .slice(0, 25)
        .map((bahan) => {
          const low =
            bahan.stokMinimum > 0 && bahan.stokTersedia <= bahan.stokMinimum;
          return `${low ? "⚠️" : "•"} ${escapeHtml(bahan.name)}: ${formatQty(
            bahan.stokTersedia
          )} ${bahan.satuan}${low ? ` (min ${formatQty(bahan.stokMinimum)})` : ""}`;
        }),
      sorted.length > 25 ? `… dan ${sorted.length - 25} bahan lain.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

function formatBahan(snapshot: AssistantSnapshot, query: string): AssistantReply {
  const { match, candidates } = findBahan(snapshot, query);
  if (!match) {
    return {
      text:
        candidates.length > 1
          ? [
              "Bahan yang cocok lebih dari satu:",
              ...candidates.slice(0, 10).map((bahan) => `• ${escapeHtml(bahan.name)}`),
            ].join("\n")
          : `Bahan "${escapeHtml(query)}" tidak ditemukan.`,
    };
  }

  const harga = snapshot.bahanHarga
    .filter((row) => row.bahanBakuId === match.id)
    .slice(0, 5);
  const mutasi = snapshot.stokMutasi
    .filter((row) => row.bahanBakuId === match.id)
    .slice(0, 5);

  return {
    text: [
      `🧾 <b>${escapeHtml(match.name)}</b>`,
      `Harga sekarang ${rupiah(match.hargaPokokPerSatuan)} / ${match.satuan}`,
      `Stok ${formatQty(match.stokTersedia)} ${match.satuan}`,
      "",
      "<b>Riwayat harga</b>",
      ...(harga.length > 0
        ? harga.map(
            (row) =>
              `• ${formatDate(row.createdAt)} — ${rupiah(row.harga)} (${row.sumber})`
          )
        : ["• Belum ada riwayat."]),
      "",
      "<b>Mutasi stok terakhir</b>",
      ...(mutasi.length > 0
        ? mutasi.map(
            (row) =>
              `• ${formatDate(row.createdAt)} — ${row.delta > 0 ? "+" : ""}${formatQty(
                row.delta
              )} → ${formatQty(row.stokSetelah)} (${row.alasan || row.sumber})`
          )
        : ["• Belum ada mutasi."]),
    ].join("\n"),
  };
}

function formatRingkasan(
  snapshot: AssistantSnapshot,
  dayKey: string,
  title: string,
  pendingDrafts = 0
): AssistantReply {
  const sales = snapshot.sales.filter(
    (sale) => sale.status === "completed" && businessDayKeyOf(sale.at) === dayKey
  );
  const totalPenjualan = sales.reduce((sum, sale) => sum + sale.total, 0);

  const produksi = snapshot.produksiHarian.filter((row) =>
    String(row.tanggal).startsWith(dayKey)
  );
  const totalProduksi = produksi.reduce((sum, row) => sum + row.jumlahHasil, 0);
  const totalHpp = produksi.reduce((sum, row) => sum + row.totalHpp, 0);

  const diBawahTarget = snapshot.marginDashboard.filter(
    (row) => row.aktif && row.diBawahTarget
  );
  const stokMenipis = formatLowStock(snapshot);

  return {
    text: [
      `🧾 <b>${title} — ${formatDate(`${dayKey}T00:00:00+08:00`)}</b>`,
      "",
      `Penjualan       ${rupiah(totalPenjualan)} (${sales.length} transaksi)`,
      `Produksi        ${totalProduksi} pcs`,
      `HPP produksi    ${rupiah(totalHpp)}`,
      "",
      stokMenipis ? `<b>Stok menipis</b>\n${stokMenipis}` : "✅ Tidak ada stok menipis.",
      diBawahTarget.length > 0
        ? `\n⚠️ <b>Margin di bawah target:</b> ${diBawahTarget
            .slice(0, 5)
            .map((row) => escapeHtml(row.nama))
            .join(", ")}`
        : "",
      pendingDrafts > 0
        ? `\n📝 ${pendingDrafts} hal menunggu konfirmasi.`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildMarginCsv(snapshot: AssistantSnapshot): string {
  const header = [
    "Produk",
    "Tipe",
    "Aktif",
    "Harga Jual (Rp)",
    "HPP Dasar (Rp)",
    "RB Cost (Rp)",
    "HPP Real (Rp)",
    "Margin (%)",
    "Di Bawah Target",
    "Rekomendasi Harga (Rp)",
  ];

  const rows = snapshot.marginDashboard.map((item) => [
    item.nama,
    item.tipe === "package" ? "Paket" : "Satuan",
    item.aktif ? "Ya" : "Tidak",
    item.hargaJual,
    item.hppDasarPerPcs,
    item.rbCostPerPcs,
    item.hppRealPerPcs,
    item.marginPersen === null ? "" : item.marginPersen,
    item.diBawahTarget ? "Ya" : "Tidak",
    item.rekomendasiHarga,
  ]);

  return `\uFEFF${[header, ...rows]
    .map((row) => row.map(escapeCsvCell).join(";"))
    .join("\n")}`;
}

function formatKanalList(snapshot: AssistantSnapshot): AssistantReply {
  const kanals = snapshot.kanalPenjualan ?? [];
  const rows = snapshot.hargaKanalDashboard ?? [];

  if (kanals.length === 0) {
    return {
      text: "🏪 Belum ada kanal penjualan. Tambahkan lewat web di tab Harga &amp; Margin, seksi Kanal &amp; Promo.",
    };
  }

  return {
    text: [
      `🏪 <b>Kanal penjualan (${kanals.length})</b>`,
      "",
      ...kanals.map((kanal) => {
        const count = rows.filter((row) => row.kanalId === kanal.id).length;
        return `• <b>${escapeHtml(kanal.nama)}</b> — fee ${formatQty(
          kanal.feePersen
        )}%${kanal.feeTetap > 0 ? ` + ${rupiah(kanal.feeTetap)}` : ""}${
          kanal.aktif ? "" : " (nonaktif)"
        } · ${count} produk`;
      }),
      "",
      "Ketik /kanal diikuti nama produk untuk melihat harga per kanal.",
    ].join("\n"),
  };
}

function formatKanalProduk(
  snapshot: AssistantSnapshot,
  product: SnapshotProduct
): AssistantReply {
  const rows = (snapshot.hargaKanalDashboard ?? []).filter(
    (row) => row.produkId === product.id
  );

  if (rows.length === 0) {
    return {
      text: `🏪 <b>${escapeHtml(product.name)}</b> belum punya harga di kanal mana pun.\nTambahkan barisnya lewat web (tab Harga &amp; Margin → Kanal &amp; Promo).`,
    };
  }

  return {
    text: [
      `🏪 <b>Harga kanal ${escapeHtml(product.name)}</b>`,
      "<i>Harga referensi — POS tetap memakai harga jual produk.</i>",
      "",
      ...rows.map((row) =>
        [
          `<b>${escapeHtml(row.namaKanal)}</b>`,
          `Daftar ${rupiah(row.hargaDaftar)} · diskon ${formatQty(row.diskonPersen)}%`,
          `Bayar ${rupiah(row.hargaBayar)} · diterima ${rupiah(row.diterima)}`,
          `Margin ${
            row.marginPersen === null
              ? "—"
              : `${row.marginPersen.toLocaleString("id-ID")}%`
          }${row.valid ? "" : " · ⚠️ fee + margin terlalu besar"}`,
        ].join("\n")
      ),
    ].join("\n\n"),
  };
}

function buildExportReply(snapshot: AssistantSnapshot): AssistantReply {
  return {
    text: `🧾 <b>Ekspor HPP &amp; margin</b> — ${snapshot.marginDashboard.length} produk. File CSV bisa dibuka di Excel atau Google Sheets.`,
    document: {
      filename: `hpp-margin-${businessDayKey()}.csv`,
      content: buildMarginCsv(snapshot),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Aksi tulis: usulan pending -> konfirmasi -> tulis via RPC           */
/* ------------------------------------------------------------------ */

const PENDING_AKSI_EXPIRY_MS = 60 * 60 * 1000;

export type TerapkanHargaPayload = {
  produkId: string;
  nama: string;
  hargaSekarang: number;
  rekomendasiHarga: number;
  hppRealPerPcs: number;
  marginPersen: number;
};

export type KoreksiStokPayload = {
  bahanBakuId: string;
  nama: string;
  satuan: string;
  stokSekarang: number;
  stokBaru?: number;
  alasan?: string;
};

function isPendingAksiExpired(createdAt: Date): boolean {
  return Date.now() - createdAt.getTime() > PENDING_AKSI_EXPIRY_MS;
}

export function confirmButtons(aksiId: string, confirmLabel: string) {
  return {
    inline_keyboard: [
      [
        { text: confirmLabel, callback_data: `aksi_ok:${aksiId}` },
        { text: "❌ Batal", callback_data: `aksi_batal:${aksiId}` },
      ],
    ],
  };
}

export function cancelButton(aksiId: string) {
  return {
    inline_keyboard: [
      [{ text: "❌ Batal", callback_data: `aksi_batal:${aksiId}` }],
    ],
  };
}

export async function cancelPendingAksi(
  chatId: number | string,
  aksi?: string
): Promise<void> {
  await prisma.telegramPendingAksi.updateMany({
    where: {
      chatId: BigInt(chatId),
      status: "pending",
      ...(aksi ? { aksi } : {}),
    },
    data: { status: "cancelled" },
  });
}

export async function createPendingAksi<T>(
  chatId: number | string,
  aksi: string,
  payload: T
) {
  return prisma.telegramPendingAksi.create({
    data: {
      chatId: BigInt(chatId),
      aksi,
      payload: payload as Prisma.InputJsonValue,
      status: "pending",
    },
  });
}

async function updatePendingAksiPayload<T>(
  aksiId: string,
  payload: T
): Promise<void> {
  await prisma.telegramPendingAksi.update({
    where: { id: aksiId },
    data: { payload: payload as Prisma.InputJsonValue },
  });
}

function parseLocaleNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!/^[\d.,]+$/.test(cleaned)) return null;

  let normalized: string;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(",")) {
    normalized = cleaned.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }

  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function formatKoreksiKonfirmasi(payload: KoreksiStokPayload): string {
  const stokBaru = payload.stokBaru ?? payload.stokSekarang;
  const selisih = stokBaru - payload.stokSekarang;
  return [
    "⚠️ <b>Konfirmasi koreksi stok</b>",
    "",
    `Bahan: <b>${escapeHtml(payload.nama)}</b>`,
    `Stok: ${formatQty(payload.stokSekarang)} → <b>${formatQty(stokBaru)} ${payload.satuan}</b> (selisih ${selisih > 0 ? "+" : ""}${formatQty(selisih)})`,
    `Alasan: ${escapeHtml(payload.alasan ?? "-")}`,
    "",
    "Koreksi hanya disimpan setelah tombol ditekan dan akan tercatat di buku mutasi.",
  ].join("\n");
}

/**
 * Jawaban teks biasa saat pemilik sedang berada di tengah alur koreksi stok
 * (menunggu angka stok baru, lalu alasan). Mengembalikan null bila tidak ada
 * alur yang aktif, agar webhook bisa melanjutkannya sebagai pesan biasa.
 */
export async function handlePendingAksiText(
  text: string,
  chatId: number | string
): Promise<AssistantReply | null> {
  const row = await prisma.telegramPendingAksi.findFirst({
    where: {
      chatId: BigInt(chatId),
      aksi: "koreksi_stok",
      status: "pending",
    },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;

  if (isPendingAksiExpired(row.createdAt)) {
    await prisma.telegramPendingAksi.updateMany({
      where: { id: row.id, status: "pending" },
      data: { status: "cancelled" },
    });
    return {
      text: "⌛ Sesi koreksi stok kedaluwarsa (lebih dari 1 jam). Ketik /koreksi untuk memulai lagi.",
    };
  }

  const trimmed = text.trim();
  if (trimmed.toLowerCase() === "batal") {
    await prisma.telegramPendingAksi.updateMany({
      where: { id: row.id, status: "pending" },
      data: { status: "cancelled" },
    });
    return { text: "❌ Koreksi stok dibatalkan. Stok tidak berubah." };
  }

  const payload = row.payload as unknown as KoreksiStokPayload;

  if (payload.stokBaru === undefined) {
    const value = parseLocaleNumber(trimmed);
    if (value === null || value < 0) {
      return {
        text: `Stok harus berupa angka (nol atau lebih). Ketik stok baru untuk <b>${escapeHtml(
          payload.nama
        )}</b>, atau ketik <code>batal</code>.`,
      };
    }

    const next: KoreksiStokPayload = { ...payload, stokBaru: value };
    await updatePendingAksiPayload(row.id, next);

    const selisih = value - payload.stokSekarang;
    return {
      text: [
        `Stok baru: <b>${formatQty(value)} ${payload.satuan}</b> (sekarang ${formatQty(
          payload.stokSekarang
        )}, selisih ${selisih > 0 ? "+" : ""}${formatQty(selisih)})`,
        "",
        "Sekarang ketik alasannya:",
        "Contoh: <code>stok opname</code>",
      ].join("\n"),
    };
  }

  if (trimmed.length < 3) {
    return {
      text: "Alasan koreksi wajib diisi (minimal 3 karakter). Ketik alasannya, atau ketik <code>batal</code>.",
    };
  }

  const next: KoreksiStokPayload = { ...payload, alasan: trimmed };
  await updatePendingAksiPayload(row.id, next);

  return {
    text: formatKoreksiKonfirmasi(next),
    replyMarkup: confirmButtons(row.id, "✅ Simpan koreksi"),
  };
}

async function handlePendingAksiCallback(
  data: string,
  chatId?: number | string
): Promise<AssistantReply> {
  const [prefix, aksiId] = data.split(":");
  if (!aksiId || chatId === undefined) {
    return { text: "Aksi ini tidak ditemukan." };
  }

  const row = await prisma.telegramPendingAksi.findFirst({
    where: { id: aksiId, chatId: BigInt(chatId) },
  });
  if (!row) {
    return { text: "Aksi ini tidak ditemukan atau sudah kedaluwarsa." };
  }

  if (prefix === "aksi_batal") {
    const cancelled = await prisma.telegramPendingAksi.updateMany({
      where: { id: row.id, status: "pending" },
      data: { status: "cancelled" },
    });
    return {
      text:
        cancelled.count > 0
          ? "❌ Dibatalkan. Tidak ada perubahan yang disimpan."
          : "Aksi ini sudah diproses.",
    };
  }

  if (row.status !== "pending") {
    return { text: "Aksi ini sudah diproses." };
  }

  if (isPendingAksiExpired(row.createdAt)) {
    await prisma.telegramPendingAksi.updateMany({
      where: { id: row.id, status: "pending" },
      data: { status: "cancelled" },
    });
    return {
      text: "⌛ Aksi kedaluwarsa (lebih dari 1 jam). Silakan ulangi perintahnya.",
    };
  }

  // Klaim atomik: hanya satu tekanan tombol yang boleh menulis.
  const claimed = await prisma.telegramPendingAksi.updateMany({
    where: { id: row.id, status: "pending" },
    data: { status: "processing" },
  });
  if (claimed.count === 0) {
    return { text: "Aksi ini sudah diproses." };
  }

  const markFailed = async () => {
    await prisma.telegramPendingAksi.update({
      where: { id: row.id },
      data: { status: "failed" },
    });
  };

  const ownerId = await resolveOwnerUserId();
  if (!ownerId) {
    await markFailed();
    return { text: "❌ Pemilik toko belum terdaftar di aplikasi." };
  }

  try {
    if (row.aksi === "terapkan_harga") {
      const payload = row.payload as unknown as TerapkanHargaPayload;
      const result = await runRpc(ownerId, "terapkan_harga_produk", {
        p_produk_id: payload.produkId,
        p_harga: payload.rekomendasiHarga,
        p_sumber: "rekomendasi",
      }, { sumber: "telegram" });
      if (!result?.ok) {
        throw new Error(result?.message ?? "Harga gagal diterapkan.");
      }

      await prisma.telegramPendingAksi.update({
        where: { id: row.id },
        data: { status: "confirmed" },
      });

      const hargaBaru = Number(
        (result as Record<string, unknown>).hargaBaru ?? payload.rekomendasiHarga
      );
      const marginBaru =
        hargaBaru > 0
          ? Math.round(((hargaBaru - payload.hppRealPerPcs) / hargaBaru) * 1000) / 10
          : 0;

      return {
        text: [
          "✅ <b>Harga diterapkan</b>",
          `${escapeHtml(payload.nama)}: ${rupiah(payload.hargaSekarang)} → <b>${rupiah(hargaBaru)}</b>`,
          `HPP Real ${rupiah(payload.hppRealPerPcs)} · margin baru ${marginBaru.toLocaleString("id-ID")}%`,
          "Perubahan tercatat di riwayat harga.",
        ].join("\n"),
      };
    }

    if (row.aksi === "catat_pesanan") {
      const payload = row.payload as unknown as {
        pelanggan: string;
        telepon: string;
        scheduledAt: string;
        fulfillment: "pickup" | "delivery";
        address: string;
        items: Array<{ produkId: string; nama: string; quantity: number }>;
        kanalId: string | null;
        kanalNama: string | null;
      };

      const result = await runRpc(ownerId, "create_order", {
        p_input: {
          customerName: payload.pelanggan,
          customerPhone: payload.telepon ?? "",
          scheduledAt: payload.scheduledAt,
          fulfillment: payload.fulfillment,
          address: payload.address ?? "",
          shippingCharged: 0,
          courierCost: 0,
          notes: "Dari chat Telegram",
          items: payload.items.map((item) => ({
            productId: item.produkId,
            quantity: item.quantity,
          })),
          kanalId: payload.kanalId ?? null,
        },
        p_client_request_id: row.id,
      }, { sumber: "telegram" });
      if (!result?.ok) {
        throw new Error(result?.message ?? "Pesanan gagal disimpan.");
      }

      await prisma.telegramPendingAksi.update({
        where: { id: row.id },
        data: { status: "confirmed" },
      });

      const orderCode = String(
        (result as Record<string, unknown>).order
          ? ((result as Record<string, Record<string, unknown>>).order?.code ?? "")
          : ""
      );
      const itemLabel = payload.items
        .map((item) => `${item.quantity} × ${escapeHtml(item.nama)}`)
        .join(", ");

      return {
        text: [
          "✅ <b>Pesanan disimpan</b>",
          `${orderCode ? `Kode ${escapeHtml(orderCode)} · ` : ""}${escapeHtml(payload.pelanggan)}: ${itemLabel}`,
          payload.kanalNama ? `Kanal: ${escapeHtml(payload.kanalNama)}` : "",
          "Stok produk sudah dialokasikan untuk pesanan ini.",
        ]
          .filter(Boolean)
          .join("\n"),
      };
    }

    if (row.aksi === "catat_bahan") {
      const payload = row.payload as unknown as {
        items: Array<{
          namaBahan: string;
          qty: number;
          satuan: string;
          hargaSatuan: number;
          totalHarga: number;
        }>;
      };

      const result = await runRpc(ownerId, "create_pembelian_bahan", {
        p_input: {
          tanggal: businessDayKey(),
          catatan: "Dari chat Telegram",
          sumber: "telegram",
          items: payload.items.map((item) => ({
            namaBahan: item.namaBahan,
            qty: item.qty,
            satuan: item.satuan,
            hargaSatuan: item.hargaSatuan,
          })),
        },
        p_client_request_id: row.id,
      }, { sumber: "telegram" });
      if (!result?.ok) {
        throw new Error(result?.message ?? "Bahan gagal disimpan.");
      }

      await prisma.telegramPendingAksi.update({
        where: { id: row.id },
        data: { status: "confirmed" },
      });

      const totalHarga = payload.items.reduce(
        (sum, item) => sum + item.totalHarga,
        0
      );

      return {
        text: [
          "✅ <b>Bahan baku tersimpan</b>",
          `${payload.items.length} bahan masuk pembelian tanggal ${businessDayKey()}.`,
          `Total: <b>${rupiah(totalHarga)}</b>`,
          "Stok dan harga pokok sudah diperbarui.",
        ].join("\n"),
      };
    }

    const payload = row.payload as unknown as KoreksiStokPayload;
    if (payload.stokBaru === undefined || !payload.alasan) {
      await markFailed();
      return {
        text: "Data koreksi belum lengkap. Ulangi dengan /koreksi.",
      };
    }

    const result = await runRpc(ownerId, "koreksi_stok_bahan", {
      p_input: {
        bahanBakuId: payload.bahanBakuId,
        stokBaru: payload.stokBaru,
        alasan: payload.alasan,
      },
    }, { sumber: "telegram" });
    if (!result?.ok) {
      throw new Error(result?.message ?? "Koreksi stok gagal disimpan.");
    }

    await prisma.telegramPendingAksi.update({
      where: { id: row.id },
      data: { status: "confirmed" },
    });

    return {
      text: [
        "✅ <b>Stok dikoreksi</b>",
        `${escapeHtml(payload.nama)}: ${formatQty(payload.stokSekarang)} → <b>${formatQty(
          payload.stokBaru
        )} ${payload.satuan}</b>`,
        `Alasan: ${escapeHtml(payload.alasan)}`,
        "Koreksi tercatat di buku mutasi stok.",
      ].join("\n"),
    };
  } catch (error) {
    await markFailed();
    return {
      text: `❌ Gagal menyimpan perubahan.\n<code>${escapeHtml(
        error instanceof Error ? error.message : "Kesalahan tidak diketahui"
      )}</code>`,
    };
  }
}

async function buildHargaReply(
  ownerId: string,
  chatId: number | string,
  snapshot: AssistantSnapshot,
  rest: string
): Promise<AssistantReply> {
  let margin: number | undefined;
  let productQuery = rest;
  const marginMatch = rest.match(/^(.*?)\s+(\d+(?:[.,]\d+)?)$/);
  if (marginMatch) {
    productQuery = marginMatch[1].trim();
    margin = Number(marginMatch[2].replace(",", "."));
  }

  const { match, candidates } = findProduct(snapshot, productQuery);
  if (!match) {
    return {
      text:
        candidates.length > 1
          ? [
              "Produk yang cocok lebih dari satu:",
              ...candidates.slice(0, 10).map((row) => `• ${escapeHtml(row.name)}`),
            ].join("\n")
          : `Produk "${escapeHtml(productQuery)}" tidak ditemukan.`,
    };
  }

  const detail = await runRpc(ownerId, "rekomendasi_harga_produk", {
    p_produk_id: match.id,
    p_margin_persen: margin ?? null,
  });
  if (!detail?.ok) {
    return { text: `❌ ${escapeHtml(detail?.message ?? "Rekomendasi gagal dihitung.")}` };
  }

  const detailRecord = detail as Record<string, unknown>;
  const reply = formatHarga(snapshot, match, detailRecord);
  const rekomendasiHarga = Number(detailRecord.rekomendasiHarga ?? 0);

  if (rekomendasiHarga <= 0) {
    return reply;
  }

  await cancelPendingAksi(chatId, "terapkan_harga");
  const row = await createPendingAksi<TerapkanHargaPayload>(
    chatId,
    "terapkan_harga",
    {
      produkId: match.id,
      nama: match.name,
      hargaSekarang: Number(detailRecord.hargaSekarang ?? match.price),
      rekomendasiHarga,
      hppRealPerPcs: Number(detailRecord.hppRealPerPcs ?? 0),
      marginPersen: Number(detailRecord.marginPersen ?? 0),
    }
  );

  return {
    ...reply,
    text: `${reply.text}\n\n<i>Tekan tombol di bawah untuk menerapkan harga ini. Harga tidak berubah sebelum tombol ditekan.</i>`,
    replyMarkup: confirmButtons(row.id, "✅ Terapkan harga"),
  };
}

export async function handleAssistantText(
  text: string,
  chatId: number | string
): Promise<AssistantReply | null> {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return null;

  const [rawCommand, ...restParts] = trimmed.split(/\s+/);
  const command = rawCommand.toLowerCase().split("@")[0];
  const rest = restParts.join(" ").trim();

  const ownerId = await resolveOwnerUserId();
  if (!ownerId) {
    return { text: "❌ Pemilik toko belum terdaftar di aplikasi." };
  }

  const snapshot = await loadSnapshot(ownerId);
  if (!snapshot) {
    return { text: "❌ Data toko belum bisa dimuat. Coba lagi sebentar." };
  }

  if (command === "/menu" || command === "/start" || command === "/help") {
    return buildMenu(snapshot);
  }

  if (command === "/hpp") {
    if (!rest) {
      return {
        text: "Ketik /hpp diikuti nama produk.\nContoh: <code>/hpp donat</code>",
      };
    }
    const { match, candidates } = findProduct(snapshot, rest);
    if (!match) {
      return {
        text:
          candidates.length > 1
            ? [
                "Produk yang cocok lebih dari satu:",
                ...candidates.slice(0, 10).map((row) => `• ${escapeHtml(row.name)}`),
                "",
                "Ketik nama yang lebih spesifik.",
              ].join("\n")
            : `Produk "${escapeHtml(rest)}" tidak ditemukan.`,
      };
    }
    const detail = await runRpc(ownerId, "hitung_hpp_produk", {
      p_produk_id: match.id,
    });
    if (!detail?.ok) {
      return { text: `❌ ${escapeHtml(detail?.message ?? "HPP gagal dihitung.")}` };
    }
    return formatHpp(snapshot, match, detail as Record<string, unknown>);
  }

  if (command === "/harga" || command === "/terapkan") {
    if (!rest) {
      return {
        text:
          command === "/terapkan"
            ? "Ketik /terapkan diikuti nama produk.\nContoh: <code>/terapkan donat</code>"
            : "Ketik /harga diikuti nama produk.\nContoh: <code>/harga donat 30</code>",
      };
    }
    return buildHargaReply(ownerId, chatId, snapshot, rest);
  }

  if (command === "/stok") {
    return formatStok(snapshot, rest);
  }

  if (command === "/bahan") {
    if (!rest) {
      return { text: "Ketik /bahan diikuti nama bahan.\nContoh: <code>/bahan tepung</code>" };
    }
    return formatBahan(snapshot, rest);
  }

  if (command === "/koreksi") {
    if (!rest) {
      return {
        text: "Ketik /koreksi diikuti nama bahan.\nContoh: <code>/koreksi tepung</code>",
      };
    }

    const { match, candidates } = findBahan(snapshot, rest);
    if (!match) {
      return {
        text:
          candidates.length > 1
            ? [
                "Bahan yang cocok lebih dari satu:",
                ...candidates.slice(0, 10).map((bahan) => `• ${escapeHtml(bahan.name)}`),
                "",
                "Ketik nama yang lebih spesifik.",
              ].join("\n")
            : `Bahan "${escapeHtml(rest)}" tidak ditemukan.`,
      };
    }

    await cancelPendingAksi(chatId, "koreksi_stok");
    const row = await createPendingAksi<KoreksiStokPayload>(
      chatId,
      "koreksi_stok",
      {
        bahanBakuId: match.id,
        nama: match.name,
        satuan: match.satuan,
        stokSekarang: match.stokTersedia,
      }
    );

    return {
      text: [
        `✏️ <b>Koreksi stok ${escapeHtml(match.name)}</b>`,
        "",
        `Stok sekarang: <b>${formatQty(match.stokTersedia)} ${match.satuan}</b>`,
        "",
        "Ketik stok barunya (angka, boleh desimal dengan koma).",
        "Contoh: <code>9</code> atau <code>9,5</code>",
        "",
        "Ketik <code>batal</code> untuk membatalkan.",
      ].join("\n"),
      replyMarkup: cancelButton(row.id),
    };
  }

  if (command === "/ringkasan") {
    const [pendingStruk, pendingAksi] = await Promise.all([
      prisma.telegramPendingStruk.count({
        where: { chatId: BigInt(chatId), status: "pending" },
      }),
      prisma.telegramPendingAksi.count({
        where: { chatId: BigInt(chatId), status: "pending" },
      }),
    ]);
    return formatRingkasan(
      snapshot,
      businessDayKey(),
      "Rekap hari ini",
      pendingStruk + pendingAksi
    );
  }

  if (command === "/ekspor") {
    return buildExportReply(snapshot);
  }

  if (command === "/kanal") {
    if (!rest) {
      return formatKanalList(snapshot);
    }

    const { match, candidates } = findProduct(snapshot, rest);
    if (!match) {
      return {
        text:
          candidates.length > 1
            ? [
                "Produk yang cocok lebih dari satu:",
                ...candidates.slice(0, 10).map((row) => `• ${escapeHtml(row.name)}`),
                "",
                "Ketik nama yang lebih spesifik.",
              ].join("\n")
            : `Produk "${escapeHtml(rest)}" tidak ditemukan.`,
      };
    }
    return formatKanalProduk(snapshot, match);
  }

  return {
    text: "Perintah belum dikenal. Ketik /menu untuk melihat daftar perintah.",
  };
}

export async function handleAssistantCallback(
  data: string,
  chatId?: number | string
): Promise<AssistantReply | null> {
  if (data.startsWith("aksi_ok:") || data.startsWith("aksi_batal:")) {
    return handlePendingAksiCallback(data, chatId);
  }
  if (data === "menu_hpp") {
    return { text: "Ketik /hpp diikuti nama produk.\nContoh: <code>/hpp donat</code>" };
  }
  if (data === "menu_stok") {
    const ownerId = await resolveOwnerUserId();
    if (!ownerId) return { text: "❌ Pemilik toko belum terdaftar." };
    const snapshot = await loadSnapshot(ownerId);
    if (!snapshot) return { text: "❌ Data toko belum bisa dimuat." };
    return formatStok(snapshot, "");
  }
  if (data === "menu_ringkasan") {
    const ownerId = await resolveOwnerUserId();
    if (!ownerId) return { text: "❌ Pemilik toko belum terdaftar." };
    const snapshot = await loadSnapshot(ownerId);
    if (!snapshot) return { text: "❌ Data toko belum bisa dimuat." };
    return formatRingkasan(snapshot, businessDayKey(), "Rekap hari ini");
  }
  if (data === "menu_ekspor") {
    const ownerId = await resolveOwnerUserId();
    if (!ownerId) return { text: "❌ Pemilik toko belum terdaftar." };
    const snapshot = await loadSnapshot(ownerId);
    if (!snapshot) return { text: "❌ Data toko belum bisa dimuat." };
    return buildExportReply(snapshot);
  }
  return null;
}

export async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  replyMarkup?: unknown
): Promise<boolean> {
  if (!BOT_TOKEN) return false;

  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;

  try {
    const response = await fetch(`${TELEGRAM_API}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => null)) as
      | { ok?: boolean; description?: string }
      | null;
    return Boolean(data?.ok);
  } catch (error) {
    console.error("Telegram asisten gagal mengirim pesan:", error);
    return false;
  }
}

/**
 * Mengirim file (mis. CSV ekspor) sebagai dokumen Telegram lewat multipart.
 */
export async function sendTelegramDocument(
  chatId: number | string,
  filename: string,
  content: string,
  caption?: string
): Promise<boolean> {
  if (!BOT_TOKEN) return false;

  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append(
    "document",
    new Blob([content], { type: "text/csv;charset=utf-8" }),
    filename
  );
  if (caption) {
    form.append("caption", caption);
    form.append("parse_mode", "HTML");
  }

  try {
    const response = await fetch(`${TELEGRAM_API}/sendDocument`, {
      method: "POST",
      body: form,
    });
    const data = (await response.json().catch(() => null)) as
      | { ok?: boolean; description?: string }
      | null;
    if (!data?.ok) {
      console.error(
        `Telegram sendDocument gagal: ${data?.description ?? response.status}`
      );
    }
    return Boolean(data?.ok);
  } catch (error) {
    console.error("Telegram asisten gagal mengirim dokumen:", error);
    return false;
  }
}

/**
 * Rekap pagi. Dipanggil endpoint cron rahasia, bukan timer di dalam aplikasi.
 */
export async function sendMorningRecap(): Promise<{
  ok: boolean;
  message?: string;
}> {
  const chatId = process.env.TELEGRAM_OWNER_CHAT_ID?.trim();
  if (!chatId) {
    return { ok: false, message: "TELEGRAM_OWNER_CHAT_ID belum diset." };
  }

  const ownerId = await resolveOwnerUserId();
  if (!ownerId) {
    return { ok: false, message: "Pemilik toko belum terdaftar." };
  }

  const snapshot = await loadSnapshot(ownerId);
  if (!snapshot) {
    return { ok: false, message: "Data toko belum bisa dimuat." };
  }

  const [pendingStruk, pendingAksi] = await Promise.all([
    prisma.telegramPendingStruk.count({
      where: { chatId: BigInt(chatId), status: "pending" },
    }),
    prisma.telegramPendingAksi.count({
      where: { chatId: BigInt(chatId), status: "pending" },
    }),
  ]);
  const reply = formatRingkasan(
    snapshot,
    businessDayKey(-1),
    "Rekap kemarin",
    pendingStruk + pendingAksi
  );
  const sent = await sendTelegramMessage(chatId, reply.text, reply.replyMarkup);
  return sent
    ? { ok: true }
    : { ok: false, message: "Telegram menolak pesan rekap." };
}
