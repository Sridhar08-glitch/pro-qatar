"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/Toast";
import { isApiError } from "@/lib/api/errors";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import * as p from "./api";
import { effectiveReminder, useComplianceHistory, usePrefs, useReminders } from "./hooks";
import { Chip } from "./ui";

type Target = { kind: "document"; id: number; familyId?: number | null } | { kind: "family"; id: number };

const FALLBACK = [90, 60, 30, 7];

/**
 * Lead-day chips plus mute / use-default for ONE document or ONE family member (contract 17.4). The setting that applies is the document's own,
 * then the person's, then the account default from the profile.
 */
export function ReminderControls({ target, showChips = true, extra }: { target: Target; showChips?: boolean; extra?: React.ReactNode }) {
  const t = useTranslations("personal");
  const toast = useToast();
  const qc = useQueryClient();
  const list = useReminders();
  const prefs = usePrefs();
  const available = list.data?.available_lead_days ?? prefs.data?.available_lead_days ?? FALLBACK;
  const account = list.data?.account_lead_days ?? prefs.data?.lead_days ?? FALLBACK;
  const eff = effectiveReminder(list.data, target.kind === "document" ? target.id : null, target.kind === "document" ? target.familyId : target.id, account);
  const own = target.kind === "document" ? eff.source === "document" : eff.source === "family_member";
  const put = (body: p.ReminderBody) => (target.kind === "document" ? p.putDocReminder(target.id, body) : p.putFamilyReminder(target.id, body));
  const done = () => void qc.invalidateQueries({ queryKey: ["reminders"] });
  const save = useMutation({
    mutationFn: put,
    onSuccess: (_r, body) => {
      done();
      toast.success(body.enabled === false ? t("rem.mutedToast") : t("rem.saved"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  const reset = useMutation({
    mutationFn: () => (target.kind === "document" ? p.resetDocReminder(target.id) : p.resetFamilyReminder(target.id)),
    onSuccess: () => {
      done();
      toast.success(t("rem.resetToast"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  const toggle = (n: number) => {
    const has = eff.lead_days.includes(n);
    const next = (has ? eff.lead_days.filter((x) => x !== n) : [...eff.lead_days, n]).sort((a, b) => b - a);
    // the last chip cannot be switched off: an empty list means "inherit" on the server, so muting is the way to stop alerts
    if (next.length === 0) save.mutate({ enabled: false });
    else save.mutate({ enabled: true, lead_days: next });
  };
  const state = !eff.enabled ? t("rem.off") : own ? (target.kind === "document" ? t("rem.custom") : t("rem.person")) : eff.source === "family_member" ? t("rem.person") : t("rem.default");
  return (
    <div data-testid={`reminder-${target.kind}-${target.id}`}>
      <div className="rem-row">
        <span className="small">{t("rem.label")}</span>
        <span className="row wrap" style={{ gap: 4 }}>
          <span className="tiny muted" data-testid="reminder-state">{state}</span>
          {extra}
          <button type="button" className="linkish" onClick={() => save.mutate(eff.enabled ? { enabled: false } : { enabled: true })} disabled={save.isPending} data-testid="reminder-toggle">
            {eff.enabled ? t("rem.turnOff") : t("rem.turnOn")}
          </button>
          {own ? (
            <button type="button" className="linkish" onClick={() => reset.mutate()} disabled={reset.isPending} data-testid="reminder-reset">
              {t("rem.useDefault")}
            </button>
          ) : null}
        </span>
      </div>
      {showChips ? (
        <div className="lead" role="group" aria-label={t("rem.label")}>
          {available.map((n) => (
            <button key={n} type="button" aria-pressed={eff.enabled && eff.lead_days.includes(n)} onClick={() => toggle(n)} disabled={save.isPending}>
              {t("docs.daysN", { n })}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** "Remind me now" for one document: notifies the owner now (at most once an hour). */
export function useRemindNow() {
  const t = useTranslations("personal");
  const toast = useToast();
  return useMutation({
    mutationFn: (documentId: number) => p.remindNow(documentId),
    onSuccess: (r) => (r.already_sent_recently && r.sent === 0 ? toast.success(t("rem.recent")) : toast.success(t("rem.sent"))),
    onError: (e) => toast.error(isApiError(e) ? e.message : t("common.failed")),
  });
}

export function RemindNowButton({ documentId, className = "linkish" }: { documentId: number; className?: string }) {
  const t = useTranslations("personal");
  const remind = useRemindNow();
  return (
    <button type="button" className={className} onClick={() => remind.mutate(documentId)} disabled={remind.isPending} data-testid={`remind-now-${documentId}`}>
      {t("rem.now")}
    </button>
  );
}

/** Readiness trend from the recorded daily scores. Nothing is back-filled: with too little history it says so. */
export function ReadinessTrend() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const q = useComplianceHistory(90);
  if (q.isLoading || q.isError) return q.isError ? <p className="small muted" role="alert">{t("trend.loadError")}</p> : null;
  const h = q.data;
  if (!h) return null;
  if (!h.enough_history || h.points.length < 2) {
    return (
      <section data-testid="readiness-trend" aria-label={t("trend.title")}>
        <p className="small muted" style={{ margin: 0 }}><b>{t("trend.empty")}.</b> {t("trend.emptyText")}</p>
      </section>
    );
  }
  const pts = h.points;
  const W = 300;
  const H = 72;
  const x = (i: number) => (i / (pts.length - 1)) * W;
  const y = (s: number) => H - 6 - (Math.max(0, Math.min(100, s)) / 100) * (H - 12);
  const line = pts.map((pt, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(pt.score).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1]!;
  const change = h.change ?? 0;
  const since = formatDate(h.first_recorded ?? pts[0]!.date, locale);
  return (
    <section className="card pad" data-testid="readiness-trend" aria-label={t("trend.title")}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ fontSize: 16 }}>{t("trend.title")}</h2>
        <Chip tone={change > 0 ? "ok" : change < 0 ? "warn" : "plain"} plain={change === 0}>{t("trend.score", { score: formatNumber(h.current.score, locale) })}</Chip>
      </div>
      <p className="small muted" style={{ margin: "4px 0 8px" }}>{change > 0 ? t("trend.up", { n: formatNumber(change, locale), date: since }) : change < 0 ? t("trend.down", { n: formatNumber(-change, locale), date: since }) : t("trend.same", { date: since })}</p>
      <svg className="trend-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t("trend.chart", { days: formatNumber(h.days, locale), score: formatNumber(last.score, locale) })}>
        <path className="ar" d={`${line} L${W} ${H} L0 ${H} Z`} />
        <path className="ln" d={line} vectorEffect="non-scaling-stroke" />
      </svg>
    </section>
  );
}
