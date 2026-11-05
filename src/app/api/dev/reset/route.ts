import { NextResponse } from "next/server";
import { createInsForgeServerClient } from "@/lib/insforge/server";

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { message: "Fitur ini hanya tersedia di environment pengembangan." },
      { status: 404 }
    );
  }

  const insforge = await createInsForgeServerClient();
  const { data, error } = await insforge.database.rpc("reset_demo_data", {});

  if (error) {
    return NextResponse.json(
      { message: error.message ?? "Reset data gagal." },
      { status: 400 }
    );
  }

  const result = data as { ok?: boolean; message?: string; store?: unknown } | null;

  if (!result?.ok || !result.store) {
    return NextResponse.json(
      { message: result?.message ?? "Reset data gagal." },
      { status: 400 }
    );
  }

  return NextResponse.json({ store: result.store });
}
