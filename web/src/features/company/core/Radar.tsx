"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { initialsOf } from "@/lib/format";
import { DaysChip, dayUrg, useFmt } from "../kit";
import type { RadarItem } from "./api";
import { iconOf, laneOf, LANES, type Lane } from "./docKinds";
import { openRequestFor, renewHref } from "./hooks";
import { useCan } from "../CompanyProvider";
import { ReminderDialog } from "../trust/Reminders";
import type { ServiceRequest } from "@/lib/api/types";

const MIN = -15;
const MAX = 90;
const pos = (d: number) => ((Math.max(MIN, Math.min(MAX, d)) - MIN) / (MAX - MIN)) * 100;

/** Expiry Radar (demo): lanes by document kind on a -15..90 day timeline, markers coloured by urgency, popover with Renew now / Track. */
export function Radar({ items, requests }: { items: RadarItem[]; requests: ServiceRequest[] | undefined }) {
  const t = useTranslations("company.core.radar");
  const f = useFmt();
  const [open, setOpen] = useState<{ item: RadarItem; x: number; y: number } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const can = useCan();
  const [remind, setRemind] = useState<RadarItem | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const inWin = items.filter((i) => i.days_left >= MIN && i.days_left <= MAX);
  const lanes = LANES.filter((l) => inWin.some((i) => laneOf(i) === l.id));
  const zones: [number, number, string][] = [[-15, 0, "z0"], [0, 7, "z1"], [7, 30, "z2"], [30, 60, "z3"], [60, 90, "z4"]];
  const ticks: [number, string][] = [[0, t("today")], [7, t("daysShort", { n: f.num(7) })], [30, t("daysShort", { n: f.num(30) })], [60, t("daysShort", { n: f.num(60) })], [90, t("daysShort", { n: f.num(90) })]];
  const cnt = (fn: (i: RadarItem) => boolean) => items.filter(fn).length;
  const nextPassport = items.filter((i) => laneOf(i) === "passport" && i.days_left > MAX).sort((a, b) => a.days_left - b.days_left)[0];
  const laneLabel = (l: Lane) => t(`lane.${l}`);

  const show = (e: React.MouseEvent<HTMLButtonElement>, item: RadarItem) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, Math.min(window.innerWidth - 288, r.left + r.width / 2 - 140));
    const below = r.bottom + 190 < window.innerHeight;
    setOpen({ item, x, y: below ? r.bottom + 10 : Math.max(8, r.top - 170) });
  };
  const nameOf = (i: RadarItem) => `${i.employee_id || i.family_member_id ? `${i.owner} · ` : ""}${f.L(i.name)}`;

  if (items.length === 0) return <div className="card-b"><p className="muted">{t("none")}</p></div>;
  return (
    <div ref={host}>
      <div className="radar-scroll" tabIndex={0} role="region" aria-label={t("region")}>
        <div className="radar">
          <div className="rd-ticks" aria-hidden="true">
            {ticks.map(([d, label]) => (
              <span key={d} className={d === 0 ? "today" : ""} style={{ insetInlineStart: `${pos(d)}%` }}>{label}</span>
            ))}
          </div>
          <div className="rd-lanes" style={{ position: "relative" }}>
            <div className="rd-zones" aria-hidden="true">
              {zones.map(([a, b, c]) => (
                <i key={c} className={c} style={{ insetInlineStart: `${pos(a)}%`, width: `${pos(b) - pos(a)}%` }} />
              ))}
            </div>
            <div className="rd-today" style={{ insetInlineStart: `calc(132px + (100% - 132px) * ${(pos(0) / 100).toFixed(4)})` }} aria-hidden="true" />
            {lanes.map((ln) => {
              const its = inWin.filter((i) => laneOf(i) === ln.id).sort((a, b) => a.days_left - b.days_left);
              const rowsX: number[] = [];
              let rows = 1;
              const placed = its.map((it) => {
                let r = 0;
                while (rowsX[r] != null && pos(it.days_left) - (rowsX[r] as number) < 5.6) r++;
                rowsX[r] = pos(it.days_left);
                rows = Math.max(rows, r + 1);
                return { it, r };
              });
              return (
                <div key={ln.id} className="rd-lane" style={{ height: Math.max(58, 20 + rows * 36) }}>
                  <div className="lab">
                    <Icon name={ln.icon} size={17} />
                    {laneLabel(ln.id)}
                  </div>
                  <div className="rd-track">
                    {placed.map(({ it, r }) => (
                      <button
                        key={it.document_id}
                        type="button"
                        className={`mk ${dayUrg(it.days_left)}${open?.item.document_id === it.document_id ? " on" : ""}`}
                        style={{ insetInlineStart: `${pos(it.days_left)}%`, top: 12 + r * 36 }}
                        title={`${nameOf(it)} · ${f.whenTxt(it.days_left)}`}
                        aria-label={`${nameOf(it)}, ${f.whenTxt(it.days_left)}`}
                        aria-haspopup="dialog"
                        onClick={(e) => show(e, it)}
                      >
                        {it.employee_id ? initialsOf(it.owner) : <Icon name={iconOf(it.document_type)} size={15} />}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="rd-legend">
        <span><i style={{ background: "var(--bad)" }} /><b>{f.num(cnt((i) => i.days_left <= 7))}</b> {t("legendCrit")}</span>
        <span><i style={{ background: "#c47a00" }} /><b>{f.num(cnt((i) => i.days_left > 7 && i.days_left <= 30))}</b> {t("legend30")}</span>
        <span><i style={{ background: "#8a6d1d" }} /><b>{f.num(cnt((i) => i.days_left > 30 && i.days_left <= 90))}</b> {t("legend90")}</span>
        {nextPassport && !inWin.some((i) => laneOf(i) === "passport") ? (
          <span><i style={{ background: "var(--ok)" }} />{t("noPassports", { when: f.dword(nextPassport.days_left) })}</span>
        ) : null}
        <span className="muted">{t("alerts")}</span>
      </div>
      {open ? (
        <div className="rdpop" role="dialog" aria-label={nameOf(open.item)} style={{ left: open.x, top: open.y }}>
          <h4>{nameOf(open.item)}</h4>
          <p>{f.date(open.item.expiry_date)} · {f.whenTxt(open.item.days_left)}</p>
          <div className="row wrap">
            <DaysChip days={open.item.days_left} />
            {(() => {
              const rq = openRequestFor(requests, open.item);
              const url = renewHref(open.item);
              if (rq) return <Link className="btn soft sm" href={`/company/requests/${rq.ref}`}>{t("track", { ref: rq.ref })}</Link>;
              if (url) return <Link className="btn primary sm" href={url}>{t("renewNow")}</Link>;
              return <span className="small muted">{t("noRenewalService")}</span>;
            })()}
            {open.item.employee_id ? <Link className="btn ghost sm" href={`/company/employees/${open.item.employee_id}`}>{t("profile")}</Link> : null}
            {can("documents.view") ? (
              <button type="button" className="btn soft sm" data-testid="radar-remind" onClick={() => { setRemind(open.item); setOpen(null); }}>{t("remindMe")}</button>
            ) : null}
            <button type="button" className="btn ghost sm" onClick={() => setOpen(null)}>{t("close")}</button>
          </div>
        </div>
      ) : null}
      {remind ? <ReminderDialog kind="document" id={remind.document_id} title={nameOf(remind)} onClose={() => setRemind(null)} /> : null}
    </div>
  );
}
