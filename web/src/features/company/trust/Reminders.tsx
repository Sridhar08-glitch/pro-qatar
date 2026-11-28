"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { isApiError } from "@/lib/api/errors";
import { useCan } from "../CompanyProvider";
import { CDialog, Chip, ErrorBlock, LoadingBlock, Panel, useFmt } from "../kit";
import type { VaultDocument } from "../money/api";
import { getReminder, listReminders, putReminder, remindNow, resetReminder, type ReminderSetting, type RemindNowResult } from "./api";

type Kind = "document" | "employee";
const key = (k: Kind, id: number) => ["company", "reminder", k, id] as const;

/** One line that says which setting applies ("Using the document's own reminders" / "Using your account default"). */
function sourceText(t: ReturnType<typeof useTranslations>, s: ReminderSetting): string {
  return t(`source.${s.source}` as never);
}
function daysText(t: ReturnType<typeof useTranslations>, f: ReturnType<typeof useFmt>, days: number[]): string {
  return days.length ? days.map((d) => f.num(d)).join(", ") : t("none");
}

/** Per-document or per-employee reminder settings, plus "Remind now" for documents. */
export function ReminderDialog({ kind, id, title, onClose }: { kind: Kind; id: number; title: string; onClose: () => void }) {
  const t = useTranslations("company.trust.remind");
  const q = useQuery({ queryKey: key(kind, id), queryFn: ({ signal }) => getReminder(kind, id, signal) });
  return (
    <CDialog open onClose={onClose} title={t(kind === "document" ? "titleDoc" : "titleEmp")} description={title} footer={<Button onClick={onClose}>{t("close")}</Button>}>
      {q.isLoading ? <LoadingBlock rows={2} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {q.data ? <ReminderForm kind={kind} id={id} setting={q.data} /> : null}
    </CDialog>
  );
}

function ReminderForm({ kind, id, setting }: { kind: Kind; id: number; setting: ReminderSetting }) {
  const t = useTranslations("company.trust.remind");
  const f = useFmt();
  const can = useCan();
  const toast = useToast();
  const qc = useQueryClient();
  const editable = kind === "document" ? can("documents.upload") : can("employees.manage");
  const [enabled, setEnabled] = useState(setting.enabled);
  const [custom, setCustom] = useState(setting.own_lead_days.length > 0);
  const [days, setDays] = useState<number[]>(setting.own_lead_days.length ? setting.own_lead_days : setting.lead_days);
  const [now, setNow] = useState<RemindNowResult | null>(null);
  const [err, setErr] = useState("");
  const avail = setting.available_lead_days.length ? setting.available_lead_days : [90, 60, 30, 7];
  const done = () => {
    void qc.invalidateQueries({ queryKey: ["company", "reminder"] });
    void qc.invalidateQueries({ queryKey: ["company", "reminders"] });
  };
  const save = useMutation({
    mutationFn: () => putReminder(kind, id, { enabled, lead_days: custom ? [...days].sort((a, b) => b - a) : [] }),
    onSuccess: () => {
      done();
      toast.success(t("saved"));
    },
    onError: (e) => toast.error(t("saveFailed"), isApiError(e) ? e.message : undefined),
  });
  const reset = useMutation({
    mutationFn: () => resetReminder(kind, id),
    onSuccess: () => {
      done();
      toast.success(t("resetDone"));
    },
    onError: (e) => toast.error(t("saveFailed"), isApiError(e) ? e.message : undefined),
  });
  const ping = useMutation({
    mutationFn: () => remindNow(id),
    onSuccess: (r) => {
      setNow(r);
      setErr("");
    },
    onError: (e) => {
      setNow(null);
      setErr(isApiError(e) && e.message ? e.message : t("remindFailed"));
    },
  });
  const toggle = (d: number) => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  const invalid = custom && days.length === 0;
  const nowText = now ? (now.already_sent_recently ? t("alreadySent") : now.recipients === 0 ? t("noRecipients") : t("sentTo", { count: now.sent })) : "";
  return (
    <div className="stack" data-testid="reminder-form">
      <p className="small muted" style={{ margin: 0 }}>
        {sourceText(t, setting)} · {t("effective", { days: daysText(t, f, setting.lead_days) })}
        {setting.next_reminder ? ` · ${t("next", { date: f.date(setting.next_reminder.date), days: f.num(setting.next_reminder.days_before) })}` : ""}
      </p>
      {!editable ? <p className="small muted">{t("readOnly")}</p> : null}
      <label className="row" style={{ gap: 10 }}>
        <input type="checkbox" className="cb" checked={enabled} disabled={!editable} onChange={(e) => setEnabled(e.target.checked)} data-testid="reminder-enabled" />
        <span><b>{t("enabled")}</b><br /><span className="small muted">{t("enabledHelp")}</span></span>
      </label>
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, opacity: enabled ? 1 : 0.55 }} disabled={!editable || !enabled}>
        <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>{t("when")}</legend>
        <label className="row" style={{ gap: 10 }}>
          <input type="radio" checked={!custom} onChange={() => setCustom(false)} />
          <span>{t("useDefault", { days: daysText(t, f, setting.account_lead_days) })}</span>
        </label>
        <label className="row" style={{ gap: 10 }}>
          <input type="radio" checked={custom} onChange={() => setCustom(true)} data-testid="reminder-custom" />
          <span>{t("useCustom")}</span>
        </label>
        {custom ? (
          <div className="row wrap" style={{ gap: 8, paddingInlineStart: 28 }} role="group" aria-label={t("when")}>
            {avail.map((d) => (
              <label key={d} className="chip plain" style={{ cursor: "pointer", gap: 6, minHeight: 36 }}>
                <input type="checkbox" className="cb" checked={days.includes(d)} onChange={() => toggle(d)} />
                {t("daysBefore", { count: d })}
              </label>
            ))}
          </div>
        ) : null}
        {invalid ? <small role="alert" style={{ color: "var(--bad)" }}>{t("pickOne")}</small> : null}
      </fieldset>
      {editable ? (
        <div className="row wrap" style={{ gap: 8 }}>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={invalid} data-testid="reminder-save">{t("save")}</Button>
          {setting.own ? <Button variant="ghost" onClick={() => reset.mutate()} loading={reset.isPending} data-testid="reminder-reset">{t("reset")}</Button> : null}
        </div>
      ) : null}
      {kind === "document" && editable ? (
        <div className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          <div className="row wrap" style={{ justifyContent: "space-between", gap: 10 }}>
            <span className="small">{t("remindHelp")}</span>
            <Button variant="soft" icon="bell" onClick={() => ping.mutate()} loading={ping.isPending} data-testid="remind-now">{t("remindNow")}</Button>
          </div>
          <div role="status" aria-live="polite" data-testid="remind-result">
            {now ? (
              <div className={`note${now.already_sent_recently ? "" : now.sent > 0 ? " ok" : ""}`}>
                <span className="ico"><Icon name={now.sent > 0 && !now.already_sent_recently ? "check-circle" : "clock"} size={18} /></span>
                <div>{nowText}</div>
              </div>
            ) : null}
            {err ? <small style={{ color: "var(--bad)" }}>{err}</small> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Reminder summary with a button, used on the employee page. */
export function EmployeeReminderPanel({ employeeId, name }: { employeeId: number; name: string }) {
  const t = useTranslations("company.trust.remind");
  const f = useFmt();
  const can = useCan();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: key("employee", employeeId), queryFn: ({ signal }) => getReminder("employee", employeeId, signal), enabled: can("employees.view") });
  return (
    <Panel title={t("employeeTitle")} sub={t("employeeSub")}>
      {q.isLoading ? <LoadingBlock rows={1} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {q.data ? (
        <div className="stack" data-testid="employee-reminders">
          <div className="row wrap" style={{ gap: 8 }}>
            <Chip tone={q.data.enabled ? "ok" : "plain"}>{q.data.enabled ? t("on") : t("off")}</Chip>
            <span className="small muted">{sourceText(t, q.data)}</span>
          </div>
          {q.data.enabled ? <span className="small">{t("effective", { days: daysText(t, f, q.data.lead_days) })}</span> : null}
          <div>
            <Button variant="soft" size="sm" icon="bell" onClick={() => setOpen(true)} data-testid="employee-reminder-open">
              {can("employees.manage") ? t("manage") : t("view")}
            </Button>
          </div>
        </div>
      ) : null}
      {open ? <ReminderDialog kind="employee" id={employeeId} title={name} onClose={() => setOpen(false)} /> : null}
    </Panel>
  );
}

/** Documents screen: the account default and every custom reminder (GET /reminders/). */
export function RemindersPanel({ docs, employees }: { docs: VaultDocument[]; employees: { id: number; name: string }[] }) {
  const t = useTranslations("company.trust.remind");
  const f = useFmt();
  const can = useCan();
  const [edit, setEdit] = useState<{ kind: Kind; id: number; title: string } | null>(null);
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["company", "reminders"], queryFn: ({ signal }) => listReminders(signal), enabled: can("documents.view") });
  if (!can("documents.view")) return null;
  const rows = (q.data?.results ?? []).filter((r) => r.target.type === "document" || r.target.type === "employee");
  const nameOf = (type: string, id: number) => {
    if (type === "employee") return employees.find((e) => e.id === id)?.name ?? t("empN", { id });
    const d = docs.find((x) => x.id === id);
    return d ? `${f.L(d.name)}${d.owner ? ` · ${d.owner}` : ""}` : t("docN", { id });
  };
  return (
    <section aria-labelledby="rem-h" data-testid="reminders" style={{ marginBottom: 24 }}>
      <div className="sec-t">
        <button type="button" id="rem-h" className="btn ghost sm" aria-expanded={open} aria-controls="rem-body" onClick={() => setOpen((v) => !v)} data-testid="reminders-toggle">
          <Icon name="bell" size={15} /> {t("sectionTitle")} <span className="muted">{f.num(rows.length)}</span>
          <Icon name="chevron-down" size={14} style={{ transform: open ? "rotate(180deg)" : undefined }} />
        </button>
      </div>
      {open ? (
      <div className="card card-b stack" id="rem-body">
        {q.isLoading ? <LoadingBlock rows={1} /> : null}
        {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
        {q.data ? (
          <>
            <p className="small" style={{ margin: 0 }}>
              <Icon name="bell" size={15} /> {t("accountDefault", { days: daysText(t, f, q.data.account_lead_days) })}
            </p>
            {rows.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }} data-testid="reminders-empty">{t("emptyList")}</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 8 }}>
                {rows.map((r) => {
                  const title = nameOf(r.target.type, r.target.id);
                  return (
                    <li key={`${r.target.type}-${r.target.id}`} className="row wrap" style={{ gap: 10, justifyContent: "space-between" }}>
                      <span>
                        <b>{title}</b>
                        <br />
                        <span className="small muted">{r.target.type === "employee" ? t("kindEmployee") : t("kindDocument")} · {r.enabled ? t("effective", { days: daysText(t, f, r.lead_days) }) : t("off")}</span>
                      </span>
                      <span className="row" style={{ gap: 8 }}>
                        <Chip tone={r.enabled ? "ok" : "plain"}>{r.enabled ? t("on") : t("off")}</Chip>
                        <Button size="sm" variant="ghost" onClick={() => setEdit({ kind: r.target.type as Kind, id: r.target.id, title })} aria-label={t("editFor", { title })}>{t("edit")}</Button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : null}
      </div>
      ) : null}
      {edit ? <ReminderDialog kind={edit.kind} id={edit.id} title={edit.title} onClose={() => setEdit(null)} /> : null}
    </section>
  );
}
