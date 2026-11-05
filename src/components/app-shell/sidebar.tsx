"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SignOut } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Logo, Wordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { manageNav, primaryNav } from "@/components/app-shell/nav-config";
import { clearSession } from "@/lib/auth";
import { setSimulatedOffline } from "@/lib/api";
import { isToday } from "date-fns";
import { useStore } from "@/lib/hooks";
import { initials } from "@/lib/format";
import type { Session } from "@/lib/types";
import { cn } from "cn";

export function Sidebar({ session }: { session: Session }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data } = useStore();

  const activeOrders =
    data?.orders.filter(
      (order) =>
        (order.status === "new" || order.status === "ready") &&
        isToday(new Date(order.scheduledAt))
    ).length ?? 0;

  const lowStock =
    data?.products.filter(
      (product) =>
        product.type === "single" && (data.stocks[product.id] ?? 0) <= 8
    ).length ?? 0;

  const handleLogout = () => {
    clearSession();
    setSimulatedOffline(false);
    toast.success("Kamu sudah keluar.");
    router.replace("/masuk");
    router.refresh();
  };

  const renderLink = (item: (typeof primaryNav)[number]) => {
    const active = pathname.startsWith(item.href);
    const badge =
      item.href === "/pesanan" ? activeOrders : item.href === "/stok" ? lowStock : 0;

    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
          active
            ? "bg-cream text-brand-deep shadow-soft"
            : "text-cream/75 hover:bg-cream/10 hover:text-cream"
        )}
      >
        <item.icon
          size={19}
          weight={active ? "fill" : "regular"}
          className="shrink-0"
        />
        <span className="flex-1">{item.label}</span>
        {badge > 0 ? (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[0.62rem] font-bold tabular-nums",
              active
                ? "bg-brand-deep/10 text-brand-deep"
                : "bg-cream/15 text-cream"
            )}
          >
            {badge}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col bg-brand-deep text-cream md:flex lg:w-[272px]">
      <div className="flex items-center gap-3 px-5 pt-6 pb-5">
        <Logo size={44} />
        <Wordmark className="text-cream" subtitleClassName="text-cream/60" />
      </div>

      <div className="mx-4 mb-5 rounded-xl bg-cream/10 px-3.5 py-3 ring-1 ring-cream/10">
        <p className="text-[0.6rem] font-bold tracking-[0.18em] text-cream/55 uppercase">
          Toko aktif
        </p>
        <p className="mt-1 text-sm font-bold text-cream">{session.storeName}</p>
        <p className="mt-0.5 text-[0.68rem] text-cream/60">
          Data demo di perangkat ini
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pb-2 text-[0.6rem] font-bold tracking-[0.18em] text-cream/40 uppercase">
          Utama
        </p>
        <div className="flex flex-col gap-1">{primaryNav.map(renderLink)}</div>

        <p className="mt-6 px-3 pb-2 text-[0.6rem] font-bold tracking-[0.18em] text-cream/40 uppercase">
          Kelola
        </p>
        <div className="flex flex-col gap-1">{manageNav.map(renderLink)}</div>
      </nav>

      <div className="border-t border-cream/10 p-3">
        <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold text-xs font-extrabold text-cocoa">
            {initials(session.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-cream">{session.name}</p>
            <p className="truncate text-[0.66rem] text-cream/55">Pemilik toko</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleLogout}
            title="Keluar"
            className="text-cream/70 hover:bg-cream/10 hover:text-cream"
          >
            <SignOut size={17} />
            <span className="sr-only">Keluar</span>
          </Button>
        </div>
      </div>
    </aside>
  );
}
