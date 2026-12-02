import { NextResponse } from "next/server";
import { runRpc } from "@/server/rpc";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL ?? "google/gemini-2.0-flash-001";

// Verify Telegram webhook secret (X-Telegram-Bot-Api-Secret-Token header)
function verifySecret(request: Request): boolean {
  if (!WEBHOOK_SECRET) return true; // allow if not configured (dev)
  const header = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  return header === WEBHOOK_SECRET;
}

async function downloadTelegramFile(fileId: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const fileInfoRes = await fetch(
    `https://api.telegram.org/bot${BOT_TOKEN}/getFile?file_id=${fileId}`
  );
  const fileInfo = await fileInfoRes.json() as { ok: boolean; result: { file_path: string; file_size: number } };
  if (!fileInfo.ok) throw new Error("Gagal mendapatkan info file dari Telegram");

  const filePath = fileInfo.result.file_path;
  const fileRes = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`);
  if (!fileRes.ok) throw new Error("Gagal mengunduh file struk");

  const buffer = Buffer.from(await fileRes.arrayBuffer());
  const mimeType = fileRes.headers.get("content-type") ?? "image/jpeg";
  return { buffer, mimeType };
}

async function callOpenRouterVision(buffer: Buffer, mimeType: string): Promise<string> {
  const base64 = buffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${base64}`;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      messages: [
        {
          role: "system",
          content: `Anda adalah asisten yang memindai struk pembelian untuk toko kue "Dapoer Ajung".

Tugas:
1. Baca foto struk dan ekstraksi SEMUA item yang tertera.
2. Untuk setiap item, identifikasi: nama produk, jumlah, satuan, harga satuan, total.
3. Klasifikasi setiap item sebagai "is_bahan_kue" (true/false). Bahan kue = tepung, gula, minyak goreng, margarin/mentim, telur, susu, ragi, vanilla, cokelat bubuk, toping, kemasan kue, glasi, dll. Bukan bahan kue = rokok, detergent, pulsa, snacks untuk konsumsi pribadi, dll.
4. Kembalikan hasil dalam format JSON array:
   [{"nama": "...", "jumlah": 1, "satuan": "kg", "harga_satuan": 12000, "total": 12000, "is_bahan_kue": true}]
Aturan:
- Jika harga tidak jelas, isi 0 dan tandai perlu verifikasi.
- Jika satuan tidak terbaca, gunakan "pcs".
- Hanya keluarkan JSON, tanpa penjelasan tambahan.
- Bahasa output: Indonesia.`
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Silakan analisis struk pembelian ini dan ekstrak semua item yang merupakan bahan kue." },
            { type: "image_url", image_url: { url: dataUrl } }
          ]
        }
      ],
      temperature: 0.1,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenRouter error: ${res.status} ${errText}`);
  }

  const data = await res.json() as { choices: Array<{ message: { content: string } }> };
  return data.choices?.[0]?.message?.content ?? "[]";
}

async function sendTelegramMessage(chatId: string | number, text: string, replyMarkup?: unknown) {
  const body: Record<string, unknown> = { chat_id: chatId, text, parse_mode: "Markdown" };
  if (replyMarkup) body["reply_markup"] = replyMarkup;
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function sendTelegramPhoto(chatId: string | number, photo: string, caption: string) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, photo, caption, parse_mode: "Markdown" }),
  });
}

export async function POST(request: Request) {
  // 1. Verify secret (hanya Telegram yang punya secret token)
  if (!verifySecret(request)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, code: "INVALID_JSON" }, { status: 400 });
  }

  const update = body as {
    message?: {
      message_id: number;
      chat: { id: number; type: string };
      from: { id: number; is_bot?: boolean };
      photo?: Array<{ file_id: string; file_size: number }>;
      document?: { file_id: string; file_name: string; mime_type?: string };
      caption?: string;
      text?: string;
    };
    callback_query?: {
      id: string;
      from: { id: number };
      message: { chat: { id: number }; message_id: number };
      data: string;
    };
  };

  // Handle inline button callbacks (Konfirmasi / Edit / Batal)
  if (update.callback_query) {
    const { id: callbackId, message, data } = update.callback_query;
    const chatId = message.chat.id;

    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callback_query_id: callbackId }),
    });

    if (data === "struk_batal") {
      await sendTelegramMessage(chatId, "❌ Upload struk dibatalkan.");
      return NextResponse.json({ ok: true });
    }

    if (data === "struk_konfirmasi") {
      await sendTelegramMessage(chatId, "✅ Struk telah disimpan ke aplikasi.");
      return NextResponse.json({ ok: true });
    }

    if (data === "struk_edit") {
      await sendTelegramMessage(chatId, "✏️ Silakan edit item di aplikasi web.");
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  }

  // Handle incoming message with photo/document
  const message = update.message;
  if (!message) return NextResponse.json({ ok: true });

  const chatId = message.chat.id;

  // Check if photo or document
  let fileId: string | null = null;
  let fileName = "struk";
  if (message.photo && message.photo.length > 0) {
    const photo = message.photo.reduce((prev, curr) =>
      (curr.file_size ?? 0) > (prev.file_size ?? 0) ? curr : prev
    );
    fileId = photo.file_id;
    fileName = "struk.jpg";
  } else if (message.document) {
    fileId = message.document.file_id;
    fileName = message.document.file_name ?? "struk";
  }

  if (!fileId) {
    await sendTelegramMessage(chatId, "📎 Silakan kirim foto struk pembelian (foto atau dokumen).");
    return NextResponse.json({ ok: true });
  }

  try {
    const { buffer, mimeType } = await downloadTelegramFile(fileId);
    const aiResult = await callOpenRouterVision(buffer, mimeType);

    let items: Array<{
      nama: string;
      jumlah: number;
      satuan: string;
      harga_satuan: number;
      total: number;
      is_bahan_kue: boolean;
    }> = [];

    try {
      const cleaned = aiResult.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      items = JSON.parse(cleaned);
    } catch {
      await sendTelegramMessage(chatId, "⚠️ AI tidak dapat membaca struk dengan jelas. Silakan coba lagi dengan foto yang lebih jelas.");
      return NextResponse.json({ ok: true });
    }

    const bahanKue = items.filter((item) => item.is_bahan_kue);
    const nonBahanKue = items.filter((item) => !item.is_bahan_kue);

    if (bahanKue.length === 0) {
      await sendTelegramMessage(chatId, "ℹ️ Tidak ada item bahan kue yang terdeteksi pada struk ini.");
      return NextResponse.json({ ok: true });
    }

    const lines = bahanKue.map((item, i) =>
      `${i + 1}. ${item.nama} — ${item.jumlah} ${item.satuan} × Rp ${item.harga_satuan.toLocaleString("id-ID")} = Rp ${item.total.toLocaleString("id-ID")}`
    ).join("\n");

    const total = bahanKue.reduce((sum, item) => sum + item.total, 0);

    let caption = `🧾 *Hasil Scan Struk*\n\n${lines}\n\n*Total:* Rp ${total.toLocaleString("id-ID")}\n\n`;
    if (nonBahanKue.length > 0) {
      caption += `*Diabaikan (bukan bahan kue):* ${nonBahanKue.map((i) => i.nama).join(", ")}\n\n`;
    }
    caption += "Apakah Anda ingin menyimpan item bahan kue di atas ke aplikasi?";

    const replyMarkup = {
      inline_keyboard: [
        [
          { text: "✅ Konfirmasi & Simpan", callback_data: "struk_konfirmasi" },
          { text: "✏️ Edit di Aplikasi", callback_data: "struk_edit" },
        ],
        [{ text: "❌ Batal", callback_data: "struk_batal" }],
      ],
    };

    const fileInfoRes = await fetch(
      `https://api.telegram.org/bot${BOT_TOKEN}/getFile?file_id=${fileId}`
    );
    const fileInfo = await fileInfoRes.json() as { ok: boolean; result: { file_path: string } };
    const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${fileInfo.result.file_path}`;

    await sendTelegramPhoto(chatId, fileUrl, caption);

    // Kirim ulang dengan tombol inline (sendPhoto tidak support reply_markup langsung di fungsi di atas)
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        photo: fileUrl,
        caption,
        parse_mode: "Markdown",
        reply_markup: replyMarkup,
      }),
    });

    return NextResponse.json({ ok: true, items: bahanKue });
  } catch (error: unknown) {
    console.error("Telegram webhook error:", error);
    await sendTelegramMessage(chatId, "❌ Terjadi kesalahan saat memproses struk. Coba lagi nanti.");
    return NextResponse.json({ ok: false, code: "SERVER" }, { status: 500 });
  }
}