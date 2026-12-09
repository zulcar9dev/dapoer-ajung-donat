import { NextResponse, after } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  formatStockAlerts,
  handleAssistantCallback,
  handleAssistantText,
  handlePendingAksiText,
  sendTelegramDocument,
} from "@/server/telegram-assistant";
import { handleNaturalChat } from "@/server/telegram-natural";
import { runRpc } from "@/server/rpc";

/**
 * Webhook Telegram untuk scan struk pembelian bahan baku.
 *
 * Alur:
 *   1. Pemilik mengirim foto struk ke bot.
 *   2. Foto diunduh dari Telegram lalu dikirim ke OpenRouter (vision model).
 *   3. Hasil OCR dinormalisasi, item bukan bahan kue dibuang.
 *   4. Item disimpan sementara di `telegram_pending_struk` (callback Telegram
 *      tidak menyimpan state), lalu bot menampilkan tombol konfirmasi.
 *   5. Saat "Konfirmasi & Simpan" ditekan, pembelian ditulis lewat RPC
 *      `create_pembelian_bahan` sebagai pemilik toko.
 */

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY ?? "";
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL?.trim() ?? "";

const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;

/**
 * Model gratis OpenRouter memakai kolam bersama dan sering kena 429 dari
 * provider upstream (terutama Google AI Studio). Karena itu jangan pernah
 * bergantung pada satu model: coba berurutan sampai ada yang berhasil.
 */
const MODEL_CHAIN = Array.from(
  new Set(
    [
      OPENROUTER_MODEL,
      "openrouter/free",
      "nvidia/nemotron-3.5-super-vl:free",
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    ].filter((model): model is string => Boolean(model))
  )
);

const SYSTEM_PROMPT = `Anda adalah asisten yang memindai struk pembelian untuk toko kue "Dapoer Ajung".

Tugas:
1. Baca foto struk dan ekstraksi SEMUA item yang tertera.
2. Untuk setiap item, identifikasi: nama produk, jumlah, satuan, harga satuan, total.
3. Klasifikasi setiap item sebagai "is_bahan_kue" (true/false). Bahan kue = tepung, gula, minyak goreng, margarin/mentega, telur, susu, ragi, vanilla, cokelat bubuk, toping, kemasan kue, glasi, dll. Bukan bahan kue = rokok, detergent, pulsa, snacks untuk konsumsi pribadi, dll.
4. Kembalikan hasil dalam format JSON array:
   [{"nama": "...", "jumlah": 1, "satuan": "kg", "harga_satuan": 12000, "total": 12000, "is_bahan_kue": true}]
Aturan:
- "jumlah" adalah kuantitas yang dibeli, BUKAN ukuran kemasan. Contoh: "MENTEGA 200GR" dengan harga 12.000 berarti jumlah 1, satuan "pcs".
- Jika harga tidak jelas, isi 0.
- Jika satuan tidak terbaca, gunakan "pcs".
- Hanya keluarkan JSON, tanpa penjelasan tambahan.
- Bahasa output: Indonesia.`;

type ScanItem = {
  nama: string;
  jumlah: number;
  satuan: string;
  harga_satuan: number;
  total: number;
  is_bahan_kue: boolean;
};

type TelegramUpdate = {
  message?: {
    message_id: number;
    chat: { id: number; type: string };
    from?: { id: number; is_bot?: boolean };
    photo?: Array<{ file_id: string; file_size?: number }>;
    document?: { file_id: string; file_name?: string; mime_type?: string };
    caption?: string;
    text?: string;
  };
  callback_query?: {
    id: string;
    from?: { id: number };
    message?: { chat: { id: number }; message_id: number };
    data?: string;
  };
};

// ---------------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------------

function verifySecret(request: Request): boolean {
  if (!WEBHOOK_SECRET) return true;
  return request.headers.get("X-Telegram-Bot-Api-Secret-Token") === WEBHOOK_SECRET;
}

function allowedChatIds(): string[] {
  return (process.env.TELEGRAM_OWNER_CHAT_ID ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

/** Kalau TELEGRAM_OWNER_CHAT_ID kosong, bot terbuka (cocok untuk setup awal). */
function isAllowedChat(chatId: number | string): boolean {
  const allowed = allowedChatIds();
  return allowed.length === 0 || allowed.includes(String(chatId));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function stripHtml(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function rupiah(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

function businessDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function toNumber(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;
  const cleaned = value.replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;
  let normalized = cleaned;
  if (cleaned.includes(".") && cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    normalized =
      parts.length > 1 && parts[parts.length - 1].length === 3
        ? parts.join("")
        : cleaned;
  } else if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    normalized =
      parts.length > 1 && parts[parts.length - 1].length === 3
        ? parts.join("")
        : cleaned.replace(",", ".");
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function pick(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

function normalizeItems(content: string): ScanItem[] {
  const cleaned = content
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("[");
    const end = cleaned.lastIndexOf("]");
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return [];
      }
    }
  }

  let rows: unknown[] = [];
  if (Array.isArray(parsed)) rows = parsed;
  else if (
    parsed &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { items?: unknown[] }).items)
  ) {
    rows = (parsed as { items: unknown[] }).items;
  }

  const items: ScanItem[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const raw = row as Record<string, unknown>;

    const nama = String(
      pick(raw, ["nama", "name", "namaBahan", "nama_bahan", "item", "produk"]) ?? ""
    ).trim();
    if (nama.length < 2) continue;

    const qty = toNumber(pick(raw, ["jumlah", "qty", "quantity", "jumlah_beli"]));
    const jumlah = qty > 0 ? qty : 1;
    const satuan = String(
      pick(raw, ["satuan", "unit", "uom"]) ?? "pcs"
    ).trim() || "pcs";
    const hargaSatuan = Math.max(
      toNumber(pick(raw, ["harga_satuan", "hargaSatuan", "harga", "price", "unit_price"])),
      0
    );
    const totalRaw = toNumber(pick(raw, ["total", "subtotal", "jumlah_harga", "total_harga"]));
    const total = totalRaw > 0 ? totalRaw : Math.round(jumlah * hargaSatuan);

    const flag = pick(raw, ["is_bahan_kue", "isBahanKue", "bahan_kue", "is_baking"]);
    const isBahanKue =
      flag === undefined
        ? true
        : typeof flag === "boolean"
          ? flag
          : String(flag).toLowerCase() === "true";

    items.push({ nama, jumlah, satuan, harga_satuan: hargaSatuan, total, is_bahan_kue: isBahanKue });
  }

  return items;
}

// ---------------------------------------------------------------------------
// Telegram API
// ---------------------------------------------------------------------------

type TelegramResponse = { ok: boolean; description?: string; result?: unknown };

async function tg(
  method: string,
  payload: Record<string, unknown>
): Promise<TelegramResponse | null> {
  if (!BOT_TOKEN) {
    console.error("TELEGRAM_BOT_TOKEN belum diset");
    return null;
  }
  try {
    const res = await fetch(`${TELEGRAM_API}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as TelegramResponse | null;
    if (!data?.ok) {
      console.error(`Telegram ${method} gagal: ${data?.description ?? res.status}`);
    }
    return data;
  } catch (error) {
    console.error(`Telegram ${method} error:`, error);
    return null;
  }
}

async function sendMessage(
  chatId: number | string,
  text: string,
  replyMarkup?: unknown
): Promise<TelegramResponse | null> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;

  const result = await tg("sendMessage", payload);
  if (result && !result.ok && result.description?.toLowerCase().includes("entities")) {
    payload.parse_mode = undefined;
    payload.text = stripHtml(text);
    return tg("sendMessage", payload);
  }
  return result;
}

async function sendPhotoBuffer(
  chatId: number | string,
  buffer: Buffer,
  mimeType: string,
  caption: string
): Promise<TelegramResponse | null> {
  if (!BOT_TOKEN) return null;
  try {
    const form = new FormData();
    form.set("chat_id", String(chatId));
    form.set("caption", caption);
    form.set("parse_mode", "HTML");
    form.set(
      "photo",
      new Blob([new Uint8Array(buffer)], { type: mimeType }),
      "struk.jpg"
    );

    const res = await fetch(`${TELEGRAM_API}/sendPhoto`, {
      method: "POST",
      body: form,
    });
    const data = (await res.json().catch(() => null)) as TelegramResponse | null;
    if (!data?.ok) {
      console.error(`Telegram sendPhoto gagal: ${data?.description ?? res.status}`);
    }
    return data;
  } catch (error) {
    console.error("Telegram sendPhoto error:", error);
    return null;
  }
}

async function downloadStruk(fileId: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  fileUrl: string;
}> {
  const infoRes = await fetch(
    `${TELEGRAM_API}/getFile?file_id=${encodeURIComponent(fileId)}`
  );
  const info = (await infoRes.json()) as {
    ok: boolean;
    result?: { file_path: string };
  };
  if (!info.ok || !info.result?.file_path) {
    throw new Error("Gagal mendapatkan info file dari Telegram");
  }

  const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${info.result.file_path}`;
  const fileRes = await fetch(fileUrl);
  if (!fileRes.ok) throw new Error("Gagal mengunduh file struk dari Telegram");

  const buffer = Buffer.from(await fileRes.arrayBuffer());
  if (buffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("Ukuran foto melebihi 10 MB. Kirim ulang sebagai foto (bukan dokumen).");
  }

  const contentType = fileRes.headers.get("content-type") ?? "";
  let mimeType = contentType.startsWith("image/") ? contentType : "";
  if (!mimeType) {
    const ext = info.result.file_path.split(".").pop()?.toLowerCase();
    mimeType =
      ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  }

  return { buffer, mimeType, fileUrl };
}

// ---------------------------------------------------------------------------
// OpenRouter (vision OCR)
// ---------------------------------------------------------------------------

async function callOpenRouterVision(
  buffer: Buffer,
  mimeType: string
): Promise<{ content: string; model: string }> {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY belum diset di server.");
  }

  const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  const errors: string[] = [];

  for (const model of MODEL_CHAIN) {
    let res: Response;
    try {
      res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://dapoer-ajung-donat-production.up.railway.app",
          "X-Title": "Dapoer Ajung Receipt Scan",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Analisis struk pembelian ini dan ekstrak semua itemnya.",
                },
                { type: "image_url", image_url: { url: dataUrl } },
              ],
            },
          ],
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      errors.push(`${model}: ${error instanceof Error ? error.message : "koneksi gagal"}`);
      continue;
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const short = body.replace(/\s+/g, " ").slice(0, 180);
      errors.push(`${model}: HTTP ${res.status} ${short}`);

      // API key salah tidak akan pulih dengan mencoba model lain.
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `OpenRouter menolak API key (HTTP ${res.status}). Periksa variabel OPENROUTER_API_KEY.`
        );
      }
      continue;
    }

    const data = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
    } | null;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) {
      return { content, model };
    }

    errors.push(`${model}: respons kosong`);
  }

  throw new Error(`Semua model vision gagal:\n${errors.join("\n")}`);
}

// ---------------------------------------------------------------------------
// Konfirmasi & simpan
// ---------------------------------------------------------------------------

async function resolveOwnerUserId(): Promise<string | null> {
  const configured = process.env.TELEGRAM_OWNER_USER_ID?.trim();
  if (configured) return configured;

  const user = await prisma.user.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return user?.id ?? null;
}

async function findPendingStruk(chatId: number, messageId?: number) {
  if (messageId !== undefined) {
    const exact = await prisma.telegramPendingStruk.findFirst({
      where: { chatId: BigInt(chatId), messageId: BigInt(messageId) },
      orderBy: { createdAt: "desc" },
    });
    if (exact) return exact;
  }
  return prisma.telegramPendingStruk.findFirst({
    where: { chatId: BigInt(chatId), status: "pending" },
    orderBy: { createdAt: "desc" },
  });
}

async function handleKonfirmasi(chatId: number, messageId?: number) {
  const pending = await findPendingStruk(chatId, messageId);

  if (!pending) {
    await sendMessage(
      chatId,
      "ℹ️ Tidak ada struk yang menunggu konfirmasi. Kirim foto struk terlebih dahulu."
    );
    return;
  }

  if (pending.status !== "pending") {
    await sendMessage(
      chatId,
      pending.status === "saved"
        ? "✅ Struk ini sudah disimpan sebelumnya."
        : "ℹ️ Struk ini sudah dibatalkan. Kirim foto struk baru bila perlu."
    );
    return;
  }

  // Klaim baris secara atomik supaya klik ganda tidak menyimpan dua kali.
  const claimed = await prisma.telegramPendingStruk.updateMany({
    where: { id: pending.id, status: "pending" },
    data: { status: "saving" },
  });
  if (claimed.count === 0) {
    await sendMessage(chatId, "⏳ Struk ini sedang diproses. Mohon tunggu sebentar.");
    return;
  }

  const ownerId = await resolveOwnerUserId();
  if (!ownerId) {
    await prisma.telegramPendingStruk.update({
      where: { id: pending.id },
      data: { status: "pending" },
    });
    await sendMessage(chatId, "❌ Pemilik toko belum terdaftar di aplikasi.");
    return;
  }

  const items = Array.isArray(pending.items)
    ? (pending.items as unknown as ScanItem[])
    : [];

  try {
    const result = await runRpc(ownerId, "create_pembelian_bahan", {
      p_input: {
        tanggal: businessDate(),
        catatan: "Dari struk Telegram",
        fileStrukUrl: pending.fileUrl,
        sumber: "telegram",
        items: items.map((item) => ({
          namaBahan: item.nama,
          qty: item.jumlah,
          satuan: item.satuan,
          hargaSatuan: item.harga_satuan,
        })),
      },
      p_client_request_id: pending.id,
    }, { sumber: "telegram" });

    if (!result?.ok) {
      throw new Error(result?.message ?? "Pembelian gagal disimpan.");
    }

    const detail = result as {
      bahanBakuBaru?: number;
      bahanBakuDiperbarui?: number;
      bahanBakuDilewati?: number;
      store?: unknown;
      warnings?: Array<{ nama?: string; pesan?: string }>;
    };

    const ringkasan = [
      detail.bahanBakuBaru ? `${detail.bahanBakuBaru} bahan baku baru` : "",
      detail.bahanBakuDiperbarui
        ? `${detail.bahanBakuDiperbarui} bahan diperbarui`
        : "",
      detail.bahanBakuDilewati ? `${detail.bahanBakuDilewati} item dilewati` : "",
    ]
      .filter(Boolean)
      .join(", ");

    const catatanTambahan = (detail.warnings ?? [])
      .slice(0, 5)
      .map((warning) => `• ${escapeHtml(warning.pesan ?? "Satuan perlu dicek.")}`)
      .join("\n");

    await prisma.telegramPendingStruk.update({
      where: { id: pending.id },
      data: { status: "saved" },
    });

    if (pending.messageId) {
      await tg("editMessageReplyMarkup", {
        chat_id: chatId,
        message_id: Number(pending.messageId),
        reply_markup: { inline_keyboard: [] },
      });
    }

    const stokMenipis = formatStockAlerts(detail.store);

    await sendMessage(
      chatId,
      [
        "✅ <b>Tersimpan!</b>",
        "",
        `${items.length} item masuk ke pembelian tanggal ${businessDate()}.`,
        `Total: <b>${rupiah(pending.totalHarga)}</b>`,
        ringkasan ? `Bahan baku: ${ringkasan}.` : "",
        catatanTambahan ? `\n⚠️ <b>Perlu dicek:</b>\n${catatanTambahan}` : "",
        stokMenipis ? `\n📦 <b>Stok menipis:</b>\n${stokMenipis}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  } catch (error) {
    await prisma.telegramPendingStruk.update({
      where: { id: pending.id },
      data: { status: "pending" },
    });
    console.error("Gagal menyimpan pembelian dari Telegram:", error);
    await sendMessage(
      chatId,
      `❌ Gagal menyimpan pembelian.\n<code>${escapeHtml(
        error instanceof Error ? error.message : "Kesalahan tidak diketahui"
      )}</code>`
    );
  }
}

// ---------------------------------------------------------------------------
// Pemrosesan foto (dijalankan setelah respons webhook dikirim)
// ---------------------------------------------------------------------------

async function processStruk(
  chatId: number,
  fileId: string,
  loadingMessageId?: number
): Promise<void> {
  try {
    const { buffer, mimeType, fileUrl } = await downloadStruk(fileId);
    const { content } = await callOpenRouterVision(buffer, mimeType);
    const allItems = normalizeItems(content);
    const bahanKue = allItems.filter((item) => item.is_bahan_kue);
    const diabaikan = allItems.filter((item) => !item.is_bahan_kue);

    if (bahanKue.length === 0) {
      await sendMessage(
        chatId,
        "ℹ️ Tidak ada item bahan kue yang terdeteksi pada struk ini. Pastikan foto cukup jelas dan tidak terpotong."
      );
      return;
    }

    const total = bahanKue.reduce((sum, item) => sum + item.total, 0);

    // Baris struk lama otomatis dibatalkan supaya tombol lama tidak menyimpan
    // data yang salah.
    await prisma.telegramPendingStruk.updateMany({
      where: { chatId: BigInt(chatId), status: "pending" },
      data: { status: "cancelled" },
    });

    const pending = await prisma.telegramPendingStruk.create({
      data: {
        chatId: BigInt(chatId),
        fileUrl,
        items: bahanKue as unknown as Prisma.InputJsonValue,
        totalHarga: Math.round(total),
        status: "pending",
      },
    });

    const lines = bahanKue.map(
      (item, index) =>
        `${index + 1}. ${escapeHtml(item.nama)} — ${item.jumlah} ${escapeHtml(
          item.satuan
        )} × ${rupiah(item.harga_satuan)} = ${rupiah(item.total)}`
    );

    let detail = `🧾 <b>Hasil Scan Struk</b>\n\n${lines.join("\n")}\n\n`;
    if (diabaikan.length > 0) {
      detail += `<i>Diabaikan (bukan bahan kue): ${escapeHtml(
        diabaikan.map((item) => item.nama).join(", ")
      )}</i>\n\n`;
    }
    detail += `<b>Total bahan kue: ${rupiah(total)}</b>\n\nSimpan item di atas sebagai pembelian bahan?`;

    const photoCaption = `🧾 Struk terbaca: ${bahanKue.length} item bahan kue, total ${rupiah(total)}`;
    await sendPhotoBuffer(chatId, buffer, mimeType, photoCaption);

    const sent = await sendMessage(chatId, detail.slice(0, 3800), {
      inline_keyboard: [
        [
          { text: "✅ Konfirmasi & Simpan", callback_data: "struk_konfirmasi" },
          { text: "✏️ Edit", callback_data: "struk_edit" },
        ],
        [{ text: "❌ Batal", callback_data: "struk_batal" }],
      ],
    });

    const messageId =
      sent?.ok && sent.result && typeof sent.result === "object"
        ? (sent.result as { message_id?: number }).message_id
        : undefined;

    if (messageId) {
      await prisma.telegramPendingStruk.update({
        where: { id: pending.id },
        data: { messageId: BigInt(messageId) },
      });
    }
  } catch (error) {
    console.error("Telegram webhook error:", error);
    await sendMessage(
      chatId,
      `❌ Gagal memproses struk.\n<code>${escapeHtml(
        error instanceof Error ? error.message.slice(0, 500) : "Kesalahan tidak diketahui"
      )}</code>`
    );
  } finally {
    // Hapus pesan "sedang membaca" supaya chat tidak dipenuhi pesan basi.
    if (loadingMessageId) {
      await tg("deleteMessage", { chat_id: chatId, message_id: loadingMessageId });
    }
  }
}

// ---------------------------------------------------------------------------
// Pemrosesan chat biasa (setelah respons webhook dikirim)
// ---------------------------------------------------------------------------

async function processNaturalChatMessage(
  chatId: number,
  text: string,
  loadingMessageId?: number
): Promise<void> {
  try {
    const reply = await handleNaturalChat(text, chatId);
    if (reply) {
      if (reply.document) {
        await sendTelegramDocument(
          chatId,
          reply.document.filename,
          reply.document.content,
          reply.text
        );
      } else {
        await sendMessage(chatId, reply.text, reply.replyMarkup);
      }
    }
  } catch (error) {
    console.error("[telegram-natural] gagal memproses chat:", error);
    await sendMessage(
      chatId,
      "Maaf, saya lagi ada kendala sebentar. Coba lagi ya — atau ketik /menu untuk melihat perintah yang tersedia."
    );
  } finally {
    if (loadingMessageId) {
      await tg("deleteMessage", {
        chat_id: chatId,
        message_id: loadingMessageId,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  if (!verifySecret(request)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, code: "INVALID_JSON" }, { status: 400 });
  }

  const update = body as TelegramUpdate;

  // --- Tombol inline -------------------------------------------------------
  if (update.callback_query) {
    const { id: callbackId, data } = update.callback_query;
    const callbackMessage = update.callback_query.message;
    const chatId = callbackMessage?.chat.id;
    const callbackMessageId = callbackMessage?.message_id;

    if (chatId === undefined) {
      await tg("answerCallbackQuery", { callback_query_id: callbackId });
      return NextResponse.json({ ok: true });
    }

    if (!isAllowedChat(chatId)) {
      await tg("answerCallbackQuery", {
        callback_query_id: callbackId,
        text: "Bot ini hanya untuk pemilik toko.",
        show_alert: true,
      });
      return NextResponse.json({ ok: true });
    }

    await tg("answerCallbackQuery", { callback_query_id: callbackId });

    if (data === "struk_konfirmasi") {
      await handleKonfirmasi(chatId, callbackMessageId);
      return NextResponse.json({ ok: true });
    }

    if (data === "struk_batal") {
      const target = await findPendingStruk(chatId, callbackMessageId);
      const cancelled =
        target && target.status === "pending"
          ? await prisma.telegramPendingStruk.updateMany({
              where: { id: target.id, status: "pending" },
              data: { status: "cancelled" },
            })
          : { count: 0 };
      await sendMessage(
        chatId,
        cancelled.count > 0 ? "❌ Upload struk dibatalkan." : "Tidak ada struk yang bisa dibatalkan."
      );
      return NextResponse.json({ ok: true });
    }

    if (data === "struk_edit") {
      await sendMessage(
        chatId,
        "✏️ Edit item belum tersedia di aplikasi web. Batalkan struk ini lalu kirim ulang foto jika ada koreksi."
      );
      return NextResponse.json({ ok: true });
    }

    const assistantReply = data
      ? await handleAssistantCallback(data, chatId)
      : null;
    if (assistantReply) {
      if (assistantReply.document) {
        await sendTelegramDocument(
          chatId,
          assistantReply.document.filename,
          assistantReply.document.content,
          assistantReply.text
        );
      } else {
        await sendMessage(chatId, assistantReply.text, assistantReply.replyMarkup);
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  }

  const message = update.message;
  if (!message || message.from?.is_bot) {
    return NextResponse.json({ ok: true });
  }

  const chatId = message.chat.id;

  if (!isAllowedChat(chatId)) {
    await sendMessage(chatId, "🔒 Bot ini hanya dapat digunakan oleh pemilik toko.");
    return NextResponse.json({ ok: true });
  }

  // --- Perintah teks -------------------------------------------------------
  if (!message.photo?.length && !message.document) {
    const text = (message.text ?? "").trim();
    const command = text.split(/\s+/)[0].toLowerCase();

    if (command === "/id") {
      await sendMessage(chatId, `Chat ID Anda: <code>${chatId}</code>`);
      return NextResponse.json({ ok: true });
    }

    if (command === "/batal") {
      const [cancelledStruk, cancelledAksi] = await Promise.all([
        prisma.telegramPendingStruk.updateMany({
          where: { chatId: BigInt(chatId), status: "pending" },
          data: { status: "cancelled" },
        }),
        prisma.telegramPendingAksi.updateMany({
          where: { chatId: BigInt(chatId), status: "pending" },
          data: { status: "cancelled" },
        }),
      ]);
      const parts: string[] = [];
      if (cancelledStruk.count > 0) parts.push("struk yang menunggu konfirmasi");
      if (cancelledAksi.count > 0) parts.push("aksi (harga/koreksi stok) yang menunggu konfirmasi");
      await sendMessage(
        chatId,
        parts.length > 0
          ? `❌ Dibatalkan: ${parts.join(" dan ")}.`
          : "Tidak ada struk atau aksi Telegram yang menunggu konfirmasi."
      );
      return NextResponse.json({ ok: true });
    }

    // Teks biasa di tengah alur koreksi stok (angka stok baru / alasan)
    // didahulukan atas perintah asisten. Perintah yang diawali "/" tetap
    // diproses normal di bawah.
    if (!text.startsWith("/")) {
      const pendingReply = await handlePendingAksiText(text, chatId);
      if (pendingReply) {
        await sendMessage(chatId, pendingReply.text, pendingReply.replyMarkup);
        return NextResponse.json({ ok: true });
      }
    }

    // Chat biasa diproses setelah respons 200 (pola sama seperti foto struk)
    // agar panggilan AI yang lambat tidak membuat webhook timeout.
    if (!text.startsWith("/")) {
      const loading = await sendMessage(
        chatId,
        "⏳ Sebentar ya, saya pahami dulu..."
      );
      const loadingMessageId =
        loading?.ok && loading.result && typeof loading.result === "object"
          ? (loading.result as { message_id?: number }).message_id
          : undefined;
      after(() => processNaturalChatMessage(chatId, text, loadingMessageId));
      return NextResponse.json({ ok: true, queued: true });
    }

    const assistantReply = await handleAssistantText(text, chatId);
    if (assistantReply) {
      if (assistantReply.document) {
        await sendTelegramDocument(
          chatId,
          assistantReply.document.filename,
          assistantReply.document.content,
          assistantReply.text
        );
      } else {
        await sendMessage(chatId, assistantReply.text, assistantReply.replyMarkup);
      }
      return NextResponse.json({ ok: true });
    }

    await sendMessage(chatId, "📎 Silakan kirim foto struk pembelian (foto atau dokumen gambar).");
    return NextResponse.json({ ok: true });
  }

  // --- Foto struk ----------------------------------------------------------
  const fileId = message.photo?.length
    ? message.photo.reduce((prev, curr) =>
        (curr.file_size ?? 0) > (prev.file_size ?? 0) ? curr : prev
      ).file_id
    : message.document?.file_id;

  if (!fileId) {
    await sendMessage(chatId, "📎 Silakan kirim foto struk pembelian.");
    return NextResponse.json({ ok: true });
  }

  const mime = message.document?.mime_type ?? "";
  if (mime && !mime.startsWith("image/")) {
    await sendMessage(
      chatId,
      "⚠️ Dokumen harus berupa gambar (JPG/PNG). Kirim ulang sebagai foto."
    );
    return NextResponse.json({ ok: true });
  }

  const loading = await sendMessage(chatId, "⏳ Membaca struk dengan AI, mohon tunggu...");
  const loadingMessageId =
    loading?.ok && loading.result && typeof loading.result === "object"
      ? (loading.result as { message_id?: number }).message_id
      : undefined;

  // Pemrosesan AI bisa memakan puluhan detik. Jalankan setelah respons 200
  // dikirim agar Telegram tidak menganggap webhook timeout lalu mengirim ulang.
  after(() => processStruk(chatId, fileId, loadingMessageId));

  return NextResponse.json({ ok: true, queued: true });
}
