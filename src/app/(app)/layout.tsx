import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/app-shell/app-shell";
import { createInsForgeServerClient } from "@/lib/insforge/server";
import type { Session } from "@/lib/types";

// Semua halaman di grup ini butuh sesi dari cookie, jadi tidak bisa diprerender.
export const instant = false;

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Baca sesi selalu di request time; token diverifikasi terhadap waktu sekarang.
  await connection();

  const insforge = await createInsForgeServerClient();
  const { data: authData, error: authError } = await insforge.auth.getCurrentUser();
  const user = authData?.user;

  if (authError || !user) redirect("/masuk");

  const { data: storeData, error: storeError } = await insforge.database.rpc(
    "get_my_store",
    {}
  );

  const store = storeData as
    | { ok?: boolean; storeName?: string }
    | null;

  if (storeError || !store?.ok || !store.storeName) redirect("/masuk");

  const session: Session = {
    email: user.email,
    name: user.profile?.name ?? user.email.split("@")[0],
    storeName: store.storeName,
  };

  return <AppShell session={session}>{children}</AppShell>;
}
