import {
  format,
  parseISO,
  differenceInCalendarDays,
} from "date-fns";
import { id as localeId } from "date-fns/locale";
import type { OrderStatus, PaymentMethod, PaymentStatus, StockSource } from "./types";

const numberFormatter = new Intl.NumberFormat("id-ID");

const dayKeyFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Makassar",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatNumber(value: number) {
  return numberFormatter.format(Math.round(value));
}

export function formatRupiah(value: number) {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}Rp ${numberFormatter.format(Math.abs(rounded))}`;
}

export function formatCompactRupiah(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} jt`;
  }

  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toLocaleString("id-ID", {
      maximumFractionDigits: 0,
    })} rb`;
  }

  return `${sign}Rp ${numberFormatter.format(abs)}`;
}

export function toDate(value: Date | string) {
  return typeof value === "string" ? parseISO(value) : value;
}

export function dayKey(value: Date | string) {
  const date = toDate(value);
  const parts = dayKeyFormatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isTodayWita(value: Date | string) {
  return dayKey(value) === dayKey(new Date());
}

export function isTomorrowWita(value: Date | string) {
  return dayKey(value) === dayKey(new Date(Date.now() + 86_400_000));
}

export function formatDateLong(value: Date | string) {
  return format(toDate(value), "EEEE, d MMMM yyyy", { locale: localeId });
}

export function formatDateShort(value: Date | string) {
  return format(toDate(value), "d MMM yyyy", { locale: localeId });
}

export function formatDateCompact(value: Date | string) {
  return format(toDate(value), "d MMM", { locale: localeId });
}

export function formatTime(value: Date | string) {
  return format(toDate(value), "HH:mm");
}

export function formatDateTime(value: Date | string) {
  return `${formatDateShort(value)} · ${formatTime(value)}`;
}

export function formatDayLabel(value: Date | string) {
  const key = dayKey(value);

  if (key === dayKey(new Date())) return "Hari ini";
  if (key === dayKey(new Date(Date.now() + 86_400_000))) return "Besok";
  if (key === dayKey(new Date(Date.now() - 86_400_000))) return "Kemarin";

  return format(toDate(value), "EEEE, d MMM", { locale: localeId });
}

export function formatSchedule(value: Date | string) {
  const date = toDate(value);
  const distance = differenceInCalendarDays(date, new Date());

  if (distance === 0) return `Hari ini, ${formatTime(date)}`;
  if (distance === 1) return `Besok, ${formatTime(date)}`;
  if (distance === -1) return `Kemarin, ${formatTime(date)}`;

  return `${format(date, "d MMM", { locale: localeId })}, ${formatTime(date)}`;
}

export function greeting(date = new Date()) {
  const hour = date.getHours();

  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  cash: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
};

export const orderStatusLabel: Record<OrderStatus, string> = {
  new: "Baru",
  ready: "Siap",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  unpaid: "Belum dibayar",
  partial: "Dibayar sebagian",
  paid: "Lunas",
};

export const stockSourceLabel: Record<StockSource, string> = {
  opening: "Stok awal",
  sale: "Penjualan",
  "sale-cancel": "Pembatalan penjualan",
  order: "Pesanan baru",
  "order-edit": "Perubahan pesanan",
  "order-cancel": "Pembatalan pesanan",
  manual: "Penyesuaian manual",
};

export function relativeTime(value: Date | string) {
  const date = toDate(value);
  const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);

  if (diffMinutes < 1) return "Baru saja";
  if (diffMinutes < 60) return `${diffMinutes} menit lalu`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;

  const diffDays = Math.round(diffHours / 24);
  if (diffDays === 1) return "Kemarin";
  if (diffDays < 7) return `${diffDays} hari lalu`;

  return formatDateShort(date);
}
