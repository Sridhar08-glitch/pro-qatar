"use client";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { useFeature } from "@/hooks/useFeature";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { CDialog, Chip, useFmt } from "../kit";
import { employeesApi, useInvalidateEmployees, type Employee, type EmployeeDetail, type EmployeeInput, type ExtractionResult, type ImportReport } from "./api";
import { CSV_TEMPLATE, parseCsv, toImportCsv, type CsvRow } from "./logic";

const DOC_ROWS = [
  { key: "qid", type: "qid" },
  { key: "passport", type: "passport" },
  { key: "health", type: "health-card" },
] as const;

interface DocDraft {
  file: File | null;
  expiry: string;
  number: string;
}
const emptyDoc: DocDraft = { file: null, expiry: "", number: "" };

/** Add employee: manual form always works; documents (with the expiry date) are optional; the OCR read is an optional adapter (flag `ocr`). */
export function AddEmployeeDialog({ open, onClose, nationalities, departments, onCreated }: { open: boolean; onClose: () => void; nationalities: string[]; departments: string[]; onCreated?: (e: EmployeeDetail) => void }) {
  const t = useTranslations("company.people.add");
  const tc = useTranslations("company.people");
  const toast = useToast();
  const inv = useInvalidateEmployees();
  const ocr = useFeature("ocr");
  const [form, setForm] = useState<EmployeeInput>({ name: "" });
  const [docs, setDocs] = useState<Record<string, DocDraft>>({ qid: emptyDoc, passport: emptyDoc, health: emptyDoc });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<{ docId: number; label: string; res: ExtractionResult; employee: EmployeeDetail; expiry: string; number: string }[] | null>(null);
  const set = (k: keyof EmployeeInput, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const reset = () => {
    setForm({ name: "" });
    setDocs({ qid: emptyDoc, passport: emptyDoc, health: emptyDoc });
    setErrors({});
    setRead(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const next: Record<string, string> = {};
    if (form.name.trim().length < 3) next.name = t("errName");
    if (form.qid_number && !/^\d{11}$/.test(form.qid_number)) next.qid_number = t("errQid");
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) next.email = t("errEmail");
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload: EmployeeInput = { ...form, name: form.name.trim(), status: "new" };
      const created = await employeesApi.create(payload);
      const results: { docId: number; label: string; res: ExtractionResult; employee: EmployeeDetail; expiry: string; number: string }[] = [];
      let failedDocs = 0;
      for (const row of DOC_ROWS) {
        const d = docs[row.key] as DocDraft;
        if (!d.file) continue;
        try {
          const doc = await employeesApi.uploadDocument({ employeeId: created.id, documentType: row.type, file: d.file, expiry: d.expiry || undefined, number: d.number || undefined });
          if (ocr && !d.expiry) {
            try {
              const res = await employeesApi.extract(doc.id);
              results.push({ docId: doc.id, label: tc(`doc.${row.key}`), res, employee: created, expiry: res.fields.expiry_date ?? "", number: res.fields.number ?? "" });
            } catch {
              /* the OCR adapter is optional: the manual path stays */
            }
          }
        } catch {
          failedDocs += 1;
        }
      }
      inv();
      toast.success(t("added", { name: form.name.trim() }), failedDocs ? t("docsFailed", { count: failedDocs }) : undefined);
      onCreated?.(created);
      if (results.length) setRead(results);
      else close();
    } catch (e) {
      setErrors(fieldErrors(e));
      if (!isApiError(e) || Object.keys(e.fields).length === 0) toast.error(t("failed"), isApiError(e) ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!read) return;
    setBusy(true);
    try {
      for (const r of read) if (r.expiry) await employeesApi.confirmExtraction(r.docId, { expiry_date: r.expiry, number: r.number || undefined, result_id: r.res.id });
      inv();
      toast.success(t("confirmed"));
      close();
    } catch (e) {
      toast.error(t("failed"), isApiError(e) ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const err = (k: string) => (errors[k] ? <small style={{ color: "var(--bad)" }} role="alert">{errors[k]}</small> : null);
  return (
    <CDialog
      open={open}
      onClose={close}
      wide
      title={t("title")}
      footer={
        read ? (
          <>
            <Button variant="ghost" onClick={close}>{t("skip")}</Button>
            <Button onClick={() => void confirm()} loading={busy}>{t("confirm")}</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>{tc("cancel")}</Button>
            <Button type="submit" form="add-employee-form" loading={busy}>{t("submit")}</Button>
          </>
        )
      }
    >
      {read ? (
        <div className="stack">
          <div className="note ok">
            <span className="ico"><Icon name="check-circle" size={20} /></span>
            <div>
              <b>{t("readTitle")}</b>
              {t("readText")}
            </div>
          </div>
          {read.map((r, i) => (
            <div key={r.docId} className="form-grid">
              <div className="full"><b>{r.label}</b> {Object.keys(r.res.fields).length === 0 ? <Chip tone="warn" sm>{t("nothingRead")}</Chip> : null}</div>
              <label className="field"><span>{t("expiry")}</span><input className="input" type="date" value={r.expiry} onChange={(e) => setRead((cur) => cur && cur.map((x, j) => (j === i ? { ...x, expiry: e.target.value } : x)))} /></label>
              <label className="field"><span>{t("number")}</span><input className="input" dir="ltr" value={r.number} onChange={(e) => setRead((cur) => cur && cur.map((x, j) => (j === i ? { ...x, number: e.target.value } : x)))} /></label>
            </div>
          ))}
        </div>
      ) : (
        <form id="add-employee-form" onSubmit={(e) => void submit(e)} noValidate className="form-grid">
          <label className="field full"><span>{t("name")}</span><input className={`input${errors.name ? " invalid" : ""}`} value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" aria-invalid={!!errors.name} />{err("name")}</label>
          <label className="field full"><span>{t("nameAr")} <small className="muted">({tc("optional")})</small></span><input className="input" dir="rtl" value={form.name_ar ?? ""} onChange={(e) => set("name_ar", e.target.value)} />{err("name_ar")}</label>
          <label className="field"><span>{t("qid")}</span><input className={`input${errors.qid_number ? " invalid" : ""}`} inputMode="numeric" dir="ltr" value={form.qid_number ?? ""} onChange={(e) => set("qid_number", e.target.value)} aria-invalid={!!errors.qid_number} />{err("qid_number")}</label>
          <label className="field"><span>{t("nationality")}</span><input className="input" list="pp-nat" value={form.nationality ?? ""} onChange={(e) => set("nationality", e.target.value)} /><datalist id="pp-nat">{nationalities.map((n) => <option key={n} value={n} />)}</datalist></label>
          <label className="field"><span>{t("jobTitle")}</span><input className="input" value={form.job_title ?? ""} onChange={(e) => set("job_title", e.target.value)} /></label>
          <label className="field"><span>{t("department")}</span><input className="input" list="pp-dept" value={form.department ?? ""} onChange={(e) => set("department", e.target.value)} /><datalist id="pp-dept">{departments.map((n) => <option key={n} value={n} />)}</datalist></label>
          <label className="field"><span>{t("phone")}</span><input className="input" type="tel" dir="ltr" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />{err("phone")}</label>
          <label className="field"><span>{t("email")}</span><input className={`input${errors.email ? " invalid" : ""}`} type="email" dir="ltr" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} />{err("email")}</label>
          <div className="full">
            <div className="sec-t">{t("documents")}</div>
            <p className="small muted" style={{ margin: "6px 0 10px" }}>{ocr ? t("documentsHintOcr") : t("documentsHint")}</p>
            <div className="stack">
              {DOC_ROWS.map((row) => {
                const d = docs[row.key] as DocDraft;
                const upd = (patch: Partial<DocDraft>) => setDocs((cur) => ({ ...cur, [row.key]: { ...(cur[row.key] as DocDraft), ...patch } }));
                return (
                  <div key={row.key} className="form-grid" style={{ alignItems: "end" }}>
                    <label className="field full"><span>{tc(`doc.${row.key}`)}</span><input className="input" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => upd({ file: e.target.files?.[0] ?? null })} aria-label={t("fileFor", { doc: tc(`doc.${row.key}`) })} /></label>
                    {d.file ? (
                      <>
                        <label className="field"><span>{t("expiry")}</span><input className="input" type="date" value={d.expiry} onChange={(e) => upd({ expiry: e.target.value })} /></label>
                        <label className="field"><span>{t("number")}</span><input className="input" dir="ltr" value={d.number} onChange={(e) => upd({ number: e.target.value })} /></label>
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </form>
      )}
    </CDialog>
  );
}

/** Import CSV: choose a file, validation report in the browser first, then the API dry run, then the real import. */
export function ImportDialog({ open, onClose, existingQids }: { open: boolean; onClose: () => void; existingQids: ReadonlySet<string> }) {
  const t = useTranslations("company.people.imp");
  const tc = useTranslations("company.people");
  const f = useFmt();
  const toast = useToast();
  const inv = useInvalidateEmployees();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<CsvRow[] | null>(null);
  const [badHeader, setBadHeader] = useState(false);
  const [dry, setDry] = useState<ImportReport | null>(null);
  const [done, setDone] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = useMemo(() => (rows ?? []).filter((r) => r.problems.length === 0), [rows]);
  const reset = () => {
    setRows(null);
    setBadHeader(false);
    setDry(null);
    setDone(null);
  };
  const close = () => {
    reset();
    onClose();
  };
  const load = async (file: File | undefined) => {
    if (!file) return;
    reset();
    const text = await file.text();
    const parsed = parseCsv(text, existingQids);
    if (!parsed) {
      setBadHeader(true);
      return;
    }
    setRows(parsed.rows);
    const good = parsed.rows.filter((r) => r.problems.length === 0);
    if (good.length) {
      try {
        setDry(await employeesApi.importCsv(toImportCsv(parsed.rows), true));
      } catch (e) {
        toast.error(t("failed"), isApiError(e) ? e.message : undefined);
      }
    }
  };
  const run = async () => {
    if (!rows) return;
    setBusy(true);
    try {
      const rep = await employeesApi.importCsv(toImportCsv(rows), false);
      setDone(rep);
      inv();
      toast.success(t("imported", { count: rep.created }));
    } catch (e) {
      toast.error(t("failed"), isApiError(e) ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "employees-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  const serverErrors = (done ?? dry)?.errors ?? [];
  const importable = dry ? dry.created : ready.length;
  return (
    <CDialog
      open={open}
      onClose={close}
      wide
      title={t("title")}
      footer={
        done ? (
          <Button onClick={close}>{tc("done")}</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>{tc("cancel")}</Button>
            <Button onClick={() => void run()} loading={busy} disabled={!rows || importable === 0} data-testid="csv-go">
              {t("go", { count: importable })}
            </Button>
          </>
        )
      }
    >
      {!rows && !done ? (
        <div>
          <label className="drop" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}>
            <input ref={fileRef} type="file" hidden accept=".csv,text/csv" data-testid="csv-file" onChange={(e) => void load(e.target.files?.[0])} />
            <Icon name="upload" size={26} />
            <b>{t("choose")}</b>
            <span className="small muted">{t("columns")}</span>
          </label>
          {badHeader ? <div className="note bad" role="alert" style={{ marginTop: 10 }}><span className="ico"><Icon name="alert" size={18} /></span><div>{t("badHeader")}</div></div> : null}
          <div className="row wrap" style={{ marginTop: 8 }}>
            <button type="button" className="linkbtn" onClick={download}>{t("template")}</button>
          </div>
        </div>
      ) : null}
      {rows && !done ? (
        <div>
          <div className={`note ${ready.length === rows.length ? "ok" : "warn"}`} style={{ marginBottom: 12 }} role="status">
            <span className="ico"><Icon name={ready.length === rows.length ? "check-circle" : "alert"} size={18} /></span>
            <div>
              <b>{t("ready", { ok: f.num(ready.length), total: f.num(rows.length) })}</b>
              {ready.length < rows.length ? t("skipped") : null}
              {dry ? <div className="small">{t("dry", { count: dry.created })}</div> : null}
            </div>
          </div>
          <div className="table-wrap" style={{ maxHeight: 300, overflow: "auto" }}>
            <table className="table">
              <caption className="sr-only">{t("title")}</caption>
              <thead><tr><th>{t("row")}</th><th>{tc("add.name")}</th><th>QID</th><th>{tc("add.nationality")}</th><th>{t("check")}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line}>
                    <td>{f.num(r.line)}</td>
                    <td>{r.values.name}</td>
                    <td className="mono">{r.values.qid_number}</td>
                    <td>{r.values.nationality}</td>
                    <td>{r.problems.length ? <Chip tone="bad" sm>{r.problems.map((p) => t(`problem.${p}`)).join(", ")}</Chip> : <Chip tone="ok" sm>{t("okRow")}</Chip>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {serverErrors.length ? (
            <div className="note warn" style={{ marginTop: 10 }} role="status">
              <span className="ico"><Icon name="alert" size={18} /></span>
              <div>
                <b>{t("serverErrors")}</b>
                <ul>{serverErrors.map((e) => <li key={`${e.row}-${e.error}`}>{t("rowError", { row: f.num(e.row), error: e.error })}</li>)}</ul>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {done ? (
        <div className="note ok" role="status">
          <span className="ico"><Icon name="check-circle" size={20} /></span>
          <div>
            <b>{t("imported", { count: done.created })}</b>
            {done.errors.length ? <ul>{done.errors.map((e) => <li key={`${e.row}-${e.error}`}>{t("rowError", { row: f.num(e.row), error: e.error })}</li>)}</ul> : null}
          </div>
        </div>
      ) : null}
    </CDialog>
  );
}

/** Self-service link: issues a private link (POST), copy, WhatsApp/SMS share targets, revoke. */
export function SelfLinkDialog({ employee, onClose }: { employee: Employee | null; onClose: () => void }) {
  const t = useTranslations("company.people.link");
  const tc = useTranslations("company.people");
  const f = useFmt();
  const toast = useToast();
  const [link, setLink] = useState<{ url: string; expires_at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = employee ? f.L(employee.name) : "";
  const issue = async () => {
    if (!employee) return;
    setBusy(true);
    setError(null);
    try {
      setLink(await employeesApi.issueLink(employee.id));
    } catch (e) {
      setError(isApiError(e) ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    if (!employee) return;
    try {
      const r = await employeesApi.revokeLink(employee.id);
      setLink(null);
      toast.success(t("revoked", { count: r.revoked }));
    } catch (e) {
      toast.error(t("failed"), isApiError(e) ? e.message : undefined);
    }
  };
  const close = () => {
    setLink(null);
    setError(null);
    onClose();
  };
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };
  const phone = (employee?.phone ?? "").replace(/\D/g, "");
  const msg = encodeURIComponent(t("message", { name }) + (link ? ` ${link.url}` : ""));
  return (
    <CDialog open={!!employee} onClose={close} title={t("title")} footer={<Button onClick={close}>{tc("done")}</Button>}>
      <p className="muted" style={{ marginBottom: 12 }}>{t("intro", { name })}</p>
      {error ? <div className="note bad" role="alert" style={{ marginBottom: 10 }}><span className="ico"><Icon name="alert" size={18} /></span><div>{error}</div></div> : null}
      {!link ? (
        <Button icon="link" onClick={() => void issue()} loading={busy} data-testid="link-issue">{t("issue")}</Button>
      ) : (
        <div role="status">
          <div className="keybox"><span data-testid="link-url" style={{ overflowWrap: "anywhere" }}>{link.url}</span><button type="button" className="btn soft sm" onClick={() => void copy()}>{t("copy")}</button></div>
          <p className="small muted" style={{ marginTop: 6 }}>{t("expires", { date: f.date(link.expires_at) })}</p>
          <div className="row wrap" style={{ marginTop: 14 }}>
            {phone ? (
              <>
                <a className="btn whatsapp" href={`https://wa.me/${phone}?text=${msg}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" size={16} />{t("whatsapp")}</a>
                <a className="btn ghost" href={`sms:+${phone}?body=${msg}`}><Icon name="phone" size={16} />{t("sms")}</a>
              </>
            ) : (
              <span className="small muted">{t("noPhone")}</span>
            )}
            <button type="button" className="btn ghost" onClick={() => void revoke()}>{t("revoke")}</button>
          </div>
        </div>
      )}
    </CDialog>
  );
}
