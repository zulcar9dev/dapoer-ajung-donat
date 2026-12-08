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
 * Chat biasa (bahasa sehari-hari) untuk bot Telegram.
 *
 * Urutan penanganan:
 *   1. Pencocok lokal (kata kunci + pencarian nama produk/bahan/kanal).
 *   2. Klasifikasi AI (OpenRouter) bila lokal tidak yakin — AI hanya
 *      menerjemahkan maksud menjadi JSON terstruktur; angka selalu dari data.
 *   3. Maksud diteruskan ke fungsi bot yang sudah ada (perintah `/...`).
 *
 * Penulisan hanya lewat usulan `telegram_pending_aksi` + tombol konfirmasi.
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

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY ?? "";
const MODEL_CHAIN_TEKS = Array.from(
  new Set(
    [
      process.env.OPENROUTER_MODEL_TEXT?.trim(),
      "openrouter/free",
      "nvidia/nemotron-3-nano-omni-30b-reasoning:free",
    ].filter((model): model is string => Boolean(model))
  )
).slice(0, 2);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findCatalogName(names: string[], text: string): string | null {
  const normalizedText = ` ${normalizeText(text)} `;
  const exact = names.find((name) =>
    normalizedText.includes(` ${normalizeText(name)} `)
  );
  if (exact) return exact;

  const tokenMatches = names.filter((name) => {
    const tokens = normalizeText(name)
      .split(" ")
      .filter((token) => token.length >= 4);
    return tokens.some((token) => normalizedText.includes(` ${token} `));
  });
  return tokenMatches.length === 1 ? tokenMatches[0] : null;
}

function parseLocaleNumber(raw: string): number | undefined {
  const cleaned = raw.replace(/\./g, "").replace(",", ".");
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : undefined;
}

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

  if (/ekspor|unduh|kirim.*csv|file csv/.test(t)) {
    return { intent: "ekspor" };
  }

  if (/rekap|ringkasan|penjualan hari ini|omzet|laporan hari ini/.test(t)) {
    return { intent: "rekap" };
  }

  if (/(catat|buatkan|tambah).*(pesanan|pesan)|pesanan baru/.test(t)) {
    const pelangganMatch = text.match(
      /(?:bu|pak|ibu|bapak)\s+([a-z][a-z ]{1,30})/i
    );
    const jumlahMatch = t.match(/(\d+)\s*(?:pcs|biji|buah|item)?\b/);
    return {
      intent: "catat_pesanan",
      namaProduk,
      pelanggan: pelangganMatch?.[1]?.trim().replace(/\s+(besok|nanti|jam).*$/i, ""),
      jumlah: jumlahMatch ? Number(jumlahMatch[1]) : undefined,
      pemenuhan: /antar|kirim|delivery/.test(t) ? "antar" : "ambil",
    };
  }

  if (/terapkan|pakai harga|ganti harga jadi/.test(t)) {
    return { intent: "terapkan_harga", namaProduk };
  }

  const koreksiMatch =
    /koreksi|opname|ubah stok/.test(t) ||
    /stok \w+( \w+)? (jadi|sekarang) \d/.test(t);
  if (koreksiMatch) {
    const angkaMatch =
      t.match(/(?:jadi|sekarang|menjadi)\s+(\d+(?:[.,]\d+)?)/) ??
      t.match(/stok(?: \w+){0,3}?\s+(\d+(?:[.,]\d+)?)/);
    const alasanMatch = text.match(
      /(?:karena|soalnya|sebabnya|kesalahannya|gara gara)\s+(.+)$/i
    );
    return {
      intent: "koreksi_stok",
      namaBahan,
      stokBaru: angkaMatch ? parseLocaleNumber(angkaMatch[1]) : undefined,
      alasan: alasanMatch?.[1]?.trim(),
    };
  }

  if (
    namaKanal ||
    /\b(gofood|grabfood|shopeefood|whatsapp|outlet)\b/.test(t)
  ) {
    return { intent: "cek_kanal", namaProduk, namaKanal };
  }

  if (/harga|jual berapa|dijual berapa|rekomendasi/.test(t)) {
    return { intent: "cek_harga", namaProduk };
  }

  if (/modal|hpp|biaya/.test(t)) {
    return { intent: "cek_hpp", namaProduk };
  }

  if (/stok|sisa|persediaan|ada berapa/.test(t)) {
    return { intent: "cek_stok", namaBahan };
  }

  return null;
}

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
  if (!OPENROUTER_API_KEY) return null;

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
    "Anda menerjemahkan chat pemilik toko kue menjadi maksud terstruktur. Balas HANYA JSON valid, tanpa teks lain, dengan kunci:",
    "intent, namaProduk, namaBahan, namaKanal, pelanggan, jumlah, stokBaru, alasan, alamat, pemenuhan, tanggalWaktu, catatan, jawaban.",
    "intent salah satu: cek_stok, cek_hpp, cek_harga, terapkan_harga, koreksi_stok, rekap, cek_kanal, ekspor, catat_pesanan, tanya_umum, tidak_tahu.",
    "Salin nama produk/bahan/kanal persis dari katalog. Isi null bila tidak disebut.",
    "jumlah = jumlah pcs (angka). stokBaru = angka stok baru. alasan = teks setelah karena/soalnya.",
    "pemenuhan: \"ambil\" untuk ambil di toko, \"antar\" untuk diantar/dikirim.",
    "tanggalWaktu: ubah frasa waktu relatif (besok, nanti sore jam 3) menjadi ISO 8601 dengan zona +08:00 berdasarkan waktu sekarang di katalog; null bila tidak disebut.",
    "Bila pertanyaan tidak berkaitan dengan data toko dan bukan perintah tulis, gunakan tanya_umum dan isi jawaban dalam Bahasa Indonesia yang ramah HANYA berdasarkan katalog di bawah; bila menanyakan angka data yang tidak ada di katalog, jawab bahwa data itu tidak tersedia dan sarankan perintah yang relevan. Jangan mengarang angka.",
    "Bila pesan tidak jelas sama sekali, intent tidak_tahu.",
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
          max_tokens: 500,
          messages: [
            { role: "system", content: system },
            { role: "user", content: text },
          ],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;

      const data = (await res.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string } }>;
      } | null;
      const content = data?.choices?.[0]?.message?.content;
      if (!content) continue;

      const start = content.indexOf("{");
      const end = content.lastIndexOf("}");
      if (start < 0 || end <= start) continue;

      const parsed = sanitizeParsed(
        JSON.parse(content.slice(start, end + 1)) as Record<string, unknown>
      );
      if (parsed) return parsed;
    } catch {
      continue;
    }
  }
  return null;
}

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
    return handleAssistantText(`/koreksi ${parsed.namaBahan}`, chatId) as Promise<AssistantReply>;
  }

  if (parsed.stokBaru === undefined) {
    return handleAssistantText(`/koreksi ${match.name}`, chatId) as Promise<AssistantReply>;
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

async function handleCatatPesanan(
  parsed: ParsedIntent,
  snapshot: AssistantSnapshot,
  chatId: number | string,
  rawText: string
): Promise<AssistantReply> {
  const kurang: string[] = [];

  let produkMatch: ReturnType<typeof findProduct>["match"] = null;
  if (parsed.namaProduk) {
    const found = findProduct(snapshot, parsed.namaProduk);
    produkMatch = found.match;
    if (!produkMatch && found.candidates.length > 1) {
      return {
        text: [
          "Produknya yang mana?",
          ...found.candidates
            .slice(0, 10)
            .map((item) => `• ${escapeHtml(item.name)}`),
          "",
          "Kirim lagi pesanannya dengan nama produk yang lebih spesifik.",
        ].join("\n"),
      };
    }
    if (!produkMatch) kurang.push("produk");
  } else {
    kurang.push("produk");
  }

  const jumlah =
    parsed.jumlah !== undefined ? Math.floor(parsed.jumlah) : undefined;
  if (!jumlah || jumlah <= 0) kurang.push("jumlah (pcs)");

  const pelanggan = parsed.pelanggan?.trim();
  if (!pelanggan) kurang.push("nama pelanggan");

  let scheduledAt: Date | null = null;
  if (parsed.tanggalWaktu) {
    const candidate = new Date(parsed.tanggalWaktu);
    if (!Number.isNaN(candidate.getTime())) scheduledAt = candidate;
  }
  if (!scheduledAt || scheduledAt.getTime() < Date.now() - 5 * 60 * 1000) {
    kurang.push("tanggal & jam yang masih mendatang");
  }

  const fulfillment = parsed.pemenuhan === "antar" ? "delivery" : "pickup";
  const alamat = parsed.alamat?.trim() ?? "";
  if (fulfillment === "delivery" && alamat.length < 5) {
    kurang.push("alamat pengiriman");
  }

  let kanalMatch: AssistantSnapshot["kanalPenjualan"][number] | null = null;
  if (parsed.namaKanal) {
    const needle = parsed.namaKanal.toLowerCase();
    kanalMatch =
      (snapshot.kanalPenjualan ?? []).find(
        (kanal) =>
          kanal.aktif &&
          (kanal.nama.toLowerCase() === needle ||
            kanal.nama.toLowerCase().includes(needle) ||
            needle.includes(kanal.nama.toLowerCase()))
      ) ?? null;
    if (!kanalMatch) kurang.push(`kanal "${parsed.namaKanal}"`);
  }

  if (kurang.length > 0 || !produkMatch || !jumlah || !pelanggan || !scheduledAt) {
    return {
      text: [
        kurang.length > 0
          ? `Saya belum bisa mencatat pesanan karena kurang: ${kurang.join(", ")}.`
          : "Saya belum bisa mencatat pesanan itu.",
        "",
        "Coba kirim lagi kalimat lengkap, contoh:",
        "<i>\"Catat pesanan Bu Rina, 10 donat, besok jam 3 sore.\"</i>",
      ].join("\n"),
    };
  }

  const payload: CatatPesananPayload = {
    pelanggan,
    telepon: "",
    scheduledAt: scheduledAt.toISOString(),
    fulfillment,
    address: fulfillment === "delivery" ? alamat : "",
    items: [
      { produkId: produkMatch.id, nama: produkMatch.name, quantity: jumlah },
    ],
    kanalId: kanalMatch?.id ?? null,
    kanalNama: kanalMatch?.nama ?? null,
  };

  const hargaSatuan = kanalMatch
    ? snapshot.hargaKanalDashboard.find(
        (row) =>
          row.produkId === produkMatch.id &&
          row.kanalId === kanalMatch.id &&
          row.aktif &&
          row.valid
      )?.hargaBayar ?? produkMatch.price
    : produkMatch.price;

  await cancelPendingAksi(chatId, "catat_pesanan");
  const row = await createPendingAksi(chatId, "catat_pesanan", payload);

  const waktuLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(scheduledAt);

  return {
    text: [
      "📝 <b>Pesanan baru</b>",
      "",
      `Pelanggan: <b>${escapeHtml(pelanggan)}</b>`,
      `Item: ${jumlah} × ${escapeHtml(produkMatch.name)}`,
      `Waktu: ${escapeHtml(waktuLabel)} WITA`,
      fulfillment === "delivery"
        ? `Diantar ke: ${escapeHtml(alamat)}`
        : "Ambil di toko",
      kanalMatch ? `Kanal: ${escapeHtml(kanalMatch.nama)}` : "",
      `Perkiraan total produk: <b>${rupiah(hargaSatuan * jumlah)}</b>`,
      "",
      "Tekan Simpan untuk menyimpan. Stok akan dipesan (dipotong alokasinya).",
      `<i>Kalimat asal: ${escapeHtml(rawText.slice(0, 120))}</i>`,
    ]
      .filter(Boolean)
      .join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "✅ Simpan pesanan", callback_data: `aksi_ok:${row.id}` },
          { text: "❌ Batal", callback_data: `aksi_batal:${row.id}` },
        ],
      ],
    },
  };
}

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

  const parsed =
    matchIntentLocal(trimmed, snapshot) ??
    (await classifyIntentAI(trimmed, snapshot));

  if (!parsed || parsed.intent === "tidak_tahu") {
    const menu = await handleAssistantText("/menu", chatId);
    if (!menu) return null;
    return {
      text: `Maaf, saya belum paham pesan itu. Coba pakai perintah, atau tanya soal data toko — contoh: <i>"stok tepung berapa?"</i>\n\n${menu.text}`,
      replyMarkup: menu.replyMarkup,
    };
  }

  switch (parsed.intent) {
    case "ekspor":
      return handleAssistantText("/ekspor", chatId);
    case "rekap":
      return handleAssistantText("/ringkasan", chatId);
    case "cek_stok":
      return handleAssistantText(
        parsed.namaBahan ? `/stok ${parsed.namaBahan}` : "/stok",
        chatId
      );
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
    case "tanya_umum": {
      const jawaban = parsed.jawaban?.trim();
      if (!jawaban) return handleAssistantText("/menu", chatId);
      return { text: `💬 ${escapeHtml(jawaban)}` };
    }
    default:
      return null;
  }
}
