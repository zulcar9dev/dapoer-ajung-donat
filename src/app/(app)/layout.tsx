import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell/app-shell";
import { SESSION_COOKIE } from "@/lib/auth";
import type { Session } from "@/lib/types";

// Semua halaman di grup ini butuh sesi dari cookie, jadi tidak bisa diprerender.
export const instant = false;

function parseSession(value?: string): Session | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Session;
    if (!parsed?.email || !parsed?.name) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const session = parseSession(cookieStore.get(SESSION_COOKIE)?.value);

  if (!session) redirect("/masuk");

  return <AppShell session={session}>{children}</AppShell>;
}
