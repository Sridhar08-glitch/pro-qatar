"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/forms/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { authApi } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { emailOrPhone, password, required, validate } from "@/lib/validation";
import { authStyles as s } from "./AuthLayout";
import { useValidationMessage } from "./useFormErrors";

/** Step 2 of the reset: the API sent a code; the user enters it with the new password (contract: challenge + code + new_password). */
function ResetStep({ challenge }: { challenge: string }) {
  const t = useTranslations("auth.reset");
  const msg = useValidationMessage();
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = validate({ pw, code }, { pw: [required, password], code: [required] });
    const next: Record<string, string> = {};
    if (v.pw) next.new_password = msg(v.pw);
    if (v.code) next.code = msg(v.code);
    if (confirm !== pw) next.confirm = t("mismatch");
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await authApi.resetPassword({ challenge, code: code.trim(), new_password: pw });
      setDone(true);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setFatal(isApiError(err) ? err.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };
  if (fatal) return <div className={s.card}><EmptyState icon="alert" title={t("invalidTitle")} text={fatal} action={<Button href="/forgot-password" variant="soft">{t("requestNew")}</Button>} /></div>;
  if (done) return <div className={s.card}><EmptyState icon="check-circle" title={t("doneTitle")} text={t("doneText")} action={<Button href="/login">{t("toLogin")}</Button>} /></div>;
  return (
    <div className={s.card}>
      <div><h1>{t("title")}</h1><p className={s.sub}>{t("lead")}</p></div>
      <form className={s.form} onSubmit={submit} noValidate>
        <Input label={t("code")} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} error={errors.code} required />
        <Input label={t("password")} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={errors.new_password} hint={t("hint")} required />
        <Input label={t("confirm")} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} required />
        <Button type="submit" block loading={busy}>{t("submit")}</Button>
      </form>
    </div>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations("auth.forgot");
  const msg = useValidationMessage();
  const [id, setId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = validate({ id }, { id: [required, emailOrPhone] });
    if (v.id) return setError(msg(v.id));
    setError(null);
    setBusy(true);
    try {
      const r = await authApi.forgotPassword(id.trim());
      setChallenge(r.challenge);
    } catch (err) {
      setError(isApiError(err) ? err.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };
  if (challenge) return <ResetStep challenge={challenge} />;
  return (
    <div className={s.card}>
      <div><h1>{t("title")}</h1><p className={s.sub}>{t("lead")}</p></div>
      <form className={s.form} onSubmit={submit} noValidate>
        <Input label={t("identifier")} autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} error={error} required />
        <Button type="submit" block loading={busy}>{t("submit")}</Button>
        <Link href="/login" className={s.alt}>{t("back")}</Link>
      </form>
    </div>
  );
}

/** /reset-password?challenge=...: opened from a link; without a challenge it points back to the request form. */
export function ResetPasswordForm() {
  const t = useTranslations("auth.reset");
  const challenge = useSearchParams().get("challenge") ?? "";
  if (!challenge) return <div className={s.card}><EmptyState icon="alert" title={t("invalidTitle")} text={t("invalidText")} action={<Button href="/forgot-password" variant="soft">{t("requestNew")}</Button>} /></div>;
  return <ResetStep challenge={challenge} />;
}
