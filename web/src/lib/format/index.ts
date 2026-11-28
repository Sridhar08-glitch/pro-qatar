import type { Locale, Localized } from "@/lib/i18n/config";
import { pick } from "@/lib/i18n/config";

/** Intl locale tags. Arabic uses Arabic-Indic digits like the design reference; change ARABIC_NUMBERING to "latn" for Western digits. */
export const ARABIC_NUMBERING: "arab" | "latn" = "arab";
export function intlLocale(locale: Locale): string {
  return locale === "ar" ? `ar-QA-u-nu-${ARABIC_NUMBERING}` : "en-GB";
}

export const CURRENCY = "QAR";
const MINOR = 100;

export function formatNumber(n: number, locale: Locale, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlLocale(locale), opts).format(n);
}

/** Money from integer minor units (dirhams): 150000 -> "QAR 1,500". Decimals only when needed. */
export function formatMoney(amountMinor: number, locale: Locale, opts: { showZeroDecimals?: boolean } = {}): string {
  const major = amountMinor / MINOR;
  const hasDecimals = amountMinor % MINOR !== 0;
  const digits = hasDecimals || opts.showZeroDecimals ? 2 : 0;
  const n = formatNumber(major, locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return locale === "ar" ? `${n} ر.ق` : `${CURRENCY} ${n}`;
}

export function majorToMinor(major: number): number {
  return Math.round(major * MINOR);
}

export type DateStyle = "short" | "long" | "dayMonth" | "monthYear" | "weekdayLong";
const DATE_OPTS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { day: "numeric", month: "short", year: "numeric" },
  long: { day: "numeric", month: "long", year: "numeric" },
  dayMonth: { day: "numeric", month: "short" },
  monthYear: { month: "long", year: "numeric" },
  weekdayLong: { weekday: "long", day: "numeric", month: "long" },
};

/** Parses an ISO date (YYYY-MM-DD or full ISO) in Asia/Qatar terms without timezone drift. */
export function parseIsoDate(iso: string): Date {
  const day = iso.length === 10 ? `${iso}T00:00:00` : iso;
  return new Date(day);
}

export function formatDate(iso: string | null | undefined, locale: Locale, style: DateStyle = "short"): string {
  if (!iso) return "";
  const d = parseIsoDate(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(intlLocale(locale), { ...DATE_OPTS[style], timeZone: iso.length === 10 ? undefined : "Asia/Qatar" }).format(d);
}

export function formatTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Qatar" }).format(new Date(iso));
}

const DAY_MS = 86_400_000;
export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}
/** Whole days from `today` to `iso` (negative when past). */
export function daysLeft(iso: string, today: Date = new Date()): number {
  const t = parseIsoDate(toIsoDate(today)).getTime();
  return Math.round((parseIsoDate(iso).getTime() - t) / DAY_MS);
}

export function formatRelativeDays(days: number, locale: Locale): string {
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  return rtf.format(days, "day");
}

/** Qatar numbers: +974 5512 0001. Other numbers are returned grouped as typed. */
export function formatPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  const m = /^\+?974(\d{4})(\d{4})$/.exec(digits);
  if (m) return `+974 ${m[1]} ${m[2]}`;
  const local = /^(\d{4})(\d{4})$/.exec(digits);
  if (local) return `+974 ${local[1]} ${local[2]}`;
  return raw;
}
export function isValidQatarPhone(raw: string): boolean {
  return /^\+?974[3-7]\d{7}$/.test(raw.replace(/[\s-]/g, "")) || /^[3-7]\d{7}$/.test(raw.replace(/[\s-]/g, ""));
}

/** QID masking: keeps the first four and last two digits ("2840•••••12"). */
export function maskQid(qid: string): string {
  const d = qid.replace(/\s/g, "");
  if (d.length < 8) return "•".repeat(d.length);
  return `${d.slice(0, 4)}${"•".repeat(d.length - 6)}${d.slice(-2)}`;
}
export function isValidQid(qid: string): boolean {
  return /^\d{11}$/.test(qid.replace(/\s/g, ""));
}

export function formatFileSize(bytes: number, locale: Locale = "en"): string {
  if (bytes < 1024) return `${formatNumber(bytes, locale)} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(Math.round(bytes / 102.4) / 10, locale)} KB`;
  return `${formatNumber(Math.round(bytes / 104857.6) / 10, locale)} MB`;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1] ?? "") : "";
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

/** Stable 0..359 hue from a string, for avatars. */
export function hueOf(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

export { pick };
export type { Localized };
