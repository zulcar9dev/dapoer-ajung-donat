import { NextResponse, type NextRequest } from "next/server";
import { createAuthActions } from "@insforge/sdk/ssr";

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ ok: true });

  const auth = createAuthActions({
    requestCookies: request.cookies,
    responseCookies: response.cookies,
  });

  // Best-effort: sesi lokal tetap dibersihkan walau server auth tidak merespons.
  await auth.signOut().catch(() => undefined);

  return NextResponse.json({ ok: true }, { headers: response.headers });
}
