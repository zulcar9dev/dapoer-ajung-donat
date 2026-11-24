import { parseISO } from "date-fns";
import type { OrderStatus, PaymentMethod, PaymentStatus, StockSource } from "./types";

const numberFormatter = new Intl.NumberFormat("id-ID");

const WITA_TIME_ZONE = "Asia/Makassar";
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const witaPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: WITA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const utcPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function isDateOnly(value: Date | string): value is string {
  return typeof value === "string" && DATE_ONLY_PATTERN.test(value);
}

function dateOnlyInstant(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

function zonedParts(value: Date | string) {
  const dateOnly = isDateOnly(value);
  const formatter = dateOnly ? utcPartsFormatter : witaPartsFormatter;
  const date = dateOnly ? dateOnlyInstant(value) : toDate(value);
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

function formatZoned(
  value: Date | string,
  options: Intl.DateTimeFormatOptions
) {
  const dateOnly = isDateOnly(value);
  const date = dateOnly ? dateOnlyInstant(value) : toDate(value);

  return new Intl.DateTimeFormat("id-ID", {
    ...options,
    timeZone: dateOnly ? "UTC" : WITA_TIME_ZONE,
  }).format(date);
}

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
  if (isDateOnly(value)) return value;

  const parts = zonedParts(value);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isTodayWita(value: Date | string) {
  return dayKey(value) === dayKey(new Date());
}

export function isTomorrowWita(value: Date | string) {
  return dayKey(value) === dayKey(new Date(Date.now() + 86_400_000));
}

export function formatDateLong(value: Date | string) {
  return formatZoned(value, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatDateShort(value: Date | string) {
  return formatZoned(value, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateCompact(value: Date | string) {
  return formatZoned(value, { day: "numeric", month: "short" });
}

export function formatWeekdayShort(value: Date | string) {
  return formatZoned(value, { weekday: "short" });
}

export function formatTime(value: Date | string) {
  const parts = zonedParts(value);
  return `${parts.hour}:${parts.minute}`;
}

export function formatDateTime(value: Date | string) {
  return `${formatDateShort(value)} · ${formatTime(value)}`;
}

export function formatDayLabel(value: Date | string) {
  const key = dayKey(value);

  if (key === dayKey(new Date())) return "Hari ini";
  if (key === dayKey(new Date(Date.now() + 86_400_000))) return "Besok";
  if (key === dayKey(new Date(Date.now() - 86_400_000))) return "Kemarin";

  return formatZoned(value, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

export function formatSchedule(value: Date | string) {
  const key = dayKey(value);

  if (key === dayKey(new Date())) return `Hari ini, ${formatTime(value)}`;
  if (key === dayKey(new Date(Date.now() + 86_400_000))) {
    return `Besok, ${formatTime(value)}`;
  }
  if (key === dayKey(new Date(Date.now() - 86_400_000))) {
    return `Kemarin, ${formatTime(value)}`;
  }

  return `${formatDateCompact(value)}, ${formatTime(value)}`;
}

export function greeting(date = new Date()) {
  const hour = Number(zonedParts(date).hour);

  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export function parseWitaDateTime(date: string, time: string) {
  const normalizedTime = time.length === 5 ? `${time}:00` : time;
  return new Date(`${date}T${normalizedTime}+08:00`);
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
