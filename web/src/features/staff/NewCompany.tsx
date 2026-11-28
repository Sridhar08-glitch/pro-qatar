"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Select } from "@/components/ui/forms/Input";
import { isApiError } from "@/lib/api/errors";
import * as A from "./api";
import { Callout, css as s, useCan, useLoc, useNotify } from "./kit";

const PLANS = ["payg", "business-care", "enterprise"];

/** Companies > New company (staff.companies.edit: senior officer, manager, admin). Hidden for other roles. */
export function NewCompanyButton() {
  const t = useTranslations("staff.newCompany");
  const allowed = useCan("assign");
  const [open, setOpen] = useState(false);
  if (!allowed) return null;
  return (
    <>
      <Button variant="soft" icon="plus" onClick={() => setOpen(true)}>{t("button")}</Button>
      {open ? <NewCompanyDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function NewCompanyDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("staff.newCompany");
  const tc = useTranslations("staff.common");
  const tl = useTranslations("staff.companies");
  const router = useRouter();
  const qc = useQueryClient();
  const { bi } = useLoc();
  const { ok, fail } = useNotify();
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [cr, setCr] = useState("");
  const [plan, setPlan] = useState("payg");
  const [city, setCity] = useState("");
  const [officer, setOfficer] = useState("");
  const [touched, setTouched] = useState(false);
  const [dup, setDup] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const team = useQuery({ queryKey: ["staff", "users-lite"], queryFn: () => A.listStaffUsers(), staleTime: 300_000, retry: false });
  const officers = (team.data ?? []).filter((u) => u.active && ["officer", "senior_officer", "manager"].includes(u.role));
  const create = useMutation({
    mutationFn: () => A.createStaffCompany({ name: name.trim(), ...(nameAr.trim() ? { name_ar: nameAr.trim() } : {}), ...(cr.trim() ? { cr_no: cr.trim() } : {}), plan, ...(city.trim() ? { city: city.trim() } : {}), ...(officer ? { assigned_officer: Number(officer) } : {}) }),
    onSuccess: (c) => { ok(t("created", { name: bi(c.name) })); void qc.invalidateQueries({ queryKey: ["staff"] }); onClose(); router.push(`/staff/companies/${c.id}`); },
    onError: (e) => {
      setDup(null);
      if (isApiError(e) && e.status === 409) { setDup(t("duplicateCr")); return; }
      if (isApiError(e) && e.status === 400 && e.fields) { setFieldErr(Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, (v as string[]).join(" ")]))); return; }
      fail(e);
    },
  });
  const nameErr = touched && !name.trim() ? t("nameRequired") : fieldErr.name;
  return (
    <Dialog open onClose={onClose} title={t("title")} description={t("help")} dismissOnScrim={false}
      footer={<><Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button loading={create.isPending} onClick={() => { setTouched(true); setDup(null); setFieldErr({}); if (name.trim()) create.mutate(); }}>{t("create")}</Button></>}>
      <div className={s.form}>
        <div className={s.fgrid}>
          <Input label={t("nameEn")} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} error={nameErr} required autoFocus />
          <Input label={t("nameAr")} value={nameAr} onChange={(e) => setNameAr(e.target.value)} dir="rtl" maxLength={200} optional />
          <Input label={t("cr")} value={cr} onChange={(e) => { setCr(e.target.value); setDup(null); }} dir="ltr" inputMode="numeric" error={dup ? undefined : fieldErr.cr_no} optional />
          <Input label={t("city")} value={city} onChange={(e) => setCity(e.target.value)} optional />
          <Select label={tl("plan")} value={plan} onChange={(e) => setPlan(e.target.value)} error={fieldErr.plan} options={PLANS.map((p) => ({ value: p, label: tl(`plan_${p.replace(/-/g, "_")}` as "plan_enterprise") }))} />
          <Select label={tl("officer")} value={officer} onChange={(e) => setOfficer(e.target.value)} error={fieldErr.assigned_officer} options={[{ value: "", label: tl("unassigned") }, ...officers.map((u) => ({ value: String(u.id), label: bi(u.name) }))]} />
        </div>
        {dup ? <Callout tone="bad">{dup}</Callout> : null}
        <p className={`${s.small} ${s.muted}`}>{t("note")}</p>
      </div>
    </Dialog>
  );
}
