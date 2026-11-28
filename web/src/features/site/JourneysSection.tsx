"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { CataloguePayload } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { useSiteCatalogue } from "./hooks";
import { Arrow, AuthChip, OurFeeText, SecHead } from "./parts";
import { useQuote } from "./quote";

const KNOWN = {
  company: ["start", "operate", "renew", "grow", "close"],
  employee: ["recruit", "arrive", "renew", "move", "exit"],
} as const;

/** Section 6: lifecycle journeys (GET /catalogue/lifecycles/). Pick a stage to see the services that usually come next. */
export function JourneysSection({ initial, standalone }: { initial: CataloguePayload | null; standalone?: boolean }) {
  const t = useTranslations("site.journeys");
  const ts = useTranslations("site.svc");
  const locale = useLocale() as Locale;
  const quote = useQuote();
  const { catalogue } = useSiteCatalogue(initial);
  const [kind, setKind] = useState<"company" | "employee">("company");
  const [step, setStep] = useState(0);
  const N = (n: number) => formatNumber(n, locale);
  const stages = catalogue?.lifecycles[kind] ?? [];
  const idx = Math.min(step, Math.max(0, stages.length - 1));
  const st = stages[idx];
  const known = (KNOWN[kind] as readonly string[]).includes(st?.id ?? "");
  const items = (st?.services ?? []).map((id) => catalogue?.services.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s && s.active);
  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      {!catalogue ? (
        <p className="muted">{t("loading")}</p>
      ) : stages.length === 0 ? (
        <div className="empty big">
          <Icon name="flag" size={34} />
          <b>{t("noneTitle")}</b>
        </div>
      ) : (
        <>
          <div className="center-row rv">
            <div className="seg lg" role="group" aria-label={t("journey")}>
              <button type="button" aria-pressed={kind === "company"} onClick={() => { setKind("company"); setStep(0); }}>
                <Icon name="building" size={16} />
                {t("company")}
              </button>
              <button type="button" aria-pressed={kind === "employee"} onClick={() => { setKind("employee"); setStep(0); }}>
                <Icon name="user" size={16} />
                {t("employee")}
              </button>
            </div>
          </div>
          <ol className="jr-rail rv">
            {stages.map((s, i) => (
              <li key={s.id} className={i < idx ? "past" : i === idx ? "now" : ""}>
                <button type="button" aria-pressed={i === idx} onClick={() => setStep(i)}>
                  <i>{N(i + 1)}</i>
                  <b>{pick(s.name, locale)}</b>
                  <small>{t("serviceCount", { count: s.services.length })}</small>
                </button>
              </li>
            ))}
          </ol>
          {st ? (
            <div className="jr-panel card rv" role="region" aria-label={pick(st.name, locale)}>
              <div className="jr-head">
                <div>
                  <span className="eyebrow">{t("stepOf", { n: N(idx + 1), total: N(stages.length) })}</span>
                  <h3>{pick(st.name, locale)}</h3>
                  {known ? <p className="muted">{t(`desc.${kind}.${st.id}`)}</p> : null}
                </div>
                <div className="row wrap">
                  <button className="btn ghost sm" type="button" disabled={idx === 0} onClick={() => setStep(Math.max(0, idx - 1))}>
                    <span className="flipx">
                      <Arrow />
                    </span>
                    {t("back")}
                  </button>
                  <button className="btn primary sm" type="button" disabled={idx >= stages.length - 1} onClick={() => setStep(Math.min(stages.length - 1, idx + 1))}>
                    {t("next")}
                    <Arrow />
                  </button>
                </div>
              </div>
              <ul className="jr-items">
                {items.map((s, i) => {
                  const on = quote.hasService(s.id);
                  return (
                    <li className="jr-item" key={s.id}>
                      <span className="jr-n">{i === 0 ? t("startHere") : N(i + 1)}</span>
                      <b>{pick(s.name, locale)}</b>
                      <small>
                        <AuthChip code={s.authority.code} />
                        <span className="num">
                          <OurFeeText service={s} from />
                        </span>
                      </small>
                      <span className="row">
                        <button className={`btn ghost sm${on ? " on" : ""}`} type="button" aria-pressed={on} onClick={() => quote.toggleService(s.id)}>
                          <Icon name={on ? "check" : "plus"} size={14} />
                          {on ? ts("added") : t("add")}
                        </button>
                        <Link className="btn soft sm" href={`/services/${encodeURIComponent(s.id)}`}>
                          {ts("details")}
                        </Link>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
