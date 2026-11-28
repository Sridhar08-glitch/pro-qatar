"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/components/auth/AuthProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { api } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { LOCALE_COOKIE, pick, type Locale, type Theme } from "@/lib/i18n/config";
import * as p from "./api";
import { useIndividual, usePrefs, useVault } from "./hooks";
import { Avatar, Chip, ErrorBlock, Foot, Ico, PageHead, Seg, Sheet, SkeletonView } from "./ui";

interface MeRaw {
  full_name: string;
  full_name_ar?: string;
  email: string;
  phone: string;
  email_verified: boolean;
  phone_verified: boolean;
  totp_enabled: boolean;
  language: "en" | "ar";
}

function Field({ label, error, children, hint }: { label: string; error?: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className={`field ${error ? "invalid" : ""}`}>
      <span>{label}</span>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
      {error ? <span className="err" role="alert" style={{ display: "block" }}>{error}</span> : null}
    </label>
  );
}

function EditSheet({ me, onClose }: { me: MeRaw; onClose: () => void }) {
  const t = useTranslations("personal");
  const toast = useToast();
  const qc = useQueryClient();
  const ind = useIndividual();
  const [name, setName] = useState(me.full_name);
  const [nameAr, setNameAr] = useState(me.full_name_ar ?? "");
  const [email, setEmail] = useState(me.email);
  const [phone, setPhone] = useState(me.phone);
  const [addr, setAddr] = useState(ind.data?.delivery_address ?? "");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: async () => {
      await p.patchMe({ full_name: name.trim(), email: email.trim(), phone: phone.trim() });
      await p.patchIndividual({ name: name.trim(), name_ar: nameAr.trim() || undefined, delivery_address: addr.trim() });
    },
    onSuccess: () => {
      for (const k of ["me-raw", "individual"]) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(t("prof.saved"));
      onClose();
    },
    onError: (e) => setErrs({ ...fieldErrors(e), _form: isApiError(e) ? e.message : t("common.failed") }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n: Record<string, string> = {};
    if (name.trim().length < 3) n.full_name = t("prof.nameError");
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) n.email = t("prof.emailError");
    setErrs(n);
    if (Object.keys(n).length === 0) save.mutate();
  };
  return (
    <Sheet title={t("prof.editTitle")} onClose={onClose}>
      <form className="formgrid" onSubmit={submit} noValidate>
        <Field label={t("prof.name")} error={errs.full_name}><input className="input" value={name} onChange={(e) => setName(e.target.value)} data-autofocus autoComplete="name" /></Field>
        <Field label={t("prof.nameAr")} error={errs.name_ar}><input className="input" value={nameAr} onChange={(e) => setNameAr(e.target.value)} dir="rtl" /></Field>
        <Field label={t("prof.email")} error={errs.email}><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" style={{ textAlign: "start" }} autoComplete="email" /></Field>
        <Field label={t("prof.phone")} error={errs.phone}><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" style={{ textAlign: "start" }} autoComplete="tel" /></Field>
        <Field label={t("prof.address")} error={errs.delivery_address}><input className="input" value={addr} onChange={(e) => setAddr(e.target.value)} autoComplete="street-address" /></Field>
        {errs._form ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{errs._form}</b></div></div> : null}
        <button className="btn primary lg block" type="submit" disabled={save.isPending}>{save.isPending ? t("common.saving") : t("common.save")}</button>
      </form>
    </Sheet>
  );
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations("personal");
  const toast = useToast();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => p.changePassword({ current_password: cur, new_password: next }),
    onSuccess: () => {
      toast.success(t("prof.passwordChanged"));
      onClose();
    },
    onError: (e) => setErrs({ ...fieldErrors(e), _form: isApiError(e) ? e.message : t("common.failed") }),
  });
  return (
    <Sheet title={t("prof.changePassword")} onClose={onClose}>
      <form className="formgrid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} noValidate>
        <Field label={t("prof.currentPassword")} error={errs.current_password}><input className="input" type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" data-autofocus /></Field>
        <Field label={t("prof.newPassword")} error={errs.new_password}><input className="input" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" /></Field>
        {errs._form ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{errs._form}</b></div></div> : null}
        <button className="btn primary lg block" type="submit" disabled={save.isPending || !cur || !next}>{t("common.save")}</button>
      </form>
    </Sheet>
  );
}

function TotpSheet({ enabled, onClose }: { enabled: boolean; onClose: () => void }) {
  const t = useTranslations("personal");
  const toast = useToast();
  const qc = useQueryClient();
  const [setup, setSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const done = () => {
    void qc.invalidateQueries({ queryKey: ["me-raw"] });
    onClose();
  };
  const begin = useMutation({ mutationFn: p.totpSetup, onSuccess: setSetup, onError: (e) => setErr(isApiError(e) ? e.message : t("common.failed")) });
  const enable = useMutation({
    mutationFn: () => p.totpEnable(code.trim()),
    onSuccess: () => {
      toast.success(t("prof.twoFaOn"));
      done();
    },
    onError: (e) => setErr(isApiError(e) ? e.message : t("common.failed")),
  });
  const disable = useMutation({
    mutationFn: () => p.totpDisable(password),
    onSuccess: () => {
      toast.success(t("prof.twoFaOff"));
      done();
    },
    onError: (e) => setErr(isApiError(e) ? e.message : t("common.failed")),
  });
  return (
    <Sheet title={t("prof.twoFa")} onClose={onClose}>
      {enabled ? (
        <form className="formgrid" onSubmit={(e) => { e.preventDefault(); disable.mutate(); }} noValidate>
          <p className="small">{t("prof.twoFaDisableText")}</p>
          <Field label={t("prof.currentPassword")}><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" data-autofocus /></Field>
          {err ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{err}</b></div></div> : null}
          <button className="btn primary lg block" type="submit" disabled={disable.isPending || !password}>{t("prof.twoFaDisable")}</button>
        </form>
      ) : !setup ? (
        <div className="stack">
          <p className="small">{t("prof.twoFaText")}</p>
          {err ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{err}</b></div></div> : null}
          <button type="button" className="btn primary lg block" onClick={() => begin.mutate()} disabled={begin.isPending}>{t("prof.twoFaStart")}</button>
        </div>
      ) : (
        <form className="formgrid" onSubmit={(e) => { e.preventDefault(); enable.mutate(); }} noValidate>
          <p className="small">{t("prof.twoFaScan")}</p>
          <div className="paper">
            <div className="row"><span className="muted small grow">{t("prof.secret")}</span><b className="mono" dir="ltr" data-testid="totp-secret">{setup.secret}</b></div>
            <a className="small" href={setup.otpauth_uri}>{t("prof.openAuthenticator")}</a>
          </div>
          <Field label={t("prof.code")}><input className="input" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} dir="ltr" style={{ textAlign: "start" }} autoComplete="one-time-code" data-autofocus /></Field>
          {err ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{err}</b></div></div> : null}
          <button className="btn primary lg block" type="submit" disabled={enable.isPending || code.length < 6}>{t("prof.twoFaEnable")}</button>
        </form>
      )}
    </Sheet>
  );
}

function SessionsSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sessions"], queryFn: () => p.listSessions() });
  const revoke = useMutation({
    mutationFn: (id: string | number) => p.revokeSession(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success(t("prof.sessionEnded"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  return (
    <Sheet title={t("prof.sessions")} onClose={onClose}>
      {q.isLoading ? <p role="status">{t("common.loading")}</p> : null}
      {q.isError ? <p role="alert">{t("common.loadError")}</p> : null}
      {(q.data ?? []).map((s) => (
        <div className="docrow" key={s.id}>
          <Ico name="phone" size={18} />
          <div className="grow">
            <div className="t">{s.device || t("prof.device")}{s.current ? ` · ${t("prof.thisDevice")}` : ""}</div>
            <div className="s">{formatDate(s.last_seen ?? s.created_at, locale)}</div>
          </div>
          {!s.current ? <button type="button" className="btn sm ghost" onClick={() => revoke.mutate(s.id)}>{t("prof.endSession")}</button> : null}
        </div>
      ))}
    </Sheet>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const vault = useVault();
  const [sel, setSel] = useState<number[]>([]);
  const del = useMutation({
    mutationFn: () => p.requestDeletion(sel),
    onSuccess: (r) => {
      for (const k of ["vault", "radar", "family"]) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(t("prof.deleted", { count: r.deleted, days: r.retention_days }));
      onClose();
    },
    onError: () => toast.error(t("common.failed")),
  });
  const docs = vault.data ?? [];
  return (
    <Sheet title={t("prof.deleteTitle")} onClose={onClose}>
      <p className="small">{t("prof.deleteText")}</p>
      {docs.length === 0 ? <p className="small muted">{t("prof.deleteNone")}</p> : null}
      {docs.map((d) => (
        <label className="chk" key={d.id}>
          <input type="checkbox" checked={sel.includes(d.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, d.id] : s.filter((x) => x !== d.id)))} />
          <span>{pick(d.name, locale)} · {d.owner}</span>
        </label>
      ))}
      <button type="button" className="btn primary lg block" disabled={sel.length === 0 || del.isPending} onClick={() => del.mutate()}>{t("prof.deleteConfirm", { count: sel.length })}</button>
    </Sheet>
  );
}

/** Profile and settings: details, reminders and channels, language and theme, security (password, 2FA, devices) and privacy (export, deletion). */
export function Profile() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const { signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const me = useQuery({ queryKey: ["me-raw"], queryFn: () => api<MeRaw>("/auth/me/") });
  const prefs = usePrefs();
  const [sheet, setSheet] = useState<null | "edit" | "password" | "totp" | "sessions" | "delete">(null);
  const upd = useMutation({
    mutationFn: (body: Parameters<typeof p.putPrefs>[0]) => p.putPrefs(body),
    onSuccess: (r) => {
      qc.setQueryData(["prefs"], r);
      toast.success(t("prof.prefSaved"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  const exportData = useMutation({
    mutationFn: p.exportMyData,
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "my-proqatar-data.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast.success(t("prof.exported"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  const setLang = (l: Locale) => {
    if (l === locale) return;
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    void p.patchMe({ language: l }).catch(() => undefined);
    router.refresh();
  };
  if (me.isLoading) return <SkeletonView label={t("common.loading")} />;
  if (me.isError || !me.data) return <ErrorBlock title={t("common.loadErrorTitle")} text={t("common.loadError")} onRetry={() => void me.refetch()} />;
  const u = me.data;
  const name = locale === "ar" && u.full_name_ar ? u.full_name_ar : u.full_name;
  const pr = prefs.data;
  const row = (k: "whatsapp" | "sms" | "email" | "in_app", icon: "whatsapp" | "phone" | "mail" | "bell", title: string, sub: string) => (
    <div className="setrow">
      <Ico name={icon} size={18} />
      <div className="grow">
        <div className="t">{title}</div>
        <div className="s">{sub}</div>
      </div>
      <button type="button" className="sw" role="switch" aria-checked={!!pr?.[k]} aria-label={title} disabled={!pr || upd.isPending} onClick={() => upd.mutate({ [k]: !pr?.[k] })} data-testid={`pref-${k}`} />
    </div>
  );
  return (
    <>
      <PageHead title={t("prof.title")} />
      <section className="card prof">
        <Avatar name={u.full_name} size="lg" />
        <div className="grow">
          <div style={{ fontWeight: 750, fontSize: 19 }}>{name}</div>
          <div className="small muted" dir="ltr" style={{ textAlign: "start" }}>{u.phone}</div>
          <div className="small muted" dir="ltr" style={{ textAlign: "start" }}>{u.email}</div>
          <div className="tag-row" style={{ marginTop: 6 }}>
            <Chip tone={u.phone_verified ? "ok" : "warn"}>{u.phone_verified ? t("prof.phoneVerified") : t("prof.phoneNotVerified")}</Chip>
            <Chip tone={u.email_verified ? "ok" : "warn"}>{u.email_verified ? t("prof.emailVerified") : t("prof.emailNotVerified")}</Chip>
          </div>
        </div>
        <button type="button" className="btn sm ghost" onClick={() => setSheet("edit")}>{t("common.edit")}</button>
      </section>

      <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("prof.reminders")}</h2></div>
      <div className="card menu">
        {row("whatsapp", "whatsapp", "WhatsApp", t("prof.waSub"))}
        {row("sms", "phone", t("prof.sms"), t("prof.smsSub"))}
        {row("email", "mail", t("prof.emailChannel"), u.email || t("prof.noEmail"))}
        {row("in_app", "bell", t("prof.inApp"), t("prof.inAppSub"))}
        <div className="setrow" style={{ display: "block" }}>
          <div className="t" style={{ marginBottom: 8 }}>{t("prof.alertBefore")}</div>
          <div className="lead">
            {(pr?.available_lead_days ?? [90, 60, 30, 7]).map((n) => (
              <button key={n} type="button" aria-pressed={!!pr?.lead_days.includes(n)} disabled={!pr} onClick={() => pr && upd.mutate({ lead_days: pr.lead_days.includes(n) ? pr.lead_days.filter((x) => x !== n) : [...pr.lead_days, n].sort((a, b) => b - a) })}>
                {t("docs.daysN", { n })}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("prof.appearance")}</h2></div>
      <div className="card pad" style={{ display: "grid", gap: 14 }}>
        <div>
          <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>{t("prof.language")}</div>
          <Seg value={locale} onChange={setLang} label={t("prof.language")} options={[{ value: "en", label: "English" }, { value: "ar", label: "العربية" }]} />
        </div>
        <div>
          <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>{t("prof.theme")}</div>
          <Seg<Theme> value={theme} onChange={setTheme} label={t("prof.theme")} options={[{ value: "system", label: t("prof.themeAuto") }, { value: "light", label: t("prof.themeLight") }, { value: "dark", label: t("prof.themeDark") }]} />
        </div>
      </div>

      <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("prof.security")}</h2></div>
      <div className="card menu">
        <button type="button" className="rcpt" onClick={() => setSheet("password")}><Ico name="lock" size={18} /><div className="grow"><div className="t">{t("prof.changePassword")}</div></div><span className="flip"><Icon name="chevron-right" size={18} /></span></button>
        <button type="button" className="rcpt" onClick={() => setSheet("totp")} data-testid="open-2fa"><Ico name="shield" size={18} /><div className="grow"><div className="t">{t("prof.twoFa")}</div><div className="s">{u.totp_enabled ? t("prof.twoFaIsOn") : t("prof.twoFaIsOff")}</div></div><span className="flip"><Icon name="chevron-right" size={18} /></span></button>
        <button type="button" className="rcpt" onClick={() => setSheet("sessions")}><Ico name="phone" size={18} /><div className="grow"><div className="t">{t("prof.sessions")}</div></div><span className="flip"><Icon name="chevron-right" size={18} /></span></button>
      </div>

      <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("prof.privacy")}</h2></div>
      <div className="card pad" style={{ display: "grid", gap: 10 }}>
        <div className="row"><Icon name="lock" size={20} /><div className="grow small">{t("prof.privacyText")}</div></div>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={() => exportData.mutate()} disabled={exportData.isPending} data-testid="export-data"><Icon name="download" size={18} /> {t("prof.download")}</button>
          <button type="button" className="btn ghost" onClick={() => setSheet("delete")}>{t("prof.deleteDocs")}</button>
          <button type="button" className="btn ghost" onClick={() => void signOut(false).then(() => router.replace("/login"))} data-testid="sign-out">{t("prof.signOut")}</button>
          <button type="button" className="btn ghost" onClick={() => void signOut(true).then(() => router.replace("/login"))} data-testid="sign-out-all">{t("prof.signOutAll")}</button>
        </div>
      </div>
      <Foot />
      {sheet === "edit" ? <EditSheet me={u} onClose={() => setSheet(null)} /> : null}
      {sheet === "password" ? <PasswordSheet onClose={() => setSheet(null)} /> : null}
      {sheet === "totp" ? <TotpSheet enabled={u.totp_enabled} onClose={() => setSheet(null)} /> : null}
      {sheet === "sessions" ? <SessionsSheet onClose={() => setSheet(null)} /> : null}
      {sheet === "delete" ? <DeleteSheet onClose={() => setSheet(null)} /> : null}
    </>
  );
}
