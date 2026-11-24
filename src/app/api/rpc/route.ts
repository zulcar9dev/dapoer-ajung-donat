import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { runRpc, rpcMethodNames } from "@/server/rpc";

export async function POST(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json(
      {
        ok: false,
        code: "UNAUTHENTICATED",
        message: "Sesi berakhir. Silakan masuk kembali.",
      },
      { status: 401 }
    );
  }

  let body: { method?: unknown; args?: unknown } | null = null;
  try {
    body = (await request.json()) as { method?: unknown; args?: unknown };
  } catch {
    body = null;
  }

  const method = typeof body?.method === "string" ? body.method : "";
  const args = (
    body?.args && typeof body.args === "object" ? body.args : {}
  ) as Record<string, unknown>;

  if (!rpcMethodNames.has(method)) {
    return NextResponse.json(
      { ok: false, code: "NOT_FOUND", message: "Metode tidak dikenali." },
      { status: 404 }
    );
  }

  try {
    const result = await runRpc(userId, method, args);

    if (!result || typeof result !== "object") {
      return NextResponse.json(
        {
          ok: false,
          code: "SERVER",
          message: "Respons server tidak dikenali.",
        },
        { status: 500 }
      );
    }

    if (result.ok === false) {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: "SERVER",
        message: "Server tidak merespons dengan benar. Coba lagi.",
      },
      { status: 500 }
    );
  }
}
