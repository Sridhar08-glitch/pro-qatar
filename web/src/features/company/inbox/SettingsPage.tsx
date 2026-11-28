"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { LanguageToggle, ThemeToggle } from "@/components/ui/Toggles";
import { isApiError } from "@/lib/api/errors";
import { CDialog, Chip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Panel, useFmt } from "../kit";
import { RequirePerm } from "../Guard";
import { useCan, useCompany } from "../CompanyProvider";
import { changePassword, exportMyData, requestDeletion, revokeSession, twoFaDisable, twoFaEnable, twoFaSetup, useCompanyInfo, usePrefs, useSaveCompany, useSavePrefs, useSessions, useVaultDocs, type CompanyInfo } from "./api";

type Tab = "profile" | "notify" | "security" | "data" | "lang" | "api";
const TABS: Tab[] = ["profile", "notify", "security", "data", "lang", "api"];

function useErr() {
  const t = useTranslations("company.state");
  return (e: unknown) => (isApiError(e) ? e.message : t("errorText"));
}
function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className="sw">
      <input type="checkbox" checked={checked} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
      <i />
    </label>
  );
}

function ProfileTab({ co }: { co: CompanyInfo }) {
  const t = useTranslations("company.inbox.settings.profile");
  const f = useFmt();
  const toast = useToast();
  const errText = useErr();
  const can = useCan();
  const save = useSaveCompany();
  const edit = can("company.edit");
  const [v, setV] = useState({
    name: co.name.en,
    name_ar: co.name.ar,
    cr_no: co.registrations.cr?.number ?? "",
    tax_no: co.registrations.tax?.number ?? "",
    contact_name: co.contact.name.en,
    contact_phone: co.contact.phone,
    contact_email: co.contact.email,
    address_en: co.address.en,
    address_ar: co.address.ar,
    approval_required: co.approval.required,
    threshold: String(co.approval.threshold_minor / 100),
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!v.name.trim()) local.name = t("required");
    if (v.contact_email && !/^\S+@\S+\.\S+$/.test(v.contact_email)) local.contact_email = t("emailInvalid");
    const th = Number(v.threshold);
    if (!Number.isFinite(th) || th < 0) local.threshold = t("amountInvalid");
    setErrs(local);
    if (Object.keys(local).length) return;
    save.mutate(
      { name: v.name, name_ar: v.name_ar, cr_no: v.cr_no, tax_no: v.tax_no, contact_name: v.contact_name, contact_phone: v.contact_phone, contact_email: v.contact_email, address_en: v.address_en, address_ar: v.address_ar, approval_required: v.approval_required, approval_threshold_minor: Math.round(th * 100) },
      {
        onSuccess: () => toast.success(t("saved")),
        onError: (er) => {
          if (isApiError(er) && er.fields) setErrs(Object.fromEntries(Object.entries(er.fields).map(([k, m]) => [k, m[0] ?? ""])));
          else toast.error(errText(er));
        },
      },
    );
  };
  const fld = (k: keyof typeof v, label: string, o: { dir?: "ltr" | "rtl"; type?: string; full?: boolean; api?: string } = {}) => (
    <label className={`field${o.full ? " full" : ""}`}>
      <span>{label}</span>
      <input className={errs[o.api ?? k] ? "input invalid" : "input"} name={k} type={o.type ?? "text"} dir={o.dir} value={String(v[k])} onChange={set(k)} disabled={!edit} aria-invalid={!!errs[o.api ?? k]} />
      {errs[o.api ?? k] ? <small className="err">{errs[o.api ?? k]}</small> : null}
    </label>
  );
  return (
    <form className="card pad form-grid" noValidate onSubmit={submit} style={{ maxWidth: 820 }} data-testid="profile-form">
      {fld("name", t("nameEn"), { dir: "ltr" })}
      {fld("name_ar", t("nameAr"), { dir: "rtl" })}
      {fld("cr_no", t("cr"), { dir: "ltr" })}
      {fld("tax_no", t("tax"), { dir: "ltr" })}
      {fld("contact_name", t("contact"))}
      {fld("contact_phone", t("phone"), { dir: "ltr" })}
      {fld("contact_email", t("email"), { dir: "ltr", type: "email" })}
      {fld("address_en", t("addressEn"), { full: true })}
      {fld("address_ar", t("addressAr"), { full: true, dir: "rtl" })}
      <div className="full">
        <div className="setrow">
          <div>
            <b>{t("approvalTitle")}</b>
            <small>{t("approvalText", { amount: f.qar(Number(v.threshold) || 0) })}</small>
          </div>
          <Switch checked={v.approval_required} onChange={(x) => setV((s) => ({ ...s, approval_required: x }))} label={t("approvalTitle")} disabled={!edit} />
        </div>
      </div>
      {v.approval_required ? fld("threshold", t("threshold"), { dir: "ltr", type: "number" }) : null}
      {edit ? (
        <div className="full row" style={{ justifyContent: "flex-end" }}>
          <Button type="submit" loading={save.isPending}>
            {t("save")}
          </Button>
        </div>
      ) : (
        <p className="full muted small">{t("readOnly")}</p>
      )}
    </form>
  );
}

function NotifyTab() {
  const t = useTranslations("company.inbox.settings.notify");
  const f = useFmt();
  const toast = useToast();
  const errText = useErr();
  const q = usePrefs();
  const save = useSavePrefs();
  if (q.isLoading) return <LoadingBlock rows={3} />;
  if (q.isError || !q.data) return <ErrorBlock onRetry={() => void q.refetch()} />;
  const p = q.data;
  const patch = (b: Partial<typeof p>) =>
    save.mutate({ in_app: p.in_app, email: p.email, whatsapp: p.whatsapp, sms: p.sms, lead_days: p.lead_days, digest: p.digest, ...b }, { onSuccess: () => toast.success(t("saved")), onError: (e) => toast.error(errText(e)) });
  const leads = p.available_lead_days?.length ? p.available_lead_days : [90, 60, 30, 7];
  const toggleLead = (d: number, on: boolean) => patch({ lead_days: (on ? [...p.lead_days, d] : p.lead_days.filter((x) => x !== d)).sort((a, b) => b - a) });
  return (
    <section className="card" style={{ maxWidth: 820 }} data-testid="notify-tab">
      <div className="card-h">
        <div>
          <h2>{t("title")}</h2>
          <div className="sub">{t("sub")}</div>
        </div>
      </div>
      <div className="card-b">
        <div className="sec-t">{t("when")}</div>
        <div className="table-wrap">
          <table className="matrix">
            <caption className="sr-only">{t("when")}</caption>
            <thead>
              <tr>
                <th>{t("before")}</th>
                <th>{t("on")}</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((d) => (
                <tr key={d}>
                  <td>
                    <b>{f.dword(d)}</b>
                  </td>
                  <td>
                    <Switch checked={p.lead_days.includes(d)} onChange={(v) => toggleLead(d, v)} label={t("leadLabel", { days: f.dword(d) })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="sec-t" style={{ marginTop: 16 }}>
          {t("how")}
        </div>
        {(
          [
            ["in_app", t("inApp")],
            ["email", t("email")],
            ["whatsapp", "WhatsApp"],
            ["sms", "SMS"],
            ["digest", t("digest")],
          ] as const
        ).map(([k, label]) => (
          <div className="setrow" key={k}>
            <div>
              <b>{label}</b>
              {k === "digest" ? <small>{t("digestText")}</small> : null}
            </div>
            <Switch checked={p[k]} onChange={(v) => patch({ [k]: v })} label={label} />
          </div>
        ))}
      </div>
    </section>
  );
}

function SecurityTab() {
  const t = useTranslations("company.inbox.settings.security");
  const f = useFmt();
  const toast = useToast();
  const errText = useErr();
  const { me } = useCompany();
  const sessions = useSessions();
  const [pw, setPw] = useState({ old_password: "", new_password: "" });
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [dis, setDis] = useState(false);
  const [disPw, setDisPw] = useState("");
  const [on, setOn] = useState<boolean | null>(null);
  const totp = on ?? ((me as unknown as { totp_enabled?: boolean } | null)?.totp_enabled ?? false);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const submitPw = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    if (!pw.old_password || pw.new_password.length < 8) {
      setPwErr(t("pwShort"));
      return;
    }
    setBusy(true);
    try {
      await changePassword(pw);
      toast.success(t("pwChanged"));
      setPw({ old_password: "", new_password: "" });
    } catch (er) {
      setPwErr(isApiError(er) ? (er.fields ? Object.values(er.fields).flat().join(" ") : er.message) : errText(er));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <form className="card pad stack" onSubmit={(e) => void submitPw(e)} noValidate>
        <h2 style={{ fontSize: 16 }}>{t("pwTitle")}</h2>
        <label className="field">
          <span>{t("pwOld")}</span>
          <input className="input" type="password" autoComplete="current-password" value={pw.old_password} onChange={(e) => setPw((s) => ({ ...s, old_password: e.target.value }))} />
        </label>
        <label className="field">
          <span>{t("pwNew")}</span>
          <input className="input" type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw((s) => ({ ...s, new_password: e.target.value }))} />
        </label>
        <div className="err" role="alert">
          {pwErr}
        </div>
        <div>
          <Button type="submit" loading={busy}>
            {t("pwSave")}
          </Button>
        </div>
      </form>
      <section className="card pad">
        <div className="setrow">
          <div>
            <b>{t("twoFa")}</b>
            <small>{t("twoFaText")}</small>
          </div>
          <Chip tone={totp ? "ok" : "plain"}>{totp ? t("on") : t("off")}</Chip>
          {totp ? (
            <Button variant="ghost" size="sm" onClick={() => setDis(true)}>
              {t("disable")}
            </Button>
          ) : (
            <Button size="sm" onClick={async () => { try { setSetup(await twoFaSetup()); } catch (e) { toast.error(errText(e)); } }}>
              {t("enable")}
            </Button>
          )}
        </div>
        {setup ? (
          <div className="stack" style={{ marginTop: 12 }}>
            <p className="small">{t("scan")}</p>
            <code className="keybox" dir="ltr">
              {setup.secret}
            </code>
            <a className="small" href={setup.otpauth_uri} dir="ltr">
              {t("openApp")}
            </a>
            <label className="field">
              <span>{t("code")}</span>
              <input className="input" inputMode="numeric" autoComplete="one-time-code" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <div>
              <Button
                loading={busy}
                onClick={async () => {
                  if (await run(() => twoFaEnable(code), t("enabled"))) {
                    setOn(true);
                    setSetup(null);
                    setCode("");
                  }
                }}
              >
                {t("confirm")}
              </Button>
            </div>
          </div>
        ) : null}
      </section>
      <Panel title={t("sessions")} sub={t("sessionsSub")}>
        {sessions.isLoading ? <LoadingBlock rows={2} /> : null}
        {sessions.isError ? <ErrorBlock onRetry={() => void sessions.refetch()} /> : null}
        {(sessions.data ?? []).map((s) => (
          <div className="setrow" key={s.id}>
            <div>
              <b>{s.user_agent ? s.user_agent.slice(0, 60) : t("unknownDevice")}</b>
              <small>
                {s.ip ?? ""} · {t("lastSeen", { date: f.date(s.last_seen_at) })}
              </small>
            </div>
            {s.current ? (
              <Chip tone="ok">{t("thisDevice")}</Chip>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => void run(() => revokeSession(s.id).then(() => sessions.refetch()), t("revoked"))}>
                {t("signOut")}
              </Button>
            )}
          </div>
        ))}
      </Panel>
      <CDialog
        open={dis}
        onClose={() => setDis(false)}
        title={t("disableTitle")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDis(false)}>
              {t("cancel")}
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                if (await run(() => twoFaDisable(disPw), t("disabled"))) {
                  setOn(false);
                  setDis(false);
                  setDisPw("");
                }
              }}
            >
              {t("disable")}
            </Button>
          </>
        }
      >
        <label className="field">
          <span>{t("pwOld")}</span>
          <input className="input" type="password" autoComplete="current-password" value={disPw} onChange={(e) => setDisPw(e.target.value)} />
        </label>
      </CDialog>
    </div>
  );
}

function DataTab() {
  const t = useTranslations("company.inbox.settings.data");
  const f = useFmt();
  const toast = useToast();
  const errText = useErr();
  const can = useCan();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const docs = useVaultDocs(open);
  const doExport = async () => {
    setBusy(true);
    try {
      const data = await exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "proqatar-export.json";
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t("exported"));
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const doDelete = async () => {
    setBusy(true);
    try {
      const r = await requestDeletion([...sel]);
      toast.success(t("deleted", { count: r.deleted, days: r.retention_days }));
      setOpen(false);
      setSel(new Set());
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card pad" style={{ maxWidth: 820 }}>
      <div className="setrow">
        <div>
          <b>{t("export")}</b>
          <small>{t("exportText")}</small>
        </div>
        {can("data.export") ? (
          <Button variant="soft" size="sm" icon="download" loading={busy} onClick={() => void doExport()}>
            {t("exportBtn")}
          </Button>
        ) : (
          <Chip tone="plain">{t("noPerm")}</Chip>
        )}
      </div>
      <div className="setrow">
        <div>
          <b>{t("delete")}</b>
          <small>{t("deleteText")}</small>
        </div>
        {can("data.delete") ? (
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            {t("deleteBtn")}
          </Button>
        ) : (
          <Chip tone="plain">{t("ownersOnly")}</Chip>
        )}
      </div>
      <CDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("deleteTitle")}
        description={t("deleteHelp")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button variant="danger" disabled={sel.size === 0} loading={busy} onClick={() => void doDelete()}>
              {t("deleteConfirm", { count: sel.size })}
            </Button>
          </>
        }
      >
        {docs.isLoading ? <LoadingBlock rows={2} /> : null}
        {docs.data && docs.data.length === 0 ? <EmptyBlock icon="file" title={t("noDocs")} /> : null}
        <div style={{ maxHeight: 320, overflow: "auto" }}>
          {(docs.data ?? []).map((d) => (
            <label key={d.id} className="setrow" style={{ cursor: "pointer" }}>
              <span>
                <input
                  type="checkbox"
                  checked={sel.has(d.id)}
                  onChange={(e) =>
                    setSel((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(d.id);
                      else n.delete(d.id);
                      return n;
                    })
                  }
                />{" "}
                {f.L(d.name)}
              </span>
            </label>
          ))}
        </div>
      </CDialog>
    </section>
  );
}

function LangTab() {
  const t = useTranslations("company.inbox.settings.lang");
  const router = useRouter();
  return (
    <section className="card pad" style={{ maxWidth: 820 }}>
      <div className="setrow">
        <div>
          <b>{t("language")}</b>
          <small>{t("languageText")}</small>
        </div>
        <LanguageToggle />
      </div>
      <div className="setrow">
        <div>
          <b>{t("theme")}</b>
          <small>{t("themeText")}</small>
        </div>
        <ThemeToggle />
      </div>
      <div className="setrow">
        <div>
          <b>{t("more")}</b>
          <small>{t("moreText")}</small>
        </div>
        <Button variant="ghost" size="sm" onClick={() => router.refresh()}>
          {t("refresh")}
        </Button>
      </div>
    </section>
  );
}

function ApiTab() {
  const t = useTranslations("company.inbox.settings.api");
  return (
    <section className="card pad" style={{ maxWidth: 820 }}>
      <div className="note" style={{ marginBottom: 16 }}>
        <Icon name="sparkle" size={18} />
        <div>
          <b>{t("title")}</b>
          {t("text")}
        </div>
      </div>
      <div className="lc">
        {["csv", "webhooks", "wps", "accounting"].map((k) => (
          <span key={k} className="chip plain gold">
            {t(`items.${k}`)} · {t("soon")}
          </span>
        ))}
      </div>
    </section>
  );
}

export function SettingsPage() {
  const t = useTranslations("company.inbox.settings");
  const [tab, setTab] = useState<Tab>("profile");
  const co = useCompanyInfo();
  return (
    <RequirePerm any={["company.view"]}>
      <PageHead title={t("title")} sub={t("sub")} />
      <div className="tabbar" role="tablist" aria-label={t("title")}>
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls="settings-panel" onClick={() => setTab(k)}>
            {t(`tabs.${k}`)}
          </button>
        ))}
      </div>
      <div id="settings-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "profile" ? co.isLoading ? <LoadingBlock rows={4} /> : co.isError || !co.data ? <ErrorBlock onRetry={() => void co.refetch()} /> : <ProfileTab co={co.data} /> : null}
        {tab === "notify" ? <NotifyTab /> : null}
        {tab === "security" ? <SecurityTab /> : null}
        {tab === "data" ? <DataTab /> : null}
        {tab === "lang" ? <LangTab /> : null}
        {tab === "api" ? <ApiTab /> : null}
      </div>
    </RequirePerm>
  );
}
