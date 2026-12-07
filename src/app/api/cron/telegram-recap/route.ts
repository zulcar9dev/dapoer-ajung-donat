import { NextResponse } from "next/server";
import { sendMorningRecap } from "@/server/telegram-assistant";

/**
 * Endpoint rekap pagi untuk Telegram.
 *
 * Railway cron memanggil endpoint ini setiap hari (mis. 00:00 UTC = 08:00
 * WITA) dengan header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Jangan pakai timer di dalam proses Next.js: server bisa restart kapan saja
 * sehingga jadwal tidak bisa diandalkan.
 */
export async function POST(request: Request) {
  const secret =
    process.env.CRON_SECRET?.trim() ||
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
    "";

  if (!secret) {
    return NextResponse.json(
      { ok: false, message: "CRON_SECRET belum diset." },
      { status: 500 }
    );
  }

  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (token !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const result = await sendMorningRecap();
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}

export async function GET(request: Request) {
  return POST(request);
}
