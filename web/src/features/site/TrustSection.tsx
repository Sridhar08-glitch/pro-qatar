"use client";
import { useLocale, useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icons";
import { formatDate, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { usePolicies } from "./hooks";
import { SecHead } from "./parts";

const ITEMS: { icon: IconName; key: string }[] = [
  { icon: "lock", key: "private" },
  { icon: "users", key: "roles" },
  { icon: "receipt", key: "receipt" },
  { icon: "shield", key: "uploads" },
  { icon: "globe", key: "data" },
  { icon: "eye", key: "signin" },
];
const POLICY_KINDS = ["privacy", "terms", "refund"] as const;

/** Section 13: security and trust. Only statements the product really implements; policies are the versioned texts from GET /public/policies/. */
export function TrustSection({ standalone }: { standalone?: boolean }) {
  const t = useTranslations("site.trust");
  const locale = useLocale() as Locale;
  const { data, isPending } = usePolicies();
  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      <ul className="trust-grid">
        {ITEMS.map((x) => (
          <li className="rv" key={x.key}>
            <span className="mod-ic">
              <Icon name={x.icon} size={22} />
            </span>
            <h3>{t(`${x.key}.t`)}</h3>
            <p>{t(`${x.key}.d`)}</p>
          </li>
        ))}
      </ul>
      <ol className="protect rv">
        {(["upload", "vault", "access", "download"] as const).map((k, i) => (
          <li key={k}>
            <i>{formatNumber(i + 1, locale)}</i>
            <b>{t(`flow.${k}.t`)}</b>
            <small>{t(`flow.${k}.d`)}</small>
          </li>
        ))}
      </ol>
      <section className="tr-policies" aria-labelledby="tr-pol">
        <h2 id="tr-pol" className="h3">
          {t("policies")}
        </h2>
        <div className="faq">
          {POLICY_KINDS.map((k) => {
            const p = data?.[k];
            const ok = p && p.configured !== false && p.title && p.body;
            return (
              <details key={k}>
                <summary>
                  {ok && p?.title ? pick(p.title, locale) : t(`policy.${k}`)}
                  <span className="fq-i">
                    <Icon name="plus" size={18} />
                  </span>
                </summary>
                {ok && p?.body ? (
                  <div>
                    <p className="tiny muted">{[p.version ? t("version", { n: p.version }) : null, p.effective_from ? t("effectiveFrom", { date: formatDate(p.effective_from, locale) }) : null].filter(Boolean).join(" · ")}</p>
                    <p className="tr-body">{pick(p.body, locale)}</p>
                  </div>
                ) : (
                  <p>{isPending ? t("loading") : t("policyMissing")}</p>
                )}
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}
