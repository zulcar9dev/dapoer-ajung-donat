"use client";

import { WifiSlash } from "@phosphor-icons/react";
import { useOfflineMode } from "@/lib/hooks";

export function OfflineBanner() {
  const offline = useOfflineMode();

  if (!offline) return null;

  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-3 rounded-xl border border-brick/20 bg-brick-soft px-4 py-3 text-brick"
    >
      <WifiSlash size={18} weight="bold" className="mt-0.5 shrink-0" />
      <div className="text-xs leading-relaxed">
        <p className="font-bold">Kamu sedang offline</p>
        <p className="mt-0.5 opacity-80">
          Aplikasi ini butuh internet. Perubahan tidak akan tersimpan sampai koneksi
          kembali.
        </p>
      </div>
    </div>
  );
}
