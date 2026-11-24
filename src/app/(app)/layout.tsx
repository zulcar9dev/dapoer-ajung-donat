import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/app-shell/app-shell";
import { auth } from "@/auth";
import { runRpc } from "@/server/rpc";
import type { Session } from "@/lib/types";

// Semua halaman di grup ini butuh sesi dari cookie, jadi tidak bisa diprerender.
export const instant = false;

type MyStore = {
  ok?: boolean;
  storeName?: string;
};

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Baca sesi selalu di request time.
  await connection();

  const authSession = await auth();
  const user = authSession?.user;

  if (!user?.id) redirect("/masuk");

  const store = (await runRpc(user.id, "get_my_store", {})) as MyStore | null;

  if (!store?.ok || !store.storeName) redirect("/masuk");

  const session: Session = {
    email: user.email ?? "",
    name: user.name ?? (user.email ?? "").split("@")[0],
    storeName: store.storeName,
  };

  return <AppShell session={session}>{children}</AppShell>;
}
