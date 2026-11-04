import Link from "next/link";
import { Logo, Wordmark } from "@/components/brand/logo";
import { initials } from "@/lib/format";
import type { Session } from "@/lib/types";

export function MobileHeader({ session }: { session: Session }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-cream/90 backdrop-blur-md md:hidden">
      <div className="flex items-center justify-between px-4 py-2.5">
        <Link href="/ringkasan" className="flex items-center gap-2.5">
          <Logo size={34} />
          <Wordmark />
        </Link>
        <Link
          href="/lainnya"
          aria-label="Buka menu lainnya"
          className="flex size-9 items-center justify-center rounded-full bg-brand-soft text-xs font-extrabold text-brand-deep ring-1 ring-brand/15"
        >
          {initials(session.name)}
        </Link>
      </div>
    </header>
  );
}
