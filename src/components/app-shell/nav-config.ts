import {
  CashRegister,
  ChartLineUp,
  ClipboardText,
  CookingPot,
  Cake,
  List,
  Package,
  Receipt,
  SquaresFour,
} from "@phosphor-icons/react";

export const primaryNav = [
  { href: "/ringkasan", label: "Ringkasan", icon: SquaresFour },
  { href: "/penjualan", label: "Penjualan", icon: CashRegister },
  { href: "/pesanan", label: "Pesanan", icon: ClipboardText },
];

export const manageNav = [
  { href: "/stok", label: "Stok", icon: Package },
  { href: "/produk", label: "Produk", icon: Cake },
  { href: "/dapur", label: "Dapur", icon: CookingPot },
  { href: "/biaya", label: "Biaya", icon: Receipt },
  { href: "/laporan", label: "Laporan", icon: ChartLineUp },
];

export const bottomNav = [
  { href: "/ringkasan", label: "Ringkasan", icon: SquaresFour },
  { href: "/penjualan", label: "Jual", icon: CashRegister },
  { href: "/pesanan", label: "Pesanan", icon: ClipboardText },
  { href: "/lainnya", label: "Lainnya", icon: List },
];
