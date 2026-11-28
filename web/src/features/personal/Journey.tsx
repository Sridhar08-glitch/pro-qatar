"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icons";
import type { Service } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";
import { useCat, useRadar } from "./hooks";
import { Ico } from "./ui";

const PHASE_ICON: Record<string, IconName> = { arrive: "pin", renew: "refresh", move: "users", exit: "flag" };

/** "Your journey in Qatar": life phases from the catalogue lifecycles (individual services only), plus what to do next from the Expiry Radar. */
export function JourneyBlock({ full, onPick }: { full?: boolean; onPick?: (s: Service, forFamily?: number | null) => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const { cat } = useCat();
  const radar = useRadar();
  const [phaseId, setPhaseId] = useState<string>("renew");
  if (!cat) return <div className="sk" style={{ height: 120 }} aria-busy="true" />;
  const phases = cat.lifecycles.employee.filter((p) => p.id !== "recruit");
  const phase = phases.find((p) => p.id === phaseId) ?? phases[0];
  const byId = new Map(cat.services.map((s) => [s.id, s]));
  const items = (phase?.services ?? []).map((id) => byId.get(id)).filter((s): s is Service => !!s && s.pe && s.active);
  const next = (radar.data ?? [])
    .filter((r) => r.renewable && r.renewal_service && r.days_left <= 90 && byId.get(r.renewal_service)?.pe)
    .slice(0, full ? 4 : 3);
  const icon = (s: Service) => cat.categories.find((c) => c.id === s.category)?.icon ?? "file";
  const row = (s: Service, why?: string, fam?: number | null) => {
    const body = (
      <>
        <Ico name={icon(s)} tone="gold" />
        <div className="grow">
          <div className="t">{pick(s.name, locale)}</div>
          {why ? <div className="s">{why}</div> : null}
        </div>
        <span className="flip">
          <Icon name="chevron-right" size={18} />
        </span>
      </>
    );
    return onPick ? (
      <button type="button" className="svc" onClick={() => onPick(s, fam)}>
        {body}
      </button>
    ) : (
      <Link className="svc" href={`/me/apply?service=${s.id}${fam ? `&for=${fam}` : ""}`}>
        {body}
      </Link>
    );
  };
  return (
    <div>
      <div className="phases" role="group" aria-label={t("journey.title")}>
        {phases.map((p) => (
          <button key={p.id} type="button" className={cx("phase", p.id === phase?.id && "on")} aria-pressed={p.id === phase?.id} onClick={() => setPhaseId(p.id)}>
            <span className="n">
              <Icon name={PHASE_ICON[p.id] ?? "flag"} size={18} />
            </span>
            <b>{pick(p.name, locale)}</b>
          </button>
        ))}
      </div>
      {next.length > 0 ? (
        <>
          <h3 className="grp">{t("journey.next")}</h3>
          <div className="svc-list">
            {next.map((r) => {
              const s = byId.get(r.renewal_service as string) as Service;
              const when = r.days_left < 0 ? t("days.expiredAgo", { n: -r.days_left }) : t("days.left", { n: r.days_left });
              return (
                <div className="svcw" key={r.document_id}>
                  {row(s, `${r.owner}: ${pick(r.name, locale)}, ${when}`, r.family_member_id)}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
      <h3 className="grp">{t("journey.services")}</h3>
      {items.length === 0 ? (
        <p className="small muted">{t("journey.none")}</p>
      ) : full ? (
        <div className="svc-list">
          {items.map((s) => (
            <div className="svcw" key={s.id}>
              {row(s)}
            </div>
          ))}
        </div>
      ) : (
        <div className="jchips">
          {items.slice(0, 8).map((s) => (
            <Link key={s.id} className="cat" href={`/me/apply?service=${s.id}`}>
              {pick(s.name, locale).replace(/ \(.*\)/, "")}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
