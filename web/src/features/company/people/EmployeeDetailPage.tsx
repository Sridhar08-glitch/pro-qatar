"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { Av, CDialog, ErrorBlock, LoadingBlock, PageHead, Panel, useFmt } from "../kit";
import { useCan } from "../CompanyProvider";
import { RequirePerm } from "../Guard";
import { employeesApi, useEmployee, useInvalidateEmployees, type EmployeeDetail, type EmployeeInput } from "./api";
import { EmployeePanel, PermitChip } from "./EmployeePanel";
import { EmployeeReminderPanel } from "../trust/Reminders";

export function EmployeeDetailPage({ id }: { id: string }) {
  return (
    <RequirePerm any={["employees.view"]}>
      <Detail id={Number(id)} />
    </RequirePerm>
  );
}

function Detail({ id }: { id: number }) {
  const t = useTranslations("company.people");
  const f = useFmt();
  const q = useEmployee(id);
  const can = useCan();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  if (q.isLoading) return <LoadingBlock rows={4} />;
  if (q.isError || !q.data) return <ErrorBlock onRetry={() => void q.refetch()} text={t("notFound")} />;
  const e = q.data;
  const manage = can("employees.manage");
  return (
    <div>
      <p className="small" style={{ marginBottom: 8 }}>
        <Link href="/company/employees">{t("backToList")}</Link>
      </p>
      <PageHead title={f.L(e.name)} sub={[e.job_title, e.department, e.nationality].filter(Boolean).join(" · ") || undefined}>
        <PermitChip status={e.work_permit_status} />
        {manage ? (
          <>
            <Button variant="ghost" icon="settings" onClick={() => setEditing(true)} data-testid="edit-employee">{t("edit")}</Button>
            <Button variant="ghost" onClick={() => setRemoving(true)}>{t("archive")}</Button>
          </>
        ) : null}
      </PageHead>
      <div className="g12">
        <div className="s8">
          <Panel flush>
            <EmployeePanel id={id} page />
          </Panel>
        </div>
        <div className="s4">
          <Panel title={t("details")}>
            <div className="who" style={{ marginBottom: 12 }}>
              <Av name={f.L(e.name)} className="lg" />
              <div>
                <b>{f.L(e.name)}</b>
                <span>{e.email || e.phone || t("noContact")}</span>
              </div>
            </div>
            <dl className="stack small" style={{ margin: 0 }}>
              <Row k={t("add.qid")} v={e.qid_number} mono />
              <Row k={t("passportNo")} v={e.passport_number} mono />
              <Row k={t("healthNo")} v={e.health_card_number} mono />
              <Row k={t("add.phone")} v={e.phone} mono />
              <Row k={t("add.email")} v={e.email} />
              <Row k={t("joined")} v={e.joined_on ? f.date(e.joined_on) : ""} />
            </dl>
          </Panel>
          <div style={{ marginTop: 16 }}>
            <EmployeeReminderPanel employeeId={id} name={f.L(e.name)} />
          </div>
        </div>
      </div>
      <EditDialog employee={e} open={editing} onClose={() => setEditing(false)} />
      <ArchiveDialog employee={e} open={removing} onClose={() => setRemoving(false)} />
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  const t = useTranslations("company.people");
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
      <dt className="muted">{k}</dt>
      <dd style={{ margin: 0 }} className={mono ? "mono" : undefined} dir={mono ? "ltr" : undefined}>{v || <span className="muted">{t("notSet")}</span>}</dd>
    </div>
  );
}

function EditDialog({ employee, open, onClose }: { employee: EmployeeDetail; open: boolean; onClose: () => void }) {
  const t = useTranslations("company.people");
  const toast = useToast();
  const inv = useInvalidateEmployees();
  const [form, setForm] = useState<EmployeeInput>({
    name: employee.name.en,
    name_ar: employee.name.ar === employee.name.en ? "" : employee.name.ar,
    nationality: employee.nationality,
    job_title: employee.job_title,
    department: employee.department,
    qid_number: employee.qid_number,
    passport_number: employee.passport_number,
    health_card_number: employee.health_card_number,
    phone: employee.phone,
    email: employee.email,
    work_permit_status: employee.work_permit_status,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof EmployeeInput, v: string) => setForm((x) => ({ ...x, [k]: v }));
  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (form.name.trim().length < 3) {
      setErrors({ name: t("add.errName") });
      return;
    }
    setBusy(true);
    try {
      await employeesApi.patch(employee.id, form);
      toast.success(t("saved"));
      inv();
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      if (!isApiError(e) || Object.keys(e.fields).length === 0) toast.error(t("saveFailed"), isApiError(e) ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  const field = (k: keyof EmployeeInput, label: string, extra?: { dir?: "ltr" | "rtl"; type?: string; full?: boolean }) => (
    <label className={`field${extra?.full ? " full" : ""}`}>
      <span>{label}</span>
      <input className={`input${errors[k] ? " invalid" : ""}`} type={extra?.type} dir={extra?.dir} value={(form[k] as string) ?? ""} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} />
      {errors[k] ? <small style={{ color: "var(--bad)" }} role="alert">{errors[k]}</small> : null}
    </label>
  );
  return (
    <CDialog open={open} onClose={onClose} wide title={t("edit")} footer={<><Button variant="ghost" onClick={onClose}>{t("cancel")}</Button><Button type="submit" form="edit-employee-form" loading={busy}>{t("save")}</Button></>}>
      <form id="edit-employee-form" className="form-grid" noValidate onSubmit={(e) => void submit(e)}>
        {field("name", t("add.name"), { full: true })}
        {field("name_ar", t("add.nameAr"), { dir: "rtl", full: true })}
        {field("qid_number", t("add.qid"), { dir: "ltr" })}
        {field("nationality", t("add.nationality"))}
        {field("job_title", t("add.jobTitle"))}
        {field("department", t("add.department"))}
        {field("passport_number", t("passportNo"), { dir: "ltr" })}
        {field("health_card_number", t("healthNo"), { dir: "ltr" })}
        {field("phone", t("add.phone"), { dir: "ltr", type: "tel" })}
        {field("email", t("add.email"), { dir: "ltr", type: "email" })}
        <label className="field">
          <span>{t("col.permit")}</span>
          <select className="input" value={form.work_permit_status} onChange={(e) => set("work_permit_status", e.target.value)}>
            {(["valid", "pending", "expired", "none"] as const).map((s) => (
              <option key={s} value={s}>{t(`permit.${s}`)}</option>
            ))}
          </select>
        </label>
      </form>
    </CDialog>
  );
}

function ArchiveDialog({ employee, open, onClose }: { employee: EmployeeDetail; open: boolean; onClose: () => void }) {
  const t = useTranslations("company.people");
  const f = useFmt();
  const toast = useToast();
  const router = useRouter();
  const inv = useInvalidateEmployees();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await employeesApi.remove(employee.id);
      toast.success(t("archived", { name: f.L(employee.name) }));
      inv();
      router.push("/company/employees");
    } catch (e) {
      toast.error(t("saveFailed"), isApiError(e) ? e.message : undefined);
      setBusy(false);
    }
  };
  return (
    <CDialog open={open} onClose={onClose} title={t("archiveTitle")} dismissOnScrim={false} footer={<><Button variant="ghost" onClick={onClose}>{t("cancel")}</Button><Button variant="danger" loading={busy} onClick={() => void go()}>{t("archive")}</Button></>}>
      <p>{t("archiveText", { name: f.L(employee.name) })}</p>
    </CDialog>
  );
}
