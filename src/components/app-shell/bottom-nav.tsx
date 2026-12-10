"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { bottomNav } from "@/components/app-shell/nav-config";
import { useStore } from "@/lib/hooks";
import { isTodayWita } from "@/lib/format";
import { cn } from "cn";

export function BottomNav() {
  const pathname = usePathname();
  const { data } = useStore();

  const activeOrders =
    data?.orders.filter(
      (order) =>
        (order.status === "new" || order.status === "ready") &&
        isTodayWita(order.scheduledAt)
    ).length ?? 0;

  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-cream-strong/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-4 gap-1 px-2 pt-1.5 pb-2">
        {bottomNav.map((item) => {
          const active = pathname.startsWith(item.href);
          const badge = item.href === "/pesanan" ? activeOrders : 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[0.8125rem] font-semibold transition-colors",
                active ? "text-brand-deep" : "text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "relative flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                  active ? "bg-brand-soft" : "bg-transparent"
                )}
              >
                <item.icon size={20} weight={active ? "fill" : "regular"} />
                {badge > 0 ? (
                  <span className="absolute -top-0.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-brick px-1 text-[0.75rem] font-bold text-white">
                    {badge}
                  </span>
                ) : null}
              </span>
              <span className={cn(active && "font-bold")}>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
