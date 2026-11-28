"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/forms/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { DocumentCard } from "@/components/ui/DocumentCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { authApi } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { pick, type Locale } from "@/lib/i18n/config";
import { password, required, validate } from "@/lib/validation";
import { authStyles as s } from "./AuthLayout";
import { useValidationMessage } from "./useFormErrors";

export function AcceptInviteForm() {
  const t = useTranslations("auth.invite");
  const msg = useValidationMessage();
  const locale = useLocale() as Locale;
  const token = useSearchParams().get("token") ?? "";
  const info = useQuery({ queryKey: ["invitation", token], queryFn: () => authApi.getInvitation(token), enabled: !!token, retry: false });
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const accept = useMutation({ mutationFn: () => authApi.acceptInvitation({ token, full_name: name.trim(), password: pw }), onError: (e) => setErrors(fieldErrors(e)) });
  if (!token || info.isError || info.data?.expired) return <div className={s.card}><EmptyState icon="alert" title={t("invalidTitle")} text={isApiError(info.error) ? info.error.message : t("invalidText")} action={<Button href="/login" variant="soft">{t("toLogin")}</Button>} /></div>;
  if (info.isLoading || !info.data) return <div className={s.card}><SkeletonList rows={3} label={t("loading")} /></div>;
  if (accept.isSuccess) return <div className={s.card}><EmptyState icon="check-circle" title={t("doneTitle")} text={t("doneText")} action={<Button href="/login">{t("toLogin")}</Button>} /></div>;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = validate({ name, pw }, { name: [required], pw: [required, password] });
    const next: Record<string, string> = {};
    if (v.name) next.name = msg(v.name);
    if (v.pw) next.password = msg(v.pw);
    setErrors(next);
    if (!Object.keys(next).length) accept.mutate();
  };
  return (
    <div className={s.card}>
      <div><h1>{t("title", { company: pick(info.data.company, locale) })}</h1><p className={s.sub}>{t("lead", { email: info.data.email })}</p></div>
      <form className={s.form} onSubmit={submit} noValidate>
        <Input label={t("name")} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />
        <Input label={t("password")} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={errors.password} hint={t("hint")} required />
        <Button type="submit" block loading={accept.isPending}>{t("submit")}</Button>
      </form>
    </div>
  );
}

/** Employee self-service link: status of the employee's own documents. */
export function EmployeeLinkView({ token }: { token: string }) {
  const t = useTranslations("auth.employee");
  const locale = useLocale() as Locale;
  const q = useQuery({ queryKey: ["employee-link", token], queryFn: () => authApi.getEmployeeLink(token), retry: false });
  if (q.isLoading) return <div className={s.card}><SkeletonList rows={3} label={t("loading")} /></div>;
  if (q.isError || !q.data) return <div className={s.card}><EmptyState icon="lock" title={t("invalidTitle")} text={isApiError(q.error) ? q.error.message : t("invalidText")} /></div>;
  const d = q.data;
  return (
    <div className={`${s.card} ${s.wide}`}>
      <div><h1>{t("title", { name: d.employee.name })}</h1><p className={s.sub}>{t("lead", { company: pick(d.company, locale) })}</p></div>
      <div className="stack">
        {d.documents.map((doc) => (
          <DocumentCard key={doc.code} name={doc.name} status={doc.status} expiry={doc.expiry} />
        ))}
      </div>
      <p className="small muted">{t("uploadSoon")}</p>
    </div>
  );
}
