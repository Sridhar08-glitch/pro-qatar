export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "pq_locale";
export const THEME_COOKIE = "pq_theme";

export type Direction = "ltr" | "rtl";
export type Theme = "light" | "dark" | "system";

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "ar";
}
export function normalizeLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
export function dirOf(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}
export function normalizeTheme(value: unknown): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

/** A bilingual value as the API returns it (`{en, ar}`). */
export interface Localized {
  en: string;
  ar: string;
}
/** Picks the text for a locale, falling back to English then to an empty string. */
export function pick(value: Localized | null | undefined, locale: Locale): string {
  if (!value) return "";
  return value[locale] || value.en || "";
}
