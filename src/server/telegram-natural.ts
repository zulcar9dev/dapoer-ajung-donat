import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  cancelPendingAksi,
  createPendingAksi,
  escapeHtml,
  findBahan,
  findProduct,
  formatKoreksiKonfirmasi,
  formatQty,
  handleAssistantText,
  loadSnapshot,
  resolveOwnerUserId,
  rupiah,
  type AssistantReply,
  type AssistantSnapshot,
  type KoreksiStokPayload,
} from "./telegram-assistant";

/**
 * Chat biasa (bahasa sehari-hari) untuk bot Telegram — perbaikan komprehensif.
 *
 * Urutan penanganan:
 *   1. Draf pesanan yang sedang menunggu isian (tanya-balik bertahap).
 *   2. Pencocok lokal (kata kunci + tanggal/angka Bahasa Indonesia + nama
 *      produk/bahan/kanal dengan skor).
 *   3. Klasifikasi AI bila lokal kosong/kurang — hasilnya digabung (merge),
 *      bukan menggantikan. AI hanya menerjemahkan maksud; angka selalu dari
 *      data toko. Penulisan hanya lewat telegram_pending_aksi + konfirmasi.
 */

export type IntentKind =
  | "cek_stok"
  | "cek_hpp"
  | "cek_harga"
  | "terapkan_harga"
  | "koreksi_stok"
  | "rekap"
  | "cek_kanal"
  | "ekspor"
  | "catat_pesanan"
  | "catat_bahan"
  | "tanya_umum"
  | "tidak_tahu";

export type ParsedIntent = {
  intent: IntentKind;
  namaProduk?: string;
  namaBahan?: string;
  namaKanal?: string;
  pelanggan?: string;
  jumlah?: number;
  stokBaru?: number;
  alasan?: string;
  alamat?: string;
  pemenuhan?: "ambil" | "antar";
  tanggalWaktu?: string;
  catatan?: string;
  jawaban?: string;
};

type CatatPesananPayload = {
  pelanggan: string;
  telepon: string;
  scheduledAt: string;
  fulfillment: "pickup" | "delivery";
  address: string;
  items: Array<{ produkId: string; nama: string; quantity: number }>;
  kanalId: string | null;
  kanalNama: string | null;
};

type PesananDraft = {
  draft: true;
  pelanggan?: string;
  telepon?: string;
  scheduledAt?: string;
  fulfillment?: "pickup" | "delivery";
  address?: string;
  items?: Array<{ produkId: string; nama: string; quantity?: number }>;
  kanalId?: string | null;
  kanalNama?: string | null;
};

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY ?? "";
const MODEL_CHAIN_TEKS = Array.from(
  new Set(
    [
      process.env.OPENROUTER_MODEL_TEXT?.trim(),
      process.env.OPENROUTER_MODEL?.trim(),
      "openrouter/free",
    ].filter((model): model is string => Boolean(model))
  )
).slice(0, 3);

const DRAFT_EXPIRY_MS = 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Utilitas teks & katalog                                             */
/* ------------------------------------------------------------------ */

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findCatalogName(names: string[], text: string): string | null {
  const nt = ` ${normalizeText(text)} `;
  let best: string | null = null;
  let bestScore = 0;
  let tie = false;

  for (const name of names) {
    const nn = normalizeText(name);
    if (!nn) continue;
    let score = 0;
    if (nt.includes(` ${nn} `)) {
      score = 100;
    } else {
      const tokens = nn.split(" ").filter((token) => token.length >= 3);
      const hits = tokens.filter((token) => nt.includes(` ${token} `));
      if (hits.length > 0 && hits.length === tokens.length) {
        score = 80;
      } else if (hits.length > 0) {
        score = 40 + Math.max(...hits.map((token) => token.length));
      }
    }
    if (score > bestScore) {
      best = name;
      bestScore = score;
      tie = false;
    } else if (score === bestScore && score > 0) {
      tie = true;
    }
  }

  return tie ? null : best;
}

function parseLocaleNumber(raw: string): number | undefined {
  const cleaned = raw.replace(/\./g, "").replace(",", ".");
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : undefined;
}

const ANGKA_KATA: Array<[string, number]> = [
  ["dua puluh lima", 25],
  ["dua puluh", 20],
  ["tiga belas", 13],
  ["dua belas", 12],
  ["sebelas", 11],
  ["sepuluh", 10],
  ["sembilan", 9],
  ["delapan", 8],
  ["tujuh", 7],
  ["enam", 6],
  ["lima", 5],
  ["empat", 4],
  ["tiga", 3],
  ["dua", 2],
  ["satu", 1],
  ["seperempat", 0],
];

export function parseJumlahMentah(text: string): number | undefined {
  const cleaned = normalizeText(text)
    .replace(/\b(jam|pukul)\s*\d{1,2}(?:\s+\d{2})?/g, " ")
    .replace(/\b(tgl|tanggal)\s*\d{1,2}/g, " ");
  const t = ` ${cleaned} `;
  const digit = cleaned.match(/\b(\d+)\b/);
  if (digit) return Number(digit[1]);

  let bestIndex = Number.POSITIVE_INFINITY;
  let bestValue: number | undefined;
  for (const [phrase, value] of ANGKA_KATA) {
    const idx = t.indexOf(` ${phrase} `);
    if (idx >= 0 && idx < bestIndex && value > 0) {
      bestIndex = idx;
      bestValue = value;
    }
  }
  return bestValue;
}

const NAMA_BULAN: Record<string, number> = {
  januari: 0,
  februari: 1,
  maret: 2,
  april: 3,
  mei: 4,
  juni: 5,
  juli: 6,
  agustus: 7,
  september: 8,
  oktober: 9,
  november: 10,
  desember: 11,
};

const HARI_MAP: Record<string, number> = {
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  sabtu: 6,
  minggu: 0,
};

/** Tanggal hari ini di zona Asia/Makassar sebagai komponen YYYY-MM-DD. */
function witaToday(): { y: number; m: number; d: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(new Date());
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [yy, mm, dd] = datePart.split("-").map(Number);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    y: yy,
    m: mm,
    d: dd,
    weekday: weekdayMap[get("weekday")] ?? 0,
  };
}

function addDays(
  y: number,
  m: number,
  d: number,
  offset: number
): { y: number; m: number; d: number } {
  const date = new Date(Date.UTC(y, m - 1, d + offset));
  return {
    y: date.getUTCFullYear(),
    m: date.getUTCMonth() + 1,
    d: date.getUTCDate(),
  };
}

/**
 * Urai frasa waktu Bahasa Indonesia menjadi ISO dengan zona +08:00.
 * Mengembalikan null bila tidak ada frasa waktu yang ditemukan.
 */
export function parseWaktuNatural(text: string): string | null {
  const t = normalizeText(text);
  const today = witaToday();

  let dayOffset: number | null = null;
  let targetYmd: { y: number; m: number; d: number } | null = null;

  if (/\blusa\b/.test(t)) dayOffset = 2;
  else if (/\bbesok\b/.test(t)) dayOffset = 1;
  else if (/\bhairs? ini\b|\bhari ini\b/.test(t)) dayOffset = 0;

  for (const [name, weekday] of Object.entries(HARI_MAP)) {
    if (new RegExp(`\\b${name}\\b`).test(t)) {
      let diff = (weekday - today.weekday + 7) % 7;
      if (diff === 0) diff = 7;
      dayOffset = diff;
      break;
    }
  }

  const tglMatch = t.match(
    /\b(?:tgl|tanggal)?\s*(\d{1,2})\s*(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)?\b/
  );
  if (tglMatch && (/\btgl\b|\btanggal\b/.test(t) || tglMatch[2])) {
    const day = Number(tglMatch[1]);
    const month = tglMatch[2]
      ? NAMA_BULAN[tglMatch[2]] + 1
      : today.m;
    let year = today.y;
    const candidate = { y: year, m: month, d: day };
    const asDate = new Date(
      Date.UTC(year, month - 1, day, 0, 0, 0) - 8 * 3600_000
    );
    if (asDate.getTime() < Date.now() - 86400_000) {
      year += 1;
      candidate.y = year;
    }
    targetYmd = candidate;
    dayOffset = null;
  } else if (dayOffset !== null) {
    targetYmd = addDays(today.y, today.m, today.d, dayOffset);
  }

  const jamMatch =
    t.match(/\bjam\s*(\d{1,2})(?:\s+(\d{2}))?\s*(pagi|siang|sore|malam)?\b/) ??
    t.match(/\bpukul\s*(\d{1,2})(?:\s+(\d{2}))?\s*(pagi|siang|sore|malam)?\b/);

  let hour: number | null = null;
  let minute = 0;
  if (jamMatch) {
    hour = Number(jamMatch[1]);
    minute = jamMatch[2] ? Number(jamMatch[2]) : 0;
    const suffix = jamMatch[3];
    if (suffix === "sore" || suffix === "malam") {
      if (hour === 12 && suffix === "malam") hour = 0;
      else if (hour < 12) hour += 12;
    } else if (suffix === "siang" && hour < 12) {
      hour += 12;
    } else if (suffix === "pagi" && hour === 12) {
      hour = 0;
    }
  } else if (/\bsore\b/.test(t)) {
    hour = 16;
  } else if (/\bmalam\b/.test(t)) {
    hour = 19;
  } else if (/\bsiang\b/.test(t)) {
    hour = 12;
  } else if (/\bpagi\b/.test(t)) {
    hour = 9;
  }

  if (dayOffset === null && !targetYmd && hour === null) {
    return null;
  }

  if (!targetYmd) {
    targetYmd = { y: today.y, m: today.m, d: today.d };
  }
  if (hour === null) hour = 9;

  const pad = (n: number) => String(n).padStart(2, "0");
  const iso = `${targetYmd.y}-${pad(targetYmd.m)}-${pad(targetYmd.d)}T${pad(
    hour
  )}:${pad(minute)}:00+08:00`;
  const parsed = new Date(iso);
  const hasExplicitDay =
    dayOffset !== null || Boolean(tglMatch && (/\btgl\b|\btanggal\b/.test(t) || tglMatch[2]));

  // Bila hanya jam yang disebut dan sudah lewat, anggap besok.
  if (!hasExplicitDay && parsed.getTime() < Date.now()) {
    const shifted = addDays(targetYmd.y, targetYmd.m, targetYmd.d, 1);
    return `${shifted.y}-${pad(shifted.m)}-${pad(shifted.d)}T${pad(hour)}:${pad(
      minute
    )}:00+08:00`;
  }

  return iso;
}

export function extractPelanggan(text: string): string | undefined {
  const kataWaktu = new Set([
    "besok", "lusa", "nanti", "jam", "hari", "ini", "sore", "pagi", "malam", "siang",
  ]);
  const sapaan = text.match(
    /(?:^|\s)(Bu|Ibu|Pak|Bapak|Kak|Mas|Mbak|Tante|Om)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/
  );
  if (sapaan) {
    const sap = sapaan[1].toLowerCase();
    const sapLabel =
      sap === "ibu" ? "Ibu" : sap === "bapak" ? "Bapak" : sap[0].toUpperCase() + sap.slice(1);
    const namaBersih = sapaan[2]
      .trim()
      .split(/\s+/)
      .filter((kata) => !kataWaktu.has(kata.toLowerCase()))
      .join(" ");
    if (namaBersih) return `${sapLabel} ${namaBersih}`;
  }

  const untuk = text.match(
    /untuk\s+([A-Za-z][A-Za-z ]{1,28}?)(?:,| besok| nanti| jam|\b\d+\b|\.|$)/i
  );
  if (untuk) return untuk[1].trim();

  const pesanan = text.match(/\bpesanan\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (pesanan) return pesanan[1].trim();

  return undefined;
}

export function extractAlamat(text: string): string | undefined {
  const match = text.match(
    /(?:antar ke|diantar ke|kirim ke|dikirim ke|alamatnya?|alamat:)\s+(.+)$/i
  );
  return match ? match[1].trim().replace(/\.+$/, "") : undefined;
}

export function extractTelepon(text: string): string | undefined {
  const match = text.replace(/[\s-]/g, "").match(/08\d{8,12}/);
  return match?.[0];
}

/* ------------------------------------------------------------------ */
/* Parser daftar bahan dari teks (bukan foto struk)                    */
/* ------------------------------------------------------------------ */

export type ParsedBahanItem = {
  namaBahan: string;
  qtyMentah: number;
  satuanMentah: string;
  qtyDasar: number;
  satuanDasar: string;
  hargaPerDasar: number;
  totalHarga: number;
  existing: boolean;
};

export type DaftarBahanParse = {
  items: ParsedBahanItem[];
  errors: Array<{ baris: string; alasan: string }>;
};

type CatatBahanPayload = {
  items: Array<{
    namaBahan: string;
    qty: number;
    satuan: string;
    hargaSatuan: number;
    totalHarga: number;
    existing: boolean;
  }>;
  errors: Array<{ baris: string; alasan: string }>;
};

const UNIT_MAP: Record<string, { dasar: string; konversi: number }> = {
  gram: { dasar: "kg", konversi: 0.001 },
  gr: { dasar: "kg", konversi: 0.001 },
  g: { dasar: "kg", konversi: 0.001 },
  kg: { dasar: "kg", konversi: 1 },
  ml: { dasar: "liter", konversi: 0.001 },
  liter: { dasar: "liter", konversi: 1 },
  ltr: { dasar: "liter", konversi: 1 },
  l: { dasar: "liter", konversi: 1 },
  pcs: { dasar: "pcs", konversi: 1 },
  butir: { dasar: "pcs", konversi: 1 },
  biji: { dasar: "pcs", konversi: 1 },
  pack: { dasar: "pcs", konversi: 1 },
  bungkus: { dasar: "pcs", konversi: 1 },
};

function parseAngkaID(raw: string): number {
  const s = raw.trim();
  if (s.includes(",")) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ""));
  return Number(s);
}

/**
 * Urai daftar bahan berbentuk baris:
 *   "1 Tepung terigu 1.000 gram Rp17.200/kg Rp17.200"
 *   "2 Gula pasir 150 gram Rp17.500/kg Rp2.625"
 *   "Telur ayam 2 butir Rp2.800/butir Rp5.600"
 * Harga per satuan dasar dihitung dari harga per satuan pada baris, atau
 * dari total baris dibagi jumlah dasar bila harga per satuan tidak ada.
 */
export function parseDaftarBahan(
  text: string,
  namaExisting: Set<string> = new Set()
): DaftarBahanParse {
  const items: ParsedBahanItem[] = [];
  const errors: DaftarBahanParse["errors"] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const stripped = line.replace(/^\d+\s*[\.)]\s*/, "");
    const lower = stripped.toLowerCase();

    if (/^(catat|simpan|tambah|masukkan|input|berikut|daftar)\b/.test(lower) && !/\brp\b/.test(lower)) {
      continue;
    }
    if (/nama.*jumlah|bahan.*jumlah.*harga/.test(lower) && !/\d/.test(stripped)) {
      continue;
    }

    const qtyMatch = stripped.match(
      /^(.*?)(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(kg|gram|gr|g|ml|liter|ltr|pcs|butir|biji|pack|bungkus)\b/i
    );
    if (!qtyMatch) {
      if (/\d/.test(stripped) || /\brp\b/i.test(stripped)) {
        errors.push({ baris: line, alasan: "format jumlah/satuan tidak terbaca" });
      }
      continue;
    }

    const nama = qtyMatch[1]
      .trim()
      .replace(/^\d+\s+/, "")
      .replace(/\s+/g, " ")
      .replace(/[:\-–—]+$/, "")
      .trim();
    const qtyMentah = parseAngkaID(qtyMatch[2]);
    const satuanMentah = qtyMatch[3].toLowerCase();
    const unitInfo = UNIT_MAP[satuanMentah];

    const rpAmounts = [...stripped.matchAll(/Rp\s*([\d.,]+)/gi)].map((m) =>
      parseAngkaID(m[1])
    );
    const perUnitMatch = stripped.match(
      /Rp\s*([\d.,]+)\s*\/\s*(?:([\d.,]+)\s*)?(kg|gram|gr|g|ml|liter|ltr|l|pcs|butir|biji)\b/i
    );

    if (!unitInfo || nama.length < 2 || !(qtyMentah > 0)) {
      errors.push({ baris: line, alasan: "nama atau jumlah tidak valid" });
      continue;
    }

    const qtyDasar = qtyMentah * unitInfo.konversi;
    let hargaPerDasar: number | null = null;

    if (perUnitMatch) {
      const harga = parseAngkaID(perUnitMatch[1]);
      const denomQty = perUnitMatch[2] ? parseAngkaID(perUnitMatch[2]) : 1;
      const denomUnit = (perUnitMatch[3] ?? satuanMentah).toLowerCase();
      const denomInfo = UNIT_MAP[denomUnit];
      if (denomInfo && denomInfo.dasar === unitInfo.dasar) {
        const denomDasar = denomQty * denomInfo.konversi;
        if (denomDasar > 0) hargaPerDasar = harga / denomDasar;
      }
    }

    if (hargaPerDasar === null && rpAmounts.length > 0) {
      const total = rpAmounts[rpAmounts.length - 1];
      if (qtyDasar > 0) hargaPerDasar = total / qtyDasar;
    }

    if (hargaPerDasar === null || !Number.isFinite(hargaPerDasar) || hargaPerDasar < 0) {
      errors.push({ baris: line, alasan: "harga tidak ditemukan" });
      continue;
    }

    items.push({
      namaBahan: nama,
      qtyMentah,
      satuanMentah,
      qtyDasar,
      satuanDasar: unitInfo.dasar,
      hargaPerDasar,
      totalHarga: Math.round(hargaPerDasar * qtyDasar),
      existing: namaExisting.has(nama.toLowerCase()),
    });
  }

  return { items, errors };
}

function templateJawabanUmum(
  t: string,
  snapshot: AssistantSnapshot
): string | null {
  if (/(^|\b)(halo|hai|hello|selamat (pagi|siang|sore|malam)|assalamu'alaikum|permisi)\b/.test(t)) {
    return "Halo! Saya asisten Dapoer Ajung. Mau cek stok, modal, harga, rekap hari ini, atau catat pesanan? Contoh: \"stok tepung berapa?\" atau \"catat pesanan Bu Rina, 10 donat, besok jam 3 sore\".";
  }

  if (/promosi|promo|ide (jualan|promosi)|kata kata|tips|marketing/.test(t)) {
    const produkAktif = snapshot.products
      .filter((item) => item.active && item.type === "single")
      .slice(0, 3)
      .map((item) => item.name);
    const pilihan =
      produkAktif.length > 0 ? produkAktif.join(", ") : "donat andalan Anda";
    return [
      "Ini contoh ide promosi yang bisa dipakai (sesuaikan dengan harga Anda):",
      "",
      `• "Baru! ${pilihan} — dibuat fresh setiap pagi, stok terbatas hari ini saja."`,
      `• "Beli ${produkAktif[0] ?? "donat"} pagi ini, gratis topping untuk 10 pembeli pertama."`,
      "• Foto hasil produksi pagi ini + tulis jam ready-nya di status WhatsApp.",
      "",
      "Mau saya bantu hitungkan harga promonya? Tanya saja: \"harga donat di GoFood berapa?\"",
    ].join("\n");
  }

  if (/simpan bahan|awet|kedaluwarsa|kadaluarsa/.test(t)) {
    return "Tips menyimpan bahan (umum): simpan di wadah kering tertutup, jauh dari panas dan kelembapan; tepung dan gula di tempat sejuk; bahan basah di kulkas dan dipakai bergantian (yang lebih dulu masuk, lebih dulu dipakai). Kalau mau, saya bisa bantu cek stok yang menipis dengan mengetik: \"stok apa yang menipis?\"";
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Pencocok lokal                                                      */
/* ------------------------------------------------------------------ */

export function matchIntentLocal(
  text: string,
  snapshot: AssistantSnapshot
): ParsedIntent | null {
  const t = normalizeText(text);
  const produkNames = snapshot.products.map((p) => p.name);
  const bahanNames = snapshot.bahanBaku.map((b) => b.name);
  const kanalNames = (snapshot.kanalPenjualan ?? []).map((k) => k.nama);

  const namaProduk = findCatalogName(produkNames, text) ?? undefined;
  const namaBahan = findCatalogName(bahanNames, text) ?? undefined;
  const namaKanal = findCatalogName(kanalNames, text) ?? undefined;

  if (/ekspor|export|unduh|download|kirim.*csv|file csv|spreadsheet/.test(t)) {
    return { intent: "ekspor" };
  }

  if (/rekap|ringkasan|penjualan hari ini|omzet|omset|laporan|hasil jualan|untung hari ini/.test(t)) {
    return { intent: "rekap" };
  }

  const templateUmum = templateJawabanUmum(t, snapshot);
  if (templateUmum) {
    return { intent: "tanya_umum", jawaban: templateUmum };
  }

  const punyaDaftarBahan =
    text.includes("\n") && parseDaftarBahan(text).items.length >= 1;
  if (
    /(catat|simpan|tambah|masukkan|input|catatkan).{0,40}bahan/.test(t) ||
    punyaDaftarBahan
  ) {
    return { intent: "catat_bahan" };
  }

  const orderVerb =
    /\b(catat|buatkan|tolong|minta|tambah|input)\b[^.]{0,50}\b(pesanan|order)\b/.test(t) ||
    /\bpesanan baru\b|\border baru\b/.test(t) ||
    /^pesan\b/.test(t) ||
    /\bpesan\s+\d/.test(t) ||
    /\border\s+\d/.test(t);
  if (orderVerb) {
    return {
      intent: "catat_pesanan",
      namaProduk,
      namaBahan,
      namaKanal,
      pelanggan: extractPelanggan(text),
      jumlah: parseJumlahMentah(text),
      stokBaru: undefined,
      alamat: extractAlamat(text),
      pemenuhan: /antar|kirim|delivery|diantar|dikirim/.test(t) ? "antar" : "ambil",
      tanggalWaktu: parseWaktuNatural(text) ?? undefined,
      catatan: undefined,
    };
  }

  if (/terapkan|pakai harga|ganti harga|ubah harga jadi|set harga/.test(t)) {
    return { intent: "terapkan_harga", namaProduk };
  }

  const koreksiMatch =
    /koreksi|opname|salah hitung|ubah stok|stoknya salah/.test(t) ||
    /stok \w+( \w+)? (jadi|sekarang|menjadi) \d/.test(t);
  if (koreksiMatch) {
    const angkaMatch =
      t.match(/(?:jadi|sekarang|menjadi)\s+(\d+(?:[.,]\d+)?)/) ??
      t.match(/stok(?: \w+){0,3}?\s+(\d+(?:[.,]\d+)?)/);
    const alasanMatch = text.match(
      /(?:karena|soalnya|sebabnya|kesalahannya|gara gara|alasannya)\s+(.+)$/i
    );
    return {
      intent: "koreksi_stok",
      namaBahan,
      namaProduk,
      stokBaru: angkaMatch ? parseLocaleNumber(angkaMatch[1]) : undefined,
      alasan: alasanMatch?.[1]?.trim(),
    };
  }

  if (
    namaKanal ||
    /\b(gofood|grabfood|shopeefood|whatsapp|outlet|kanal)\b/.test(t)
  ) {
    return { intent: "cek_kanal", namaProduk, namaKanal };
  }

  if (/modal|hpp|biaya buat|ongkos buat|hitung modal/.test(t)) {
    return { intent: "cek_hpp", namaProduk };
  }

  if (/harga|jual berapa|dijual berapa|harga pas|rekomendasi harga/.test(t)) {
    return { intent: "cek_harga", namaProduk };
  }

  if (/stok|sisa|persediaan|masih ada|ada berapa|tinggal berapa|di gudang/.test(t)) {
    const produkUtuh =
      namaProduk && normalizeText(text).includes(normalizeText(namaProduk));
    return {
      intent: "cek_stok",
      namaBahan: produkUtuh ? undefined : namaBahan,
      namaProduk,
    };
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Klasifikasi AI (cadangan)                                           */
/* ------------------------------------------------------------------ */

const INTENT_VALUES: IntentKind[] = [
  "cek_stok",
  "cek_hpp",
  "cek_harga",
  "terapkan_harga",
  "koreksi_stok",
  "rekap",
  "cek_kanal",
  "ekspor",
  "catat_pesanan",
  "catat_bahan",
  "tanya_umum",
  "tidak_tahu",
];

function sanitizeParsed(raw: Record<string, unknown>): ParsedIntent | null {
  const intent = raw.intent;
  if (typeof intent !== "string" || !INTENT_VALUES.includes(intent as IntentKind)) {
    return null;
  }

  const str = (key: string) => {
    const value = raw[key];
    return typeof value === "string" && value.trim() !== ""
      ? value.trim().slice(0, 200)
      : undefined;
  };
  const num = (key: string) => {
    const value = raw[key];
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : undefined;
  };

  return {
    intent: intent as IntentKind,
    namaProduk: str("namaProduk"),
    namaBahan: str("namaBahan"),
    namaKanal: str("namaKanal"),
    pelanggan: str("pelanggan"),
    jumlah: num("jumlah"),
    stokBaru: num("stokBaru"),
    alasan: str("alasan"),
    alamat: str("alamat"),
    pemenuhan:
      str("pemenuhan") === "antar" || str("pemenuhan") === "delivery"
        ? "antar"
        : str("pemenuhan") === "ambil" || str("pemenuhan") === "pickup"
          ? "ambil"
          : undefined,
    tanggalWaktu: str("tanggalWaktu"),
    catatan: str("catatan"),
    jawaban:
      typeof raw.jawaban === "string" ? raw.jawaban.slice(0, 1500) : undefined,
  };
}

async function classifyIntentAI(
  text: string,
  snapshot: AssistantSnapshot
): Promise<ParsedIntent | null> {
  if (!OPENROUTER_API_KEY) {
    console.warn("[telegram-natural] OPENROUTER_API_KEY kosong, AI dilewati");
    return null;
  }

  const nowWita = new Date().toLocaleString("id-ID", {
    timeZone: "Asia/Makassar",
    hour12: false,
  });
  const katalog = [
    `Produk: ${(snapshot.products.map((p) => p.name).join(", ") || "-")}`,
    `Bahan: ${(snapshot.bahanBaku.map((b) => b.name).join(", ") || "-")}`,
    `Kanal: ${((snapshot.kanalPenjualan ?? []).map((k) => k.nama).join(", ") || "-")}`,
    `Sekarang (WITA): ${nowWita}`,
  ].join("\n");

  const system = [
    "Anda menerjemahkan chat pemilik toko kue menjadi maksud terstruktur. Balas HANYA JSON valid, tanpa teks lain, tanpa markdown, dengan kunci:",
    "intent, namaProduk, namaBahan, namaKanal, pelanggan, jumlah, stokBaru, alasan, alamat, pemenuhan, tanggalWaktu, jawaban.",
    "intent salah satu: cek_stok, cek_hpp, cek_harga, terapkan_harga, koreksi_stok, rekap, cek_kanal, ekspor, catat_pesanan, tanya_umum, tidak_tahu.",
    "Salin nama produk/bahan/kanal persis dari katalog. Isi null bila tidak disebut.",
    "jumlah = jumlah pcs (angka). stokBaru = angka stok baru. alasan = teks setelah karena/soalnya.",
    "pemenuhan: \"ambil\" untuk ambil di toko, \"antar\" untuk diantar/dikirim.",
    "tanggalWaktu: ubah frasa waktu relatif (besok, nanti sore jam 3) menjadi ISO 8601 dengan zona +08:00 berdasarkan waktu sekarang di katalog; null bila tidak disebut.",
    "Bila pertanyaan tidak berkaitan dengan data toko dan bukan perintah tulis, gunakan tanya_umum dan isi jawaban Bahasa Indonesia yang ramah HANYA berdasarkan katalog; bila menanyakan angka data yang tidak ada di katalog, katakan data itu tidak tersedia dan sarankan perintah relevan. Jangan mengarang angka.",
    "Bila pesan benar-benar tidak jelas, intent tidak_tahu.",
    "",
    katalog,
  ].join("\n");

  for (const model of MODEL_CHAIN_TEKS) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 900,
          messages: [
            { role: "system", content: system },
            { role: "user", content: text },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        console.warn(
          `[telegram-natural] model ${model} gagal HTTP ${res.status}`
        );
        continue;
      }

      const data = (await res.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string } }>;
      } | null;
      const content = data?.choices?.[0]?.message?.content;
      if (!content) continue;

      const cleaned = content.replace(/```json|```/g, "").trim();
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start < 0 || end <= start) {
        console.warn(`[telegram-natural] model ${model} tanpa JSON`);
        continue;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        console.warn(`[telegram-natural] model ${model} JSON rusak`);
        continue;
      }

      const parsed = sanitizeParsed(parsedJson as Record<string, unknown>);
      if (parsed) {
        console.info(`[telegram-natural] AI ok model=${model} intent=${parsed.intent}`);
        return parsed;
      }
      console.warn(`[telegram-natural] model ${model} skema tidak valid`);
    } catch (error) {
      console.warn(
        `[telegram-natural] model ${model} error: ${
          error instanceof Error ? error.message : "tidak diketahui"
        }`
      );
      continue;
    }
  }
  return null;
}

function mergeParsed(local: ParsedIntent, ai: ParsedIntent): ParsedIntent {
  const merged: ParsedIntent = { ...ai };
  for (const [key, value] of Object.entries(local)) {
    if (value !== undefined && value !== null && value !== "") {
      (merged as unknown as Record<string, unknown>)[key] = value;
    }
  }
  merged.intent = local.intent;
  return merged;
}

function needsAiEnrichment(local: ParsedIntent | null): boolean {
  if (!local) return true;
  if (local.intent === "tanya_umum" && local.jawaban) return false;
  if (local.intent === "catat_pesanan") {
    return !local.tanggalWaktu || !local.namaProduk || !local.pelanggan || !local.jumlah;
  }
  if (local.intent === "koreksi_stok") {
    return !local.namaBahan || local.stokBaru === undefined;
  }
  if (local.intent === "cek_hpp" || local.intent === "cek_harga" || local.intent === "terapkan_harga") {
    return !local.namaProduk;
  }
  if (local.intent === "cek_stok") {
    return !local.namaBahan && !local.namaProduk;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Koreksi stok dari chat biasa                                        */
/* ------------------------------------------------------------------ */

async function handleKoreksiNatural(
  parsed: ParsedIntent,
  snapshot: AssistantSnapshot,
  chatId: number | string
): Promise<AssistantReply> {
  if (!parsed.namaBahan) {
    return {
      text: "Bahan yang mana yang mau dikoreksi?\nContoh: <i>\"koreksi stok tepung jadi 9 karena opname\"</i>",
    };
  }

  const { match } = findBahan(snapshot, parsed.namaBahan);
  if (!match) {
    return handleAssistantText(
      `/koreksi ${parsed.namaBahan}`,
      chatId
    ) as Promise<AssistantReply>;
  }

  if (parsed.stokBaru === undefined) {
    return handleAssistantText(
      `/koreksi ${match.name}`,
      chatId
    ) as Promise<AssistantReply>;
  }

  await cancelPendingAksi(chatId, "koreksi_stok");
  const payload: KoreksiStokPayload = {
    bahanBakuId: match.id,
    nama: match.name,
    satuan: match.satuan,
    stokSekarang: match.stokTersedia,
    stokBaru: parsed.stokBaru,
    alasan: parsed.alasan,
  };
  const row = await createPendingAksi(chatId, "koreksi_stok", payload);

  if (!parsed.alasan) {
    const selisih = parsed.stokBaru - match.stokTersedia;
    return {
      text: [
        `Stok baru: <b>${formatQty(parsed.stokBaru)} ${match.satuan}</b> (sekarang ${formatQty(
          match.stokTersedia
        )}, selisih ${selisih > 0 ? "+" : ""}${formatQty(selisih)})`,
        "",
        "Sekarang ketik alasannya:",
        "Contoh: <code>stok opname</code>",
      ].join("\n"),
      replyMarkup: {
        inline_keyboard: [
          [{ text: "❌ Batal", callback_data: `aksi_batal:${row.id}` }],
        ],
      },
    };
  }

  return {
    text: formatKoreksiKonfirmasi(payload),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "✅ Simpan koreksi", callback_data: `aksi_ok:${row.id}` },
          { text: "❌ Batal", callback_data: `aksi_batal:${row.id}` },
        ],
      ],
    },
  };
}

/* ------------------------------------------------------------------ */
/* Catat pesanan: draf bertahap + konfirmasi                          */
/* ------------------------------------------------------------------ */

function draftMissingKeys(draft: PesananDraft): string[] {
  const missing: string[] = [];
  const item = draft.items?.[0];
  if (!item || !item.quantity || item.quantity <= 0) missing.push("produk");
  if (!draft.pelanggan) missing.push("pelanggan");
  const when = draft.scheduledAt ? new Date(draft.scheduledAt) : null;
  if (!when || Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 5 * 60 * 1000) {
    missing.push("tanggalWaktu");
  }
  if (draft.fulfillment === "delivery" && (!draft.address || draft.address.length < 5)) {
    missing.push("alamat");
  }
  return missing;
}

const MISSING_HINT: Record<string, string> = {
  produk:
    "Produk dan jumlahnya apa? Balas contoh: <i>\"10 donat\"</i> atau <i>\"sepuluh donat gula\"</i>.",
  pelanggan: "Nama pelanggannya siapa? Balas namanya saja, contoh: <i>Bu Rina</i>.",
  tanggalWaktu:
    "Kapan pesanan siap? Balas contoh: <i>\"besok jam 3 sore\"</i>, <i>\"hari ini jam 16.00\"</i>, atau <i>\"jumat jam 9 pagi\"</i>.",
  alamat: "Alamat pengirimannya ke mana? Balas alamat lengkapnya.",
};

function askMissingText(missing: string[]): string {
  const lines = [
    "Siap, saya catat dulu. Masih kurang:",
    ...missing.map((key) => `• ${labelMissing(key)}`),
    "",
    MISSING_HINT[missing[0]] ?? "Balas dengan informasinya.",
    "",
    "Ketik <code>batal</code> kapan saja untuk membatalkan draf ini.",
  ];
  return lines.join("\n");
}

function labelMissing(key: string): string {
  return (
    {
      produk: "produk & jumlahnya",
      pelanggan: "nama pelanggan",
      tanggalWaktu: "tanggal & jam",
      alamat: "alamat pengiriman",
    }[key] ?? key
  );
}

function formatPesananKonfirmasi(
  payload: CatatPesananPayload,
  snapshot: AssistantSnapshot,
  aksiId: string,
  rawText?: string
): AssistantReply {
  const item = payload.items[0];
  const kanalMatch = payload.kanalId
    ? (snapshot.kanalPenjualan ?? []).find((k) => k.id === payload.kanalId) ?? null
    : null;
  const hargaSatuan = kanalMatch
    ? snapshot.hargaKanalDashboard.find(
        (row) =>
          row.produkId === item.produkId &&
          row.kanalId === kanalMatch.id &&
          row.aktif &&
          row.valid
      )?.hargaBayar ?? snapshot.products.find((p) => p.id === item.produkId)?.price ?? 0
    : snapshot.products.find((p) => p.id === item.produkId)?.price ?? 0;

  const waktuLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(payload.scheduledAt));

  return {
    text: [
      "📝 <b>Pesanan baru</b>",
      "",
      `Pelanggan: <b>${escapeHtml(payload.pelanggan)}</b>`,
      `Item: ${item.quantity} × ${escapeHtml(item.nama)}`,
      `Waktu: ${escapeHtml(waktuLabel)} WITA`,
      payload.fulfillment === "delivery"
        ? `Diantar ke: ${escapeHtml(payload.address)}`
        : "Ambil di toko",
      kanalMatch ? `Kanal: ${escapeHtml(kanalMatch.nama)}` : "",
      `Perkiraan total produk: <b>${rupiah(hargaSatuan * item.quantity)}</b>`,
      "",
      "Tekan Simpan untuk menyimpan. Stok akan dipesan (dipotong alokasinya).",
      rawText ? `<i>Kalimat asal: ${escapeHtml(rawText.slice(0, 120))}</i>` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "✅ Simpan pesanan", callback_data: `aksi_ok:${aksiId}` },
          { text: "❌ Batal", callback_data: `aksi_batal:${aksiId}` },
        ],
      ],
    },
  };
}

function toFullPayload(draft: PesananDraft): CatatPesananPayload | null {
  const item = draft.items?.[0];
  if (!item?.quantity || !draft.pelanggan || !draft.scheduledAt) return null;
  return {
    pelanggan: draft.pelanggan,
    telepon: draft.telepon ?? "",
    scheduledAt: draft.scheduledAt,
    fulfillment: draft.fulfillment === "delivery" ? "delivery" : "pickup",
    address: draft.fulfillment === "delivery" ? draft.address ?? "" : "",
    items: [{ produkId: item.produkId, nama: item.nama, quantity: item.quantity }],
    kanalId: draft.kanalId ?? null,
    kanalNama: draft.kanalNama ?? null,
  };
}

function resolveKanal(
  snapshot: AssistantSnapshot,
  namaKanal: string | undefined
): AssistantSnapshot["kanalPenjualan"][number] | null {
  if (!namaKanal) return null;
  const needle = namaKanal.toLowerCase();
  return (
    (snapshot.kanalPenjualan ?? []).find(
      (kanal) =>
        kanal.aktif &&
        (kanal.nama.toLowerCase() === needle ||
          kanal.nama.toLowerCase().includes(needle) ||
          needle.includes(kanal.nama.toLowerCase()))
    ) ?? null
  );
}

const BATASAN_PALSU =
  /(hanya dapat|hanya bisa|saya hanya|tidak dapat mengelola|bukan bagian (dari|sistem)|di luar kemampuan|sebagai (sebuah )?ai\b|tidak memiliki akses|tidak bisa mencatat)/i;

async function handleCatatBahan(
  snapshot: AssistantSnapshot,
  chatId: number | string,
  rawText: string
): Promise<AssistantReply> {
  const existingNames = new Set(
    snapshot.bahanBaku.map((item) => item.name.toLowerCase())
  );
  const parsedList = parseDaftarBahan(rawText, existingNames);

  if (parsedList.items.length === 0) {
    return {
      text: [
        "Belum ada baris bahan yang terbaca dari pesan itu.",
        parsedList.errors.length > 0
          ? `\nBaris yang dilewati:\n${parsedList.errors
              .slice(0, 5)
              .map((err) => `• ${escapeHtml(err.baris.slice(0, 80))} — ${escapeHtml(err.alasan)}`)
              .join("\n")}`
          : "",
        "",
        "Tulis seperti ini (satu bahan per baris):",
        "<code>1 Tepung terigu 1.000 gram Rp17.200/kg</code>",
        "<code>2 Gula pasir 150 gram Rp17.500/kg</code>",
        "<code>3 Telur ayam 2 butir Rp2.800/butir</code>",
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }

  const payload: CatatBahanPayload = {
    items: parsedList.items.map((item) => ({
      namaBahan: item.namaBahan,
      qty: Math.round(item.qtyDasar * 1000) / 1000,
      satuan: item.satuanDasar,
      hargaSatuan: Math.round(item.hargaPerDasar),
      totalHarga: item.totalHarga,
      existing: item.existing,
    })),
    errors: parsedList.errors,
  };

  await cancelPendingAksi(chatId, "catat_bahan");
  const row = await createPendingAksi<CatatBahanPayload>(
    chatId,
    "catat_bahan",
    payload
  );

  const total = payload.items.reduce((sum, item) => sum + item.totalHarga, 0);

  return {
    text: [
      "🧾 <b>Catat bahan baku</b>",
      "",
      ...payload.items
        .slice(0, 15)
        .map(
          (item) =>
            `• ${escapeHtml(item.namaBahan)} — ${formatQty(item.qty)} ${item.satuan} × ${rupiah(
              item.hargaSatuan
            )} = ${rupiah(item.totalHarga)} ${item.existing ? "(perbarui)" : "(baru)"}`
        ),
      payload.items.length > 15
        ? `• … dan ${payload.items.length - 15} bahan lain`
        : "",
      payload.errors.length > 0
        ? `\n⚠️ Dilewati (${payload.errors.length} baris):\n${payload.errors
            .slice(0, 5)
            .map((err) => `• ${escapeHtml(err.baris.slice(0, 80))} — ${escapeHtml(err.alasan)}`)
            .join("\n")}`
        : "",
      "",
      `Total pembelian: <b>${rupiah(total)}</b>`,
      "Stok akan bertambah sesuai jumlah di atas bila disimpan.",
    ]
      .filter(Boolean)
      .join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "✅ Simpan pembelian", callback_data: `aksi_ok:${row.id}` },
          { text: "❌ Batal", callback_data: `aksi_batal:${row.id}` },
        ],
      ],
    },
  };
}

async function handleCatatPesanan(
  parsed: ParsedIntent,
  snapshot: AssistantSnapshot,
  chatId: number | string,
  rawText: string
): Promise<AssistantReply> {
  const draft: PesananDraft = { draft: true };

  if (parsed.pelanggan) draft.pelanggan = parsed.pelanggan;
  const telepon = extractTelepon(rawText);
  if (telepon) draft.telepon = telepon;
  draft.fulfillment = parsed.pemenuhan === "antar" ? "delivery" : "pickup";

  const alamat = parsed.alamat ?? extractAlamat(rawText);
  if (alamat) draft.address = alamat;

  const tanggalIso = parsed.tanggalWaktu ?? parseWaktuNatural(rawText);
  if (tanggalIso) draft.scheduledAt = tanggalIso;

  if (parsed.namaKanal) {
    const kanalMatch = resolveKanal(snapshot, parsed.namaKanal);
    if (kanalMatch) {
      draft.kanalId = kanalMatch.id;
      draft.kanalNama = kanalMatch.nama;
    }
  }

  if (parsed.namaProduk) {
    const found = findProduct(snapshot, parsed.namaProduk);
    if (found.match) {
      draft.items = [
        {
          produkId: found.match.id,
          nama: found.match.name,
          quantity: parsed.jumlah,
        },
      ];
    } else if (found.candidates.length > 1) {
      await cancelPendingAksi(chatId, "catat_pesanan");
      const row = await createPendingAksi<PesananDraft>(chatId, "catat_pesanan", draft);
      return {
        text: [
          "Produknya ada beberapa yang mirip. Balas dengan nama yang persis:",
          ...found.candidates
            .slice(0, 10)
            .map((item) => `• ${escapeHtml(item.name)}`),
          "",
          "Ketik <code>batal</code> untuk membatalkan draf ini.",
        ].join("\n"),
        replyMarkup: {
          inline_keyboard: [
            [{ text: "❌ Batal", callback_data: `aksi_batal:${row.id}` }],
          ],
        },
      };
    }
  }

  if (!draft.items?.length && parsed.jumlah) {
    // Jumlah diketahui, produk belum — tetap simpan agar langkah berikutnya
    // tinggal menyebut produknya.
    draft.items = [];
  }

  const missing = draftMissingKeys(draft);

  await cancelPendingAksi(chatId, "catat_pesanan");

  if (missing.length > 0) {
    const row = await createPendingAksi<PesananDraft>(chatId, "catat_pesanan", draft);
    void row;
    return {
      text: askMissingText(missing),
      replyMarkup: {
        inline_keyboard: [
          [{ text: "❌ Batal", callback_data: `aksi_batal:${row.id}` }],
        ],
      },
    };
  }

  const full = toFullPayload(draft);
  if (!full) {
    return { text: askMissingText(draftMissingKeys(draft)) };
  }

  const row = await createPendingAksi<CatatPesananPayload>(
    chatId,
    "catat_pesanan",
    full
  );
  return formatPesananKonfirmasi(full, snapshot, row.id, rawText);
}

async function handlePesananDraftText(
  text: string,
  snapshot: AssistantSnapshot,
  chatId: number | string
): Promise<AssistantReply | null> {
  const row = await prisma.telegramPendingAksi.findFirst({
    where: { chatId: BigInt(chatId), aksi: "catat_pesanan", status: "pending" },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;

  const payload = row.payload as unknown as PesananDraft;
  if (!payload?.draft) return null;

  if (Date.now() - row.createdAt.getTime() > DRAFT_EXPIRY_MS) {
    await prisma.telegramPendingAksi.updateMany({
      where: { id: row.id, status: "pending" },
      data: { status: "cancelled" },
    });
    return {
      text: "⌛ Draf pesanan kedaluwarsa (lebih dari 1 jam). Ketik ulang pesanannya, contoh: <i>\"catat pesanan Bu Rina, 10 donat, besok jam 3 sore\"</i>.",
    };
  }

  const trimmed = text.trim();
  if (trimmed.toLowerCase() === "batal") {
    await prisma.telegramPendingAksi.updateMany({
      where: { id: row.id, status: "pending" },
      data: { status: "cancelled" },
    });
    return { text: "❌ Draf pesanan dibatalkan. Tidak ada pesanan yang disimpan." };
  }

  const draft: PesananDraft = { ...payload };
  const missingBefore = draftMissingKeys(draft);

  // Produk / jumlah
  const foundProduct = findProduct(snapshot, trimmed);
  if (foundProduct.match && (!draft.items?.length || missingBefore.includes("produk"))) {
    draft.items = [
      {
        produkId: foundProduct.match.id,
        nama: foundProduct.match.name,
        quantity: draft.items?.[0]?.quantity ?? parseJumlahMentah(trimmed),
      },
    ];
  }
  if (draft.items?.length && !draft.items[0].quantity) {
    draft.items[0].quantity = parseJumlahMentah(trimmed);
  }

  // Pelanggan
  if (!draft.pelanggan) {
    const pelanggan = extractPelanggan(trimmed);
    if (pelanggan) draft.pelanggan = pelanggan;
    else if (
      trimmed.split(/\s+/).length <= 3 &&
      !/\d/.test(trimmed) &&
      !foundProduct.match
    ) {
      draft.pelanggan = trimmed.replace(/\.*$/, "");
    }
  }

  // Waktu
  if (missingBefore.includes("tanggalWaktu")) {
    const waktu = parseWaktuNatural(trimmed);
    if (waktu) draft.scheduledAt = waktu;
  }

  // Alamat
  if (draft.fulfillment === "delivery" && !draft.address) {
    const alamat = extractAlamat(trimmed) ?? trimmed;
    if (alamat.length >= 5) draft.address = alamat;
  }
  if (!draft.fulfillment) {
    draft.fulfillment = /antar|kirim/.test(normalizeText(trimmed))
      ? "delivery"
      : "pickup";
  }

  // Kanal
  if (!draft.kanalId) {
    const kanalMatch = resolveKanal(snapshot, trimmed);
    if (kanalMatch) {
      draft.kanalId = kanalMatch.id;
      draft.kanalNama = kanalMatch.nama;
    }
  }

  const telepon = extractTelepon(trimmed);
  if (telepon && !draft.telepon) draft.telepon = telepon;

  const missing = draftMissingKeys(draft);

  if (missing.length > 0) {
    await prisma.telegramPendingAksi.update({
      where: { id: row.id },
      data: { payload: draft as unknown as Prisma.InputJsonValue },
    });
    return {
      text: askMissingText(missing),
      replyMarkup: {
        inline_keyboard: [
          [{ text: "❌ Batal", callback_data: `aksi_batal:${row.id}` }],
        ],
      },
    };
  }

  const full = toFullPayload(draft);
  if (!full) {
    return { text: askMissingText(missing.length ? missing : ["produk"]) };
  }

  await prisma.telegramPendingAksi.update({
    where: { id: row.id },
    data: { payload: full as unknown as Prisma.InputJsonValue },
  });
  return formatPesananKonfirmasi(full, snapshot, row.id);
}

/* ------------------------------------------------------------------ */
/* Penanganan utama                                                    */
/* ------------------------------------------------------------------ */

export async function handleNaturalChat(
  text: string,
  chatId: number | string
): Promise<AssistantReply | null> {
  const trimmed = text.trim();
  if (trimmed.startsWith("/")) return null;

  const ownerId = await resolveOwnerUserId();
  if (!ownerId) {
    return { text: "❌ Pemilik toko belum terdaftar di aplikasi." };
  }

  const snapshot = await loadSnapshot(ownerId);
  if (!snapshot) {
    return { text: "❌ Data toko belum bisa dimuat. Coba lagi sebentar." };
  }

  const draftReply = await handlePesananDraftText(trimmed, snapshot, chatId);
  if (draftReply) return draftReply;

  const local = matchIntentLocal(trimmed, snapshot);
  let parsed: ParsedIntent | null = local;
  let source: "local" | "ai" | "merge" = "local";

  if (needsAiEnrichment(local)) {
    const ai = await classifyIntentAI(trimmed, snapshot);
    if (ai) {
      if (local) {
        parsed = mergeParsed(local, ai);
        source = "merge";
      } else {
        parsed = ai;
        source = "ai";
      }
    }
  }

  console.info(
    `[telegram-natural] intent=${parsed?.intent ?? "null"} source=${source} keys=${Object.keys(parsed ?? {}).join(",")}`
  );

  if (!parsed || parsed.intent === "tidak_tahu") {
    const template = templateJawabanUmum(normalizeText(trimmed), snapshot);
    if (template) return { text: escapeHtml(template) };
    const menu = await handleAssistantText("/menu", chatId);
    if (!menu) return null;
    return {
      text: `Maaf, saya belum paham pesan itu. Coba tanya soal data toko — contoh: <i>"stok tepung berapa?"</i>, <i>"modal donat berapa?"</i>, atau <i>"catat pesanan Bu Rina, 10 donat, besok jam 3 sore"</i>.\n\n${menu.text}`,
      replyMarkup: menu.replyMarkup,
    };
  }

  switch (parsed.intent) {
    case "ekspor":
      return handleAssistantText("/ekspor", chatId);
    case "rekap":
      return handleAssistantText("/ringkasan", chatId);
    case "cek_stok": {
      if (parsed.namaBahan) {
        const bahanFound = findBahan(snapshot, parsed.namaBahan);
        if (bahanFound.match) {
          return handleAssistantText(`/stok ${bahanFound.match.name}`, chatId);
        }
        return handleAssistantText(`/stok ${parsed.namaBahan}`, chatId);
      }
      if (parsed.namaProduk) {
        const produkFound = findProduct(snapshot, parsed.namaProduk);
        if (produkFound.match) {
          const stok = snapshot.stocks?.[produkFound.match.id] ?? 0;
          return {
            text: [
              `📦 <b>Stok ${escapeHtml(produkFound.match.name)}</b>`,
              "",
              `Tersedia: <b>${formatQty(stok)} ${escapeHtml(produkFound.match.unit)}</b>`,
              `Harga jual: ${rupiah(produkFound.match.price)}`,
            ].join("\n"),
          };
        }
        if (produkFound.candidates.length > 1) {
          return {
            text: [
              "Produk yang cocok lebih dari satu:",
              ...produkFound.candidates
                .slice(0, 10)
                .map((item) => `• ${escapeHtml(item.name)}`),
              "",
              "Ketik nama yang lebih spesifik.",
            ].join("\n"),
          };
        }
      }
      return handleAssistantText("/stok", chatId);
    }
    case "cek_hpp":
      if (!parsed.namaProduk) {
        return { text: "Produk yang mana? Contoh: <i>\"modal donat berapa?\"</i>" };
      }
      return handleAssistantText(`/hpp ${parsed.namaProduk}`, chatId);
    case "cek_harga":
      if (!parsed.namaProduk) {
        return { text: "Produk yang mana? Contoh: <i>\"harga donat berapa?\"</i>" };
      }
      return handleAssistantText(`/harga ${parsed.namaProduk}`, chatId);
    case "terapkan_harga":
      if (!parsed.namaProduk) {
        return {
          text: "Produk yang mana yang mau diterapkan harganya? Contoh: <i>\"terapkan harga donat\"</i>",
        };
      }
      return handleAssistantText(`/terapkan ${parsed.namaProduk}`, chatId);
    case "cek_kanal":
      return handleAssistantText(
        parsed.namaProduk ? `/kanal ${parsed.namaProduk}` : "/kanal",
        chatId
      );
    case "koreksi_stok":
      return handleKoreksiNatural(parsed, snapshot, chatId);
    case "catat_pesanan":
      return handleCatatPesanan(parsed, snapshot, chatId, trimmed);
    case "catat_bahan":
      return handleCatatBahan(snapshot, chatId, trimmed);
    case "tanya_umum": {
      const jawaban = parsed.jawaban?.trim();
      if (!jawaban || BATASAN_PALSU.test(jawaban)) {
        const template = templateJawabanUmum(normalizeText(trimmed), snapshot);
        if (template && !BATASAN_PALSU.test(template)) {
          return { text: escapeHtml(template) };
        }
        const menu = await handleAssistantText("/menu", chatId);
        return {
          text: [
            "Saya bisa mencatat bahan dari daftar teks, cek stok, modal, harga, rekap, dan pesanan.",
            "",
            menu?.text ?? "",
          ]
            .filter(Boolean)
            .join("\n"),
          replyMarkup: menu?.replyMarkup,
        };
      }
      return { text: escapeHtml(jawaban) };
    }
    default:
      return null;
  }
}
