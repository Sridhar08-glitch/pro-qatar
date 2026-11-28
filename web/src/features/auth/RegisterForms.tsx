"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Checkbox, Input } from "@/components/ui/forms/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { authApi } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { digits, email, minLength, password, qatarPhone, required, validate, type Rule } from "@/lib/validation";
import { authStyles as s } from "./AuthLayout";
import { useValidationMessage } from "./useFormErrors";

export function RegisterTabs({ active }: { active: "company" | "individual" }) {
  const t = useTranslations("auth.register");
  return (
    <div className={s.tabs} role="navigation" aria-label={t("accountType")}>
      <Link href="/register/company" aria-current={active === "company" ? "page" : undefined}>
        {t("company")}
      </Link>
      <Link href="/register/individual" aria-current={active === "individual" ? "page" : undefined}>
        {t("individual")}
      </Link>
    </div>
  );
}

type Values = Record<string, string>;
function useRegister(kind: "company" | "individual") {
  const t = useTranslations("auth.register");
  const msg = useValidationMessage();
  const lang = useLocale() === "ar" ? "ar" : "en";
  const [values, setValues] = useState<Values>({ name: "", email: "", phone: "", password: "", company_name: "", cr_number: "", employees_count: "1" });
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Values>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const rules: Record<string, Rule[]> = { name: [required], email: [required, email], phone: [required, qatarPhone], password: [required, password] };
    if (kind === "company") Object.assign(rules, { company_name: [required], cr_number: [required, digits(4, 10)], employees_count: [required, minLength(1)] });
    const v = validate(values, rules);
    const next: Values = {};
    for (const [k, key] of Object.entries(v)) if (key) next[k] = msg(key);
    if (!terms) next.accept_terms = t("termsRequired");
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const base = { full_name: values.name!.trim(), email: values.email!.trim(), phone: values.phone!.trim(), password: values.password!, language: lang as "en" | "ar" };
      if (kind === "company") await authApi.registerCompany({ ...base, company_name: values.company_name!.trim(), cr_no: values.cr_number!.trim() });
      else await authApi.registerIndividual(base);
      setDone(true);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors({ ...fe, ...(fe.full_name ? { name: fe.full_name } : {}), ...(fe.cr_no ? { cr_number: fe.cr_no } : {}) });
      if (!Object.keys(fe).length) setFormError(isApiError(err) ? err.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };
  return { values, set, terms, setTerms, errors, busy, done, formError, submit };
}

function RegisterForm({ kind }: { kind: "company" | "individual" }) {
  const t = useTranslations("auth.register");
  const f = useRegister(kind);
  if (f.done) {
    return (
      <div className={s.card}>
        <EmptyState icon="mail" title={t("doneTitle")} text={t("doneText", { email: f.values.email ?? "" })} action={<Button href="/login">{t("toLogin")}</Button>} />
      </div>
    );
  }
  return (
    <div className={`${s.card} ${s.wide}`}>
      <RegisterTabs active={kind} />
      <div>
        <h1>{t(`${kind}Title`)}</h1>
        <p className={s.sub}>{t(`${kind}Lead`)}</p>
      </div>
      <form className={s.form} onSubmit={f.submit} noValidate>
        {f.formError ? <div role="alert" style={{ color: "var(--bad)", fontWeight: 600 }}>{f.formError}</div> : null}
        {kind === "company" ? (
          <div className={s.two}>
            <Input label={t("companyName")} value={f.values.company_name} onChange={f.set("company_name")} error={f.errors.company_name} required />
            <Input label={t("cr")} inputMode="numeric" value={f.values.cr_number} onChange={f.set("cr_number")} error={f.errors.cr_number} required />
          </div>
        ) : null}
        <Input label={t("name")} autoComplete="name" value={f.values.name} onChange={f.set("name")} error={f.errors.name} required />
        <div className={s.two}>
          <Input label={t("email")} type="email" autoComplete="email" value={f.values.email} onChange={f.set("email")} error={f.errors.email} required />
          <Input label={t("phone")} type="tel" autoComplete="tel" value={f.values.phone} onChange={f.set("phone")} error={f.errors.phone} hint={t("phoneHint")} required />
        </div>
        {kind === "company" ? <Input label={t("employees")} type="number" min={1} value={f.values.employees_count} onChange={f.set("employees_count")} error={f.errors.employees_count} /> : null}
        <Input label={t("password")} type="password" autoComplete="new-password" value={f.values.password} onChange={f.set("password")} error={f.errors.password} hint={t("passwordHint")} required />
        <Checkbox label={t("terms")} checked={f.terms} onChange={(e) => f.setTerms(e.target.checked)} error={f.errors.accept_terms} />
        <Button type="submit" block loading={f.busy}>
          {t("submit")}
        </Button>
      </form>
      <p className={s.alt}>
        {t("have")} <Link href="/login">{t("signIn")}</Link>
      </p>
    </div>
  );
}
export const RegisterCompanyForm = () => <RegisterForm kind="company" />;
export const RegisterIndividualForm = () => <RegisterForm kind="individual" />;
