"use client";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { CataloguePayload } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { useSiteCatalogue } from "./hooks";
import { FAQ_KEYS } from "./faqKeys";
import { SecHead } from "./parts";


/** Section 15: FAQ. Answers describe the product as it works; counts come from the catalogue. */
export function FaqSection({ initial, standalone }: { initial: CataloguePayload | null; standalone?: boolean }) {
  const t = useTranslations("site.faq");
  const locale = useLocale() as Locale;
  const { catalogue } = useSiteCatalogue(initial);
  const n = catalogue ? formatNumber(catalogue.services.filter((s) => s.active).length, locale) : "";
  return (
    <div className="wrap faq-grid">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} />
      <div className="faq rv">
        {FAQ_KEYS.map((k, i) => (
          <details key={k} open={i === 0}>
            <summary>
              {t(`${k}.q`)}
              <span className="fq-i">
                <Icon name="plus" size={18} />
              </span>
            </summary>
            <p>{k === "missing" ? (catalogue ? t("missing.aCount", { n }) : t("missing.a")) : t(`${k}.a`)}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
