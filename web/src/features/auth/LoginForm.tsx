"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/forms/Input";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/components/auth/AuthProvider";
import { authApi, apiMode } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { homeFor } from "@/config/roles";
import { emailOrPhone, required, safeNext, validate } from "@/lib/validation";
import { authStyles as s } from "./AuthLayout";
import { useValidationMessage } from "./useFormErrors";

/** Sign in with e-mail or phone + password; a second step asks for the one-time code when the account requires it. */
export function LoginForm() {
  const t = useTranslations("auth.login");
  const msg = useValidationMessage();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { setUser } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [pw, setPw] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const finish = (roles: Parameters<typeof homeFor>[0]) => router.replace(safeNext(params.get("next")) ?? homeFor(roles));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (challenge) {
      if (!code.trim()) return setErrors({ code: msg("required") });
      setBusy(true);
      try {
        const r = await authApi.verifyOtp(challenge, code.trim());
        setUser(r.user);
        finish(r.user.roles);
      } catch (err) {
        setErrors(fieldErrors(err));
        if (!Object.keys(fieldErrors(err)).length) setFormError(isApiError(err) ? err.message : t("failed"));
      } finally {
        setBusy(false);
      }
      return;
    }
    const v = validate({ identifier, pw }, { identifier: [required, emailOrPhone], pw: [required] });
    const next: Record<string, string> = {};
    if (v.identifier) next.identifier = msg(v.identifier);
    if (v.pw) next.pw = msg(v.pw);
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const r = await authApi.login({ identifier: identifier.trim(), password: pw });
      if ("otp_required" in r) {
        setChallenge(r.challenge);
        toast.push({ tone: "info", title: t("otpSent", { channel: t(`channel.${r.channel}`) }) });
      } else {
        setUser(r.user);
        finish(r.user.roles);
      }
    } catch (err) {
      setFormError(isApiError(err) ? (err.status === 401 ? t("invalid") : err.message) : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.card}>
      <div>
        <h1>{challenge ? t("otpTitle") : t("title")}</h1>
        <p className={s.sub}>{challenge ? t("otpLead") : t("lead")}</p>
      </div>
      <form className={s.form} onSubmit={submit} noValidate>
        {formError ? (
          <div role="alert" style={{ background: "var(--bad-bg)", color: "var(--bad)", padding: "10px 14px", borderRadius: "var(--r-md)", fontWeight: 600, fontSize: 14 }}>
            {formError}
          </div>
        ) : null}
        {challenge ? (
          <Input label={t("code")} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} error={errors.code} maxLength={8} data-autofocus />
        ) : (
          <>
            <Input label={t("identifier")} autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} error={errors.identifier} required />
            <Input label={t("password")} type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} error={errors.pw} required />
          </>
        )}
        <Button type="submit" block loading={busy}>
          {challenge ? t("verify") : t("submit")}
        </Button>
        {challenge ? (
          <Button variant="ghost" block onClick={() => { setChallenge(null); setCode(""); }}>
            {t("back")}
          </Button>
        ) : (
          <div className={s.links}>
            <Link href="/forgot-password">{t("forgot")}</Link>
            <Link href="/register/individual">{t("create")}</Link>
          </div>
        )}
      </form>
      {apiMode() === "mock" && process.env.NODE_ENV !== "production" ? (
        <div className={s.dev} data-testid="mock-accounts">
          <b>Mock API accounts (development only)</b>
          <span><code>noura@example.test</code> individual</span>
          <span><code>owner@example.test</code> company owner + individual</span>
          <span><code>staff@example.test</code> staff</span>
          <span><code>otp@example.test</code> asks for a code (123456)</span>
          <span>Password <code>Demo#2026</code></span>
        </div>
      ) : null}
    </div>
  );
}
