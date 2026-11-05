import { NextResponse } from "next/server";
import { createAdminClient } from "@insforge/sdk";
import { createInsForgeServerClient } from "@/lib/insforge/server";

type MyStoreResult = {
  ok?: boolean;
  storeId?: string;
  message?: string;
};

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { message: "Fitur ini hanya tersedia di environment pengembangan." },
      { status: 404 }
    );
  }

  const insforge = await createInsForgeServerClient();
  const { data: storeData, error: storeError } = await insforge.database.rpc(
    "get_my_store",
    {}
  );
  const store = storeData as MyStoreResult | null;

  if (storeError || !store?.ok || !store.storeId) {
    return NextResponse.json(
      {
        message:
          store?.message ?? "Sesi tidak ditemukan. Silakan masuk kembali.",
      },
      { status: 401 }
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_URL;
  const apiKey = process.env.INSFORGE_API_KEY;

  if (!baseUrl || !apiKey) {
    return NextResponse.json(
      { message: "Konfigurasi admin InsForge belum lengkap." },
      { status: 500 }
    );
  }

  // Reset bersifat destruktif dan hanya boleh lewat server development.
  // Fungsi database-nya sudah dicabut dari role authenticated.
  const admin = createAdminClient({ baseUrl, apiKey });
  const { data, error } = await admin.database.rpc("reset_demo_data", {
    p_store_id: store.storeId,
  });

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
