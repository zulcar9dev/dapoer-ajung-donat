"use client";

import { usePathname } from "next/navigation";
import { BottomNav } from "@/components/app-shell/bottom-nav";
import { MobileHeader } from "@/components/app-shell/mobile-header";
import { SessionProvider } from "@/components/app-shell/session-context";
import { Sidebar } from "@/components/app-shell/sidebar";
import { OfflineBanner } from "@/components/shared/offline-banner";
import type { Session } from "@/lib/types";

export function AppShell({
  session,
  children,
}: {
  session: Session;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <SessionProvider session={session}>
      <div className="min-h-dvh">
        <Sidebar session={session} />
        <div className="md:pl-[248px] lg:pl-[272px]">
          <MobileHeader session={session} />
          <main className="mx-auto w-full max-w-[1180px] px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
            <OfflineBanner />
            <div
              key={pathname}
              className="animate-in fade-in-0 duration-300 motion-reduce:animate-none"
            >
              {children}
            </div>
          </main>
        </div>
        <BottomNav />
      </div>
    </SessionProvider>
  );
}
