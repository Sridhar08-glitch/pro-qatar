"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon } from "@/components/ui/icons";
import { formatDate, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { AppCard, categoryIcon } from "./AppCard";
import { DocRow, DocSheet, renewalInProgress, useDaysText } from "./DocParts";
import { JourneyBlock } from "./Journey";
import { RadarChart } from "./Radar";
import { useCat, useIndividual, useRadar, useRequestsList, useSlots, useUpdates, todoSlots, isActive } from "./hooks";
import type { RadarItem } from "./api";
import { Banner, Foot, Ico, SkeletonView } from "./ui";

function Ring({ days }: { days: number }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const daysText = useDaysText();
  const R = 42;
  const C = 2 * Math.PI * R;
  const f = Math.max(0.06, 1 - Math.min(Math.max(days, 0), 90) / 90);
  return (
    <div className="ring" role="img" aria-label={daysText(days)}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={R} fill="none" style={{ stroke: "var(--bg-2)" }} strokeWidth={8} />
        <circle cx="50" cy="50" r={R} fill="none" style={{ stroke: "var(--brand)" }} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${(C * f).toFixed(1)} ${C.toFixed(1)}`} />
      </svg>
      <div className="t">
        <b>{formatNumber(Math.max(days, 0), locale)}</b>
        <span>{t("home.daysLeft")}</span>
      </div>
    </div>
  );
}

/** Home: greeting, action-needed and new-updates banners, next renewal, applications, Expiry Radar, quick apply and journey. */
export function Home() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const { user } = useAuth();
  const requests = useRequestsList();
  const slots = useSlots();
  const updates = useUpdates();
  const radar = useRadar();
  const ind = useIndividual();
  const { cat } = useCat();
  const [who, setWho] = useState<"me" | "family" | "all">("me");
  const [open, setOpen] = useState<RadarItem | null>(null);
  const myName = ind.data ? pick(ind.data.name, locale) : (user?.name ?? "");
  const first = (locale === "ar" ? (user?.name_ar ?? user?.name) : user?.name)?.split(" ")[0] ?? "";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t("home.morning") : hour < 18 ? t("home.afternoon") : t("home.evening");
  const todo = todoSlots(slots.data);
  const rejected = todo.filter((s) => s.status === "rejected").length;
  const newUpdates = (updates.data ?? []).filter((u) => !u.read);
  const all = useMemo(() => [...(radar.data ?? [])].sort((a, b) => a.days_left - b.days_left), [radar.data]);
  const shown = all.filter((d) => (who === "all" ? true : who === "me" ? d.family_member_id === null : d.family_member_id !== null));
  const nextItem = all.find((d) => !renewalInProgress(d, requests.data, myName));
  const ready = (requests.data ?? []).find((r) => r.status === "ready");
  const active = (requests.data ?? []).filter(isActive);
  const popular = (cat?.services ?? []).filter((s) => s.pe && s.popular && s.active).slice(0, 6);
  const firstTodo = todo[0];
  const activeRefFor = (d: RadarItem) => (requests.data ?? []).find((r) => r.stage < 6 && r.service?.id === d.renewal_service && (r.subjects[0]?.name ?? myName) === d.owner)?.ref;

  if (requests.isLoading && slots.isLoading && radar.isLoading) return <SkeletonView label={t("common.loading")} />;
  return (
    <>
      <div className="greet">
        <div className="grow">
          <h1>
            {greeting}
            {first ? `, ${first}` : ""}
          </h1>
          <p>{formatDate(new Date().toISOString().slice(0, 10), locale, "weekdayLong")}</p>
        </div>
        <Link className="avatar" style={{ ["--h" as string]: 340 }} href="/me/profile" aria-label={`${(user?.name ?? "?").split(" ").map((w) => w[0]).join("").slice(0, 2)} ${t("nav.profile")}`} data-testid="user-menu">
          {(user?.name ?? "?")
            .split(" ")
            .map((w) => w[0])
            .join("")
            .slice(0, 2)}
        </Link>
      </div>

      {firstTodo ? (
        <Banner
          role="alert"
          icon="alert"
          title={t("home.todoTitle", { count: todo.length })}
          text={`${pick(firstTodo.name, locale)}${firstTodo.due_date ? ` · ${formatDate(firstTodo.due_date, locale)}` : ""}${rejected ? ` · ${t("home.rejectedCount", { count: rejected })}` : ""}`}
          action={
            <Link className="btn sm primary" href="/me/requested-documents">
              {t("req.uploadNow")}
            </Link>
          }
        />
      ) : null}
      {newUpdates.length > 0 ? (
        <Link className="banner info" href="/me/updates" style={{ color: "inherit" }}>
          <span className="ic">
            <Icon name="flag" size={22} />
          </span>
          <div className="grow">
            <b>{t("home.updatesTitle", { count: newUpdates.length })}</b>
            <span>{pick(newUpdates[0]?.title, locale)}</span>
          </div>
          <span className="flip">
            <Icon name="chevron-right" size={20} />
          </span>
        </Link>
      ) : null}
      {ready ? (
        <Link className="banner ok" href={`/me/applications/${ready.ref}`} style={{ color: "inherit" }}>
          <span className="ic">
            <Icon name="truck" size={22} />
          </span>
          <div className="grow">
            <b>{t("home.readyTitle")}</b>
            <span>{pick(ready.service?.name ?? ready.bundle?.name, locale)}</span>
          </div>
          <span className="flip">
            <Icon name="chevron-right" size={20} />
          </span>
        </Link>
      ) : null}

      {nextItem ? (
        <section className="hero" aria-label={t("home.nextRenewal")}>
          <svg className="skyline" viewBox="0 0 400 60" preserveAspectRatio="xMidYMax slice" fill="currentColor" aria-hidden="true">
            <path d="M0 60V44h14V30h6v14h10V36h8v24h12V22l5-12 5 12v38h14V40h10V28h8v32h16V46h8V34h12v26h10V8l3-8 3 8v52h12V38h10v22h16V30h8v30h12V42h14V20h5v-8h2v8h5v40h12V44h12v16h14V36h10v24h14V48h10v12H0Z" />
          </svg>
          <div className="hero-main">
            <Ring days={nextItem.days_left} />
            <div className="grow">
              <div className="eyebrow">{t("home.nextRenewal")}</div>
              <h2>
                {pick(nextItem.name, locale)}
                {nextItem.family_member_id ? ` · ${nextItem.owner.split(" ")[0]}` : ""}
              </h2>
              <p>{t("home.heroText", { date: formatDate(nextItem.expiry_date, locale) })}</p>
            </div>
          </div>
          <div className="hero-actions">
            {nextItem.renewable && nextItem.renewal_service ? (
              <Link className="btn primary" href={`/me/apply?service=${nextItem.renewal_service}${nextItem.family_member_id ? `&for=${nextItem.family_member_id}` : ""}`}>
                {t("docs.renewNow")}{" "}
                <span className="flip">
                  <Icon name="arrow" size={18} />
                </span>
              </Link>
            ) : (
              <Link className="btn primary" href="/me/messages">
                {t("docs.askRenew")}
              </Link>
            )}
            <button type="button" className="btn ghost" onClick={() => setOpen(nextItem)}>
              <Icon name="eye" size={16} /> {t("home.details")}
            </button>
          </div>
        </section>
      ) : !radar.isLoading ? (
        <section className="card pad empty" aria-label={t("home.nextRenewal")}>
          <Ico name="calendar" size={28} />
          <h3>{t("home.noExpiryTitle")}</h3>
          <p>{t("home.noExpiryText")}</p>
          <Link className="btn soft" href="/me/documents">
            {t("home.openVault")}
          </Link>
        </section>
      ) : null}

      <div className="hgrid">
        <section className="sec sA" aria-labelledby="h-apps">
          <div className="sec-h">
            <h2 id="h-apps">{t("nav.applications")}</h2>
            <Link href="/me/applications">{t("common.seeAll")}</Link>
          </div>
          {requests.isError ? (
            <p role="alert" className="small muted">{t("common.loadError")}</p>
          ) : active.length ? (
            <div className="apps">
              {active.map((r) => (
                <AppCard key={r.ref} r={r} />
              ))}
            </div>
          ) : (
            <div className="card empty">
              <Ico name="check-circle" tone="ok" size={28} />
              <h3>{t("home.allCaughtUp")}</h3>
              <p>{t("home.allCaughtUpText")}</p>
              <Link className="btn primary" href="/me/apply">
                {t("home.applyService")}
              </Link>
            </div>
          )}
        </section>
        <section className="sec sR" aria-labelledby="h-rad">
          <div className="sec-h">
            <h2 id="h-rad">{t("radar.title")}</h2>
            <Link href="/me/documents">{t("home.allDocuments")}</Link>
          </div>
          <div className="card radar-card">
            <div className="seg" role="group" aria-label={t("radar.whose")} style={{ marginBottom: 14 }}>
              {(["me", "family", "all"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={who === k} onClick={() => setWho(k)}>
                  {t(`radar.who.${k}`)}
                </button>
              ))}
            </div>
            {all.length === 0 ? (
              <div className="empty">
                <Ico name="calendar" size={28} />
                <h3>{t("radar.emptyTitle")}</h3>
                <p>{t("radar.emptyText")}</p>
              </div>
            ) : (
              <div className="radar-wrap">
                <div className="radar" data-testid="radar">
                  <RadarChart items={shown} onSelect={setOpen} />
                </div>
                <div>
                  <div className="legend">
                    <span><i style={{ background: "var(--bad)" }} />{t("radar.legend7")}</span>
                    <span><i style={{ background: "#c47a00" }} />{t("radar.legend30")}</span>
                    <span><i style={{ background: "var(--info)" }} />{t("radar.legend90")}</span>
                    <span><i style={{ background: "var(--ok)" }} />{t("radar.legendLater")}</span>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    {shown.slice(0, 5).map((d) => (
                      <DocRow key={d.document_id} item={d} withOwner={who !== "me"} active={renewalInProgress(d, requests.data, myName)} onOpen={setOpen} />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
        <section className="sec sQ" aria-labelledby="h-q">
          <div className="sec-h">
            <h2 id="h-q">{t("home.quickTitle")}</h2>
            <Link href="/me/apply">{t("home.allServices")}</Link>
          </div>
          {popular.length ? (
            <div className="tiles">
              {popular.map((s) => (
                <Link key={s.id} className="tile" href={`/me/apply?service=${s.id}`}>
                  <Ico name={categoryIcon(cat, s.category)} />
                  <span>{pick(s.name, locale).replace(/ \(.*\)/, "")}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="small muted">{t("home.noPopular")}</p>
          )}
        </section>
        <section className="sec sJ" aria-labelledby="h-j">
          <div className="sec-h">
            <h2 id="h-j">{t("journey.title")}</h2>
            <Link href="/me/apply">{t("home.allServices")}</Link>
          </div>
          <div className="card pad">
            <JourneyBlock />
          </div>
        </section>
      </div>
      <Foot />
      {open ? <DocSheet item={open} active={renewalInProgress(open, requests.data, myName)} activeRef={activeRefFor(open)} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
