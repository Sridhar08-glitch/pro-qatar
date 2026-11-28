"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icons";
import { RADAR_THRESHOLDS } from "@/config/constants";
import type { CataloguePayload } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { useModules, useServiceDetail, useSiteCatalogue } from "./hooks";
import { Arrow, SecHead, Steps } from "./parts";

/** Which apps use each module (company, personal, staff, website). Static product knowledge, not data. */
const MODULE_APPS: Record<string, string> = { catalogue: "cps", workflow: "cps", vault: "cps", employees: "cs", radar: "cps", finance: "cps", comms: "cps", team: "cs", reports: "cs", partners: "sw" };

/** Section 8: the platform modules (GET /catalogue/modules/). */
export function PlatformSection() {
  const t = useTranslations("site.platform");
  const locale = useLocale() as Locale;
  const { data } = useModules();
  const apps: Record<string, string> = { c: t("appCompany"), p: t("appPersonal"), s: t("appStaff"), w: t("appWebsite") };
  const mods = data ?? [];
  return (
    <div className="wrap">
      <SecHead eyebrow={t("eyebrow")} title={t("title")} lead={t("lead", { n: mods.length || 10 })} />
      <ul className="mod-grid">
        {mods.map((m, i) => (
          <li className="mod rv" key={m.id}>
            <span className="mod-n num">{String(i + 1).padStart(2, "0")}</span>
            <span className="mod-ic">
              <Icon name={m.icon} size={22} />
            </span>
            <h3>{pick(m.name, locale)}</h3>
            <p>{pick(m.text, locale)}</p>
            <span className="mod-apps">
              {(MODULE_APPS[m.id] ?? "").split("").map((k) => (
                <i key={k}>{apps[k]}</i>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="center-row rv">
        <Link className="btn gold lg" href="/login">
          {t("open")}
          <Arrow />
        </Link>
      </div>
    </div>
  );
}

const RADAR_TONE = { 90: "info", 60: "info", 30: "warn", 7: "bad" } as const;

/** Section 9: the Expiry Radar and the compliance score, explained (no sample people, dates or scores). */
export function RadarSection() {
  const t = useTranslations("site.radar");
  const locale = useLocale() as Locale;
  const N = (n: number) => formatNumber(n, locale);
  return (
    <div className="wrap">
      <SecHead eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      <div className="rad-grid">
        <div className="rv">
          <ol className="alerts">
            {RADAR_THRESHOLDS.map((d) => (
              <li key={d} className={RADAR_TONE[d]}>
                <b className="num">{N(d)}</b>
                <span>
                  {t("daysBefore")}
                  <small>{t(`step${d}`)}</small>
                </span>
              </li>
            ))}
          </ol>
          <div className="chan">
            <span>
              <Icon name="bell" size={16} />
              {t("channelApp")}
            </span>
            <span>
              <Icon name="mail" size={16} />
              {t("channelEmail")}
            </span>
            <span>
              <Icon name="whatsapp" size={16} />
              WhatsApp
            </span>
            <span>
              <Icon name="phone" size={16} />
              SMS
            </span>
          </div>
          <p className="muted small">{t("channelNote")}</p>
          <ul className="ticks">
            {(["tick1", "tick2", "tick3", "tick4"] as const).map((k) => (
              <li key={k}>
                <Icon name="check-circle" size={18} />
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rad-card card raised rv">
          <div className="row between">
            <h3>{t("tracksTitle")}</h3>
          </div>
          <ul className="rad-list">
            {(["qid", "passport", "health", "permit", "cr", "licence", "card", "chamber", "lease"] as const).map((k) => (
              <li key={k}>
                <span className="dot info" />
                <span className="grow">
                  <b>{t(`doc.${k}`)}</b>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="comp-card card raised rv">
          <div className="row between">
            <h3>{t("scoreTitle")}</h3>
          </div>
          <p className="muted">{t("scoreText")}</p>
          <h4>{t("fixTitle")}</h4>
          <p className="muted small">{t("fixText")}</p>
          <Link className="btn soft sm" href="/login">
            {t("signIn")}
          </Link>
        </div>
      </div>
    </div>
  );
}

const TOUR_NAV: Record<"company" | "personal", { icon: IconName; key: string }[]> = {
  company: [
    { icon: "home", key: "overview" },
    { icon: "file", key: "requests" },
    { icon: "users", key: "employees" },
    { icon: "lock", key: "documents" },
    { icon: "calendar", key: "renewals" },
    { icon: "wallet", key: "billing" },
    { icon: "chat", key: "messages" },
    { icon: "chart", key: "reports" },
  ],
  personal: [
    { icon: "home", key: "home" },
    { icon: "file", key: "applications" },
    { icon: "plus", key: "apply" },
    { icon: "id", key: "documents" },
    { icon: "users", key: "family" },
    { icon: "receipt", key: "payments" },
    { icon: "chat", key: "messages" },
  ],
};

/** Section 10: product tour. Company and personal apps are described; the tracker tab shows the REAL stages and documents of a service. */
export function TourSection({ initial }: { initial: CataloguePayload | null }) {
  const t = useTranslations("site.tour");
  const locale = useLocale() as Locale;
  const { catalogue } = useSiteCatalogue(initial);
  const [tab, setTab] = useState<"company" | "personal" | "tracker">("company");
  const picks = (["work-visa", "hc-new", "rp-renew"] as const).filter((id) => catalogue?.services.some((s) => s.id === id));
  const [svc, setSvc] = useState<string | null>(null);
  const svcId = svc ?? picks[0] ?? null;
  const { data } = useServiceDetail(tab === "tracker" ? svcId : null);
  const caps = { company: ["/company/overview", "company"], personal: ["/me/home", "personal"], tracker: ["/track", "tracker"] } as const;
  return (
    <div className="wrap">
      <SecHead center eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      <div className="tour rv">
        <div className="center-row">
          <div className="tabs" role="tablist" aria-label={t("title")}>
            {(["company", "personal", "tracker"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                {t(`tab.${k}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="tour-stage" role="tabpanel">
          {tab === "tracker" ? (
            <div className="trk-mock card raised">
              <div className="trk-pick" role="group" aria-label={t("service")}>
                {picks.map((id) => (
                  <button key={id} type="button" className="chip-btn" aria-pressed={id === svcId} onClick={() => setSvc(id)}>
                    {pick(catalogue?.services.find((s) => s.id === id)?.name, locale)}
                  </button>
                ))}
              </div>
              {data ? (
                <div className="trk-cols">
                  <div>
                    <h3>{pick(data.name, locale)}</h3>
                    <ol className="vsteps">
                      {data.stages.map((s) => (
                        <li key={s.n}>
                          <i>{s.n}</i>
                          <span>
                            <b>{pick(s.label, locale)}</b>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="stack">
                    <div className="m-card">
                      <b>{t("docsFor")}</b>
                      {data.documents.length ? (
                        data.documents.slice(0, 6).map((d) => (
                          <div className="m-row" key={d.id}>
                            <span className="tick ok">
                              <Icon name="file" size={12} />
                            </span>
                            <span className="grow">{pick(d.name, locale)}</span>
                            <span className={`chip ${d.required ? "info" : ""} plain`}>{d.required ? t("required") : t("optional")}</span>
                          </div>
                        ))
                      ) : (
                        <p className="muted small">{t("docsTbc")}</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="muted">{t("loading")}</p>
              )}
            </div>
          ) : (
            <div className="win tour-win">
              <div className="win-bar">
                <i />
                <i />
                <i />
                <span>{t(`tab.${tab}`)}</span>
              </div>
              <div className="tw-body">
                <aside className="tw-side">
                  {TOUR_NAV[tab].map((n, i) => (
                    <span key={n.key} className={i === 0 ? "on" : ""}>
                      <Icon name={n.icon} size={16} />
                      <em>{t(`nav.${tab}.${n.key}`)}</em>
                    </span>
                  ))}
                </aside>
                <div className="tw-main">
                  <div className="tw-cols">
                    {([1, 2, 3, 4] as const).map((n) => (
                      <div className="m-card" key={n}>
                        <b>{t(`${tab}.c${n}.t`)}</b>
                        <p className="muted small">{t(`${tab}.c${n}.d`)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="tour-cap">
          <div>
            <b>{t(`cap.${tab}.t`)}</b>
            <p>{t(`cap.${tab}.d`)}</p>
          </div>
          <Link className="btn soft" href={caps[tab][0]}>
            {t(`open.${tab}`)}
            <Arrow />
          </Link>
        </div>
      </div>
    </div>
  );
}

const HOW: { icon: IconName; key: string }[] = [
  { icon: "search", key: "choose" },
  { icon: "upload", key: "share" },
  { icon: "shield", key: "submit" },
  { icon: "truck", key: "track" },
];

/** Section 11: how it works. */
export function HowSection() {
  const t = useTranslations("site.how");
  const locale = useLocale() as Locale;
  return (
    <div className="wrap">
      <SecHead center eyebrow={t("eyebrow")} title={t("title")} />
      <ol className="how-grid">
        {HOW.map((s, i) => (
          <li className="rv" key={s.key}>
            <span className="how-n" aria-hidden="true">
              {formatNumber(i + 1, locale)}
            </span>
            <span className="how-ic">
              <Icon name={s.icon} size={24} />
            </span>
            <h3>{t(`${s.key}.t`)}</h3>
            <p>{t(`${s.key}.d`)}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export { Steps };
