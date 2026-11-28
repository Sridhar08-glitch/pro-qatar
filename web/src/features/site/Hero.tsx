"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { RADAR_THRESHOLDS } from "@/config/constants";
import type { CataloguePayload } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";
import { formatNumber } from "@/lib/format";
import { useSiteCatalogue } from "./hooks";
import { authorityCounts } from "./lib";
import { Arrow, Steps, WhatsAppButton } from "./parts";

const RADAR_TONE = { 90: "info", 60: "info", 30: "warn", 7: "bad" } as const;

/** Section 1: hero. Numbers come from the catalogue; the visual shows the real stages of the most requested service and the real alert windows. */
export function Hero({ initial }: { initial: CataloguePayload | null }) {
  const t = useTranslations("site.hero");
  const locale = useLocale() as Locale;
  const { catalogue } = useSiteCatalogue(initial);
  const N = (n: number) => formatNumber(n, locale);
  const active = (catalogue?.services ?? []).filter((s) => s.active);
  const sample = active.find((s) => s.popular) ?? active[0];
  const stages = sample ? (catalogue?.flows.find((f) => f.key === sample.flow)?.stages ?? []) : [];
  const auths = authorityCounts(catalogue ?? { services: [] } as unknown as CataloguePayload).slice(0, 9);
  const authName = (code: string) => {
    const a = catalogue?.authorities.find((x) => x.code === code);
    return a ? pick({ en: a.en, ar: a.ar }, locale) : "";
  };
  const stats: [number | undefined, string][] = [
    [catalogue ? active.length : undefined, t("statServices")],
    [catalogue?.categories.length, t("statCategories")],
    [catalogue?.bundles.filter((b) => b.active).length, t("statPacks")],
    [catalogue ? new Set(active.map((s) => s.authority.code)).size : undefined, t("statAuthorities")],
  ];
  return (
    <section className="hero" id="top" aria-labelledby="hero-h">
      <svg className="hero-lattice" aria-hidden="true" focusable="false">
        <defs>
          <pattern id="lat" width="64" height="64" patternUnits="userSpaceOnUse">
            <path d="M32 0 64 32 32 64 0 32Z" fill="none" stroke="#c9a24b" strokeWidth="1" opacity=".5" />
            <path d="M32 13 51 32 32 51 13 32Z" fill="none" stroke="#c9a24b" strokeWidth=".8" opacity=".3" />
            <circle cx="32" cy="32" r="1.8" fill="#e5cf93" opacity=".7" />
          </pattern>
          <radialGradient id="latf" cx="75%" cy="35%" r="75%">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          <mask id="latm">
            <rect width="100%" height="100%" fill="url(#latf)" />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="url(#lat)" mask="url(#latm)" />
      </svg>
      <div className="wrap hero-grid">
        <div className="hero-copy rv">
          <p className="pill">
            <span className="dot" />
            {t("pill")}
          </p>
          <h1 className="display hero-h" id="hero-h">
            {t.rich("h1", { em: (c) => <em>{c}</em> })}
          </h1>
          <p className="lead">{catalogue ? t("lead", { n: N(active.length) }) : t("leadPlain")}</p>
          <div className="paths">
            <Link className="path" href="/services?aud=company">
              <span className="path-ic">
                <Icon name="building" size={22} />
              </span>
              <span className="path-tx">
                <b>{t("forCompanies")}</b>
                <small>{t("forCompaniesD")}</small>
              </span>
              <Arrow />
            </Link>
            <Link className="path" href="/services?aud=individual">
              <span className="path-ic">
                <Icon name="user" size={22} />
              </span>
              <span className="path-tx">
                <b>{t("forIndividuals")}</b>
                <small>{t("forIndividualsD")}</small>
              </span>
              <Arrow />
            </Link>
          </div>
          <div className="hero-meta">
            <WhatsAppButton />
            <Link className="link-arrow" href="/track">
              {t("trackLink")}
              <Arrow />
            </Link>
          </div>
          {stats.some(([n]) => n !== undefined) ? (
            <ul className="hero-stats">
              {stats.map(([n, label]) =>
                n === undefined ? null : (
                  <li key={label}>
                    <b className="num">{N(n)}</b>
                    <span>{label}</span>
                  </li>
                ),
              )}
            </ul>
          ) : null}
        </div>
        <div className="hero-visual rv" aria-hidden="true">
          <div className="win hero-win">
            <div className="win-bar">
              <i />
              <i />
              <i />
              <span>ProQatar</span>
            </div>
            <div className="win-body">
              {sample && stages.length ? (
                <div className="m-card">
                  <div className="row between">
                    <b>{pick(sample.name, locale)}</b>
                  </div>
                  <small className="muted">{t("visualStages")}</small>
                  <Steps labels={stages.map((s) => pick(s.label, locale))} now={0} mini />
                </div>
              ) : null}
              <div className="m-card">
                <div className="row between">
                  <b>{t("radarTitle")}</b>
                  <small className="muted">{t("radarSub")}</small>
                </div>
                {RADAR_THRESHOLDS.map((d) => (
                  <div className="m-row" key={d}>
                    <span className={`dot ${RADAR_TONE[d]}`} />
                    <span className="grow">
                      <b>{t("radarWindow", { n: N(d) })}</b>
                    </span>
                    <span className={`chip ${RADAR_TONE[d]}`}>{t(`radarStep${d}`)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      {auths.length ? (
        <div className="wrap">
          <div className="trust-strip">
            <span className="ts-label">{t("trustLabel")}</span>
            <ul className="auth-chips">
              {auths.map(([code]) => (
                <li key={code} title={authName(code)}>
                  <b>{code}</b>
                  <span>{authName(code)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}
