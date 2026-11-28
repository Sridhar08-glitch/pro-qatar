import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, normalizeLocale } from "./config";

// Locale lives in a cookie (no /en or /ar URL prefix) so the route map stays exactly as specified.
export default getRequestConfig(async () => {
  const store = await cookies();
  const locale = normalizeLocale(store.get(LOCALE_COOKIE)?.value);
  const messages = (await import(`../../../messages/${locale}.json`)).default as Record<string, unknown>;
  return { locale, messages, timeZone: "Asia/Qatar" };
});
