import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { resetDemoData, runRpc } from "@/server/rpc";

type MyStore = {
  ok?: boolean;
  storeId?: string;
  storeName?: string;
  message?: string;
};

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { message: "Fitur ini hanya tersedia di environment pengembangan." },
      { status: 404 }
    );
  }

  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json(
      { message: "Sesi tidak ditemukan. Silakan masuk kembali." },
      { status: 401 }
    );
  }

  // Store id ditentukan dari keanggotaan pengguna, bukan dari klien.
  const store = (await runRpc(userId, "get_my_store", {})) as MyStore | null;

  if (!store?.ok || !store.storeId) {
    return NextResponse.json(
      { message: store?.message ?? "Toko tidak ditemukan." },
      { status: 401 }
    );
  }

  const result = (await resetDemoData(userId, store.storeId)) as
    | { ok?: boolean; store?: unknown; message?: string }
    | null;

  if (!result?.ok || !result.store) {
    return NextResponse.json(
      { message: result?.message ?? "Reset data gagal." },
      { status: 400 }
    );
  }

  return NextResponse.json({ store: result.store });
}
