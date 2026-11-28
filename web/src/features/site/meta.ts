import "server-only";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { siteOrigin } from "./server";

type PageKey = "home" | "services" | "packs" | "journeys" | "estimator" | "track" | "updates" | "pricing" | "trust" | "partners" | "faq" | "contact";

/** Title, description, canonical URL and Open Graph / Twitter tags for a public page. The description comes from `site.meta.<key>`. */
export async function pageMetadata(key: PageKey, path: string, over: { title?: string; description?: string } = {}): Promise<Metadata> {
  const t = await getTranslations();
  const locale = await getLocale();
  const title = over.title ?? (key === "home" ? t("site.meta.homeTitle") : t(`routes.site.${key}`));
  const description = over.description ?? t(`site.meta.${key}`);
  const url = `${siteOrigin()}${path}`;
  return {
    title: key === "home" && !over.title ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "ProQatar", title, description, locale: locale === "ar" ? "ar_QA" : "en_QA" },
    twitter: { card: "summary", title, description },
  };
}

/** JSON-LD payload safe to embed in a script tag (no closing script sequences). */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
