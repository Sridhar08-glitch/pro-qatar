"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { formatFileSize } from "@/lib/format";
import { safeFileName, validateFile } from "@/lib/upload/validate";
import { useCan } from "../CompanyProvider";
import { CDialog, DaysChip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Seg, useFmt, Chip } from "../kit";
import { RemindersPanel, ReminderDialog } from "../trust/Reminders";
import { SignaturesSection } from "../trust/Signatures";
import { confirmExtraction, deleteDocument, documentUrl, extractDocument, listDocuments, listDocumentTypes, listEmployeesLite, updateDocument, uploadDocument, type Extraction, type VaultDocument } from "./api";

type Scope = "all" | "company" | "employees" | "expiring";

function useOpenDocument() {
  const t = useTranslations("company.money.docs");
  const toast = useToast();
  return async (id: number, download = false) => {
    try {
      const r = await documentUrl(id);
      if (download) {
        const a = document.createElement("a");
        a.href = r.url;
        a.download = "";
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else window.open(r.url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error(t("openFailed"));
    }
  };
}

export function DocumentsPage() {
  const t = useTranslations("company.money.docs");
  const f = useFmt();
  const can = useCan();
  const [scope, setScope] = useState<Scope>("all");
  const [type, setType] = useState("");
  const [upload, setUpload] = useState(false);
  const [detail, setDetail] = useState<VaultDocument | null>(null);
  const [remind, setRemind] = useState<VaultDocument | null>(null);
  const emps = useQuery({ queryKey: ["company", "employees-lite"], queryFn: ({ signal }) => listEmployeesLite(signal), enabled: can("employees.view") });
  const empNames = (emps.data ?? []).map((e) => ({ id: e.id, name: f.L(e.name) }));
  const open = useOpenDocument();
  const q = useQuery({ queryKey: ["company", "documents"], queryFn: ({ signal }) => listDocuments({}, signal) });
  const rows = q.data ?? [];
  const types = [...new Map(rows.map((d) => [d.document_type, d.name])).entries()];
  const shown = rows.filter((d) => {
    if (type && d.document_type !== type) return false;
    if (scope === "company") return d.employee_id === null && d.family_member_id === null;
    if (scope === "employees") return d.employee_id !== null;
    if (scope === "expiring") return d.days_left !== null && d.days_left <= 90;
    return true;
  });
  const counts = {
    all: rows.length,
    company: rows.filter((d) => d.employee_id === null && d.family_member_id === null).length,
    employees: rows.filter((d) => d.employee_id !== null).length,
    expiring: rows.filter((d) => d.days_left !== null && d.days_left <= 90).length,
  };
  return (
    <>
      <PageHead title={t("title")} sub={t("sub")}>
        {can("documents.upload") ? (
          <Button icon="upload" onClick={() => setUpload(true)}>
            {t("upload")}
          </Button>
        ) : null}
      </PageHead>
      <div className="note" style={{ marginBottom: 18 }}>
        <span className="ico"><Icon name="lock" size={18} /></span>
        <div>
          <b>{t("protectTitle")}</b>
          {t("protectText")}
        </div>
      </div>

      <SignaturesSection />

      <RemindersPanel docs={rows} employees={empNames} />

      <div className="sec-t">
        <span>{t("vault")}</span>
        <span className="muted">{f.num(shown.length)}</span>
      </div>
      <div className="row wrap" style={{ marginBottom: 14, gap: 10 }}>
        <Seg
          value={scope}
          onChange={setScope}
          label={t("filters")}
          options={[
            { id: "all", label: t("scopeAll"), n: counts.all },
            { id: "company", label: t("scopeCompany"), n: counts.company },
            { id: "employees", label: t("scopeEmployees"), n: counts.employees },
            { id: "expiring", label: t("scopeExpiring"), n: counts.expiring },
          ]}
        />
        {types.length > 1 ? (
          <label className="field" style={{ minWidth: 220 }}>
            <span className="sr-only">{t("type")}</span>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)} aria-label={t("type")}>
              <option value="">{t("allTypes")}</option>
              {types.map(([code, name]) => (
                <option key={code} value={code}>
                  {f.L(name)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {q.isLoading ? <LoadingBlock rows={3} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {q.data && rows.length === 0 ? (
        <EmptyBlock icon="stamp" title={t("emptyTitle")} text={t("emptyText")} action={can("documents.upload") ? <Button icon="upload" onClick={() => setUpload(true)}>{t("upload")}</Button> : undefined} />
      ) : null}
      {q.data && rows.length > 0 && shown.length === 0 ? <EmptyBlock icon="search" title={t("noMatch")} /> : null}
      {shown.length > 0 ? (
        <div className="doc-grid" data-testid="doc-grid">
          {shown.map((d) => (
            <article key={d.id} className="card doc" data-testid={`doc-${d.id}`}>
              <div className="ft">
                <span className="fi"><Icon name="file" size={22} /></span>
                <div className="grow">
                  <b>{f.L(d.name)}</b>
                  <small>{d.owner ?? t("companyOwner")}</small>
                  <br />
                  <small>{d.expiry_date ? t("expires", { date: f.date(d.expiry_date) }) : t("noExpiry")}</small>
                </div>
              </div>
              <div className="row" style={{ justifyContent: "space-between" }}>
                {d.days_left !== null ? <DaysChip days={d.days_left} /> : <Chip tone="plain">{t("noExpiryChip")}</Chip>}
                <div className="row" style={{ gap: 4 }}>
                  <button type="button" className="btn ghost sm icon" onClick={() => void open(d.id)} aria-label={t("preview")} disabled={!d.current_file}>
                    <Icon name="eye" size={16} />
                  </button>
                  <button type="button" className="btn ghost sm icon" onClick={() => void open(d.id, true)} aria-label={t("download")} disabled={!d.current_file}>
                    <Icon name="download" size={16} />
                  </button>
                  {can("documents.view") ? (
                    <button type="button" className="btn ghost sm icon" onClick={() => setRemind(d)} aria-label={t("reminders")} data-testid={`doc-remind-${d.id}`}>
                      <Icon name="bell" size={16} />
                    </button>
                  ) : null}
                  <button type="button" className="btn ghost sm icon" onClick={() => setDetail(d)} aria-label={t("details")}>
                    <Icon name="more" size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}
      {upload ? <UploadDialog onClose={() => setUpload(false)} /> : null}
      {detail ? <DetailDialog doc={detail} onClose={() => setDetail(null)} /> : null}
      {remind ? <ReminderDialog kind="document" id={remind.id} title={`${f.L(remind.name)}${remind.owner ? ` · ${remind.owner}` : ""}`} onClose={() => setRemind(null)} /> : null}
    </>
  );
}

function UploadDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("company.money.docs");
  const tv = useTranslations("upload");
  const f = useFmt();
  const qc = useQueryClient();
  const toast = useToast();
  const types = useQuery({ queryKey: ["catalogue", "document-types"], queryFn: ({ signal }) => listDocumentTypes(signal), staleTime: 10 * 60_000 });
  const emps = useQuery({ queryKey: ["company", "employees-lite"], queryFn: ({ signal }) => listEmployeesLite(signal) });
  const [docType, setDocType] = useState("");
  const [employee, setEmployee] = useState("");
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<VaultDocument | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const pick = async (list: FileList | File[] | null) => {
    const first = list && Array.from(list)[0];
    if (!first) return;
    const v = await validateFile(first);
    if (!v.ok) {
      setFile(null);
      setFileError(tv(`reason.${v.code}`));
      return;
    }
    setFileError("");
    setFile(first);
  };
  const save = useMutation({
    mutationFn: () => uploadDocument({ document_type: docType, file: file as File, employee_id: employee || undefined, number: number || undefined, expiry_date: expiry || undefined }),
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: ["company"] });
      void qc.invalidateQueries({ queryKey: ["radar"] });
      toast.success(t("saved"));
      setSaved(d);
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      if (!isApiError(e) || !e.fields) toast.error(t("saveFailed"), e instanceof Error ? e.message : undefined);
    },
  });
  const submit = () => {
    const err: Record<string, string> = {};
    if (!docType) err.document_type = t("typeRequired");
    if (!file) err.files = t("fileRequired");
    setErrors(err);
    if (Object.keys(err).length === 0) save.mutate();
  };

  if (saved) return <ExtractStep doc={saved} onClose={onClose} />;
  return (
    <CDialog
      open
      onClose={onClose}
      title={t("upload")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={submit} loading={save.isPending}>{t("saveToVault")}</Button>
        </>
      }
    >
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="field">
          <span>{t("type")}</span>
          <select className="input" value={docType} onChange={(e) => setDocType(e.target.value)} aria-invalid={!!errors.document_type} aria-describedby={errors.document_type ? "dt-err" : undefined}>
            <option value="">{t("chooseType")}</option>
            {(types.data ?? []).map((x) => (
              <option key={x.code} value={x.code}>{f.L(x.name)}</option>
            ))}
          </select>
          {errors.document_type ? <small id="dt-err" role="alert" style={{ color: "var(--bad)" }}>{errors.document_type}</small> : null}
        </label>
        <label className="field">
          <span>{t("belongsTo")}</span>
          <select className="input" value={employee} onChange={(e) => setEmployee(e.target.value)}>
            <option value="">{t("theCompany")}</option>
            {(emps.data ?? []).map((x) => (
              <option key={x.id} value={String(x.id)}>{f.L(x.name)}</option>
            ))}
          </select>
        </label>
        <div
          className="drop"
          role="button"
          tabIndex={0}
          style={over ? { borderColor: "var(--maroon-700)" } : undefined}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void pick(e.dataTransfer.files); }}
          aria-describedby="doc-file-hint"
        >
          <input ref={input} type="file" hidden data-testid="doc-file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => void pick(e.target.files)} />
          <Icon name="upload" size={22} />
          <b>{file ? `${safeFileName(file.name)} (${formatFileSize(file.size, f.locale)})` : t("chooseFile")}</b>
          <small id="doc-file-hint" className="muted">{t("fileHint")}</small>
        </div>
        {fileError || errors.files ? <small role="alert" style={{ color: "var(--bad)" }}>{fileError || errors.files}</small> : null}
        <div className="g12" style={{ gap: 12 }}>
          <label className="field s6">
            <span>{t("number")}</span>
            <input className="input" value={number} onChange={(e) => setNumber(e.target.value)} dir="ltr" />
          </label>
          <label className="field s6">
            <span>{t("expiryDate")}</span>
            <input className="input" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} aria-invalid={!!errors.expiry_date} />
            {errors.expiry_date ? <small role="alert" style={{ color: "var(--bad)" }}>{errors.expiry_date}</small> : null}
          </label>
        </div>
      </form>
    </CDialog>
  );
}

/** Optional OCR adapter: reads the expiry date from the uploaded file; the manual path (date typed above) always works. Only confirmed dates feed the Expiry Radar. */
function ExtractStep({ doc, onClose }: { doc: VaultDocument; onClose: () => void }) {
  const t = useTranslations("company.money.docs");
  const f = useFmt();
  const qc = useQueryClient();
  const toast = useToast();
  const [result, setResult] = useState<Extraction | null>(null);
  const [expiry, setExpiry] = useState(doc.expiry_date ?? "");
  const [number, setNumber] = useState(doc.number ?? "");
  const run = useMutation({ mutationFn: () => extractDocument(doc.id), onSuccess: (r) => { setResult(r); if (r.fields.expiry_date) setExpiry(r.fields.expiry_date); if (r.fields.number) setNumber(r.fields.number); }, onError: () => toast.error(t("extractFailed")) });
  const confirm = useMutation({
    mutationFn: () => confirmExtraction(doc.id, { expiry_date: expiry || undefined, number: number || undefined, result_id: result?.id }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["company"] }); void qc.invalidateQueries({ queryKey: ["radar"] }); toast.success(t("confirmed")); onClose(); },
    onError: () => toast.error(t("saveFailed")),
  });
  const empty = result && Object.values(result.fields).filter(Boolean).length === 0;
  return (
    <CDialog open onClose={onClose} title={f.L(doc.name)} description={t("savedDesc")} footer={<Button onClick={onClose}>{t("done")}</Button>}>
      <div className="stack">
        <div className="note ok"><span className="ico"><Icon name="check-circle" size={18} /></span><div><b>{t("saved")}</b>{doc.expiry_date ? t("expires", { date: f.date(doc.expiry_date) }) : t("noExpiry")}</div></div>
        <Button variant="soft" icon="sparkle" onClick={() => run.mutate()} loading={run.isPending}>{t("readDetails")}</Button>
        {empty ? <p className="small muted" role="status">{t("extractEmpty")}</p> : null}
        {result ? (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); confirm.mutate(); }}>
            <label className="field"><span>{t("expiryDate")}</span><input className="input" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></label>
            <label className="field"><span>{t("number")}</span><input className="input" dir="ltr" value={number} onChange={(e) => setNumber(e.target.value)} /></label>
            <p className="small muted">{t("confirmHint")}</p>
            <Button type="submit" loading={confirm.isPending}>{t("confirmDetails")}</Button>
          </form>
        ) : null}
      </div>
    </CDialog>
  );
}

function DetailDialog({ doc, onClose }: { doc: VaultDocument; onClose: () => void }) {
  const t = useTranslations("company.money.docs");
  const f = useFmt();
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const open = useOpenDocument();
  const [expiry, setExpiry] = useState(doc.expiry_date ?? "");
  const [number, setNumber] = useState(doc.number ?? "");
  const [confirmDel, setConfirmDel] = useState(false);
  const done = () => { void qc.invalidateQueries({ queryKey: ["company"] }); void qc.invalidateQueries({ queryKey: ["radar"] }); };
  const save = useMutation({ mutationFn: () => updateDocument(doc.id, { number, expiry_date: expiry || null }), onSuccess: () => { done(); toast.success(t("updated")); onClose(); }, onError: () => toast.error(t("saveFailed")) });
  const del = useMutation({ mutationFn: () => deleteDocument(doc.id), onSuccess: () => { done(); toast.success(t("deleted")); onClose(); }, onError: () => toast.error(t("deleteFailed")) });
  return (
    <CDialog
      open
      onClose={onClose}
      title={f.L(doc.name)}
      description={doc.owner ?? t("companyOwner")}
      footer={
        <>
          {can("documents.delete") ? <Button variant="danger" onClick={() => setConfirmDel(true)}>{t("delete")}</Button> : null}
          <Button variant="ghost" onClick={onClose}>{t("close")}</Button>
          {can("documents.upload") ? <Button onClick={() => save.mutate()} loading={save.isPending}>{t("saveChanges")}</Button> : null}
        </>
      }
    >
      <div className="stack">
        {doc.current_file ? (
          <button type="button" className="dn-i" onClick={() => void open(doc.id)}>
            <Icon name="file" size={18} />
            <span className="grow" style={{ textAlign: "start" }}>
              <b>{doc.current_file.name}</b>
              <br />
              <small>{t("version", { n: doc.current_file.version })} · {formatFileSize(doc.current_file.size, f.locale)} · {f.date(doc.current_file.uploaded_at)}</small>
            </span>
            <Icon name="eye" size={16} />
          </button>
        ) : <p className="muted small">{t("noFile")}</p>}
        <div className="row wrap" style={{ gap: 8 }}>
          <Chip tone={doc.review_status === "approved" ? "ok" : doc.review_status === "rejected" ? "bad" : "info"}>{t.has(`review.${doc.review_status}`) ? t(`review.${doc.review_status}` as never) : doc.review_status}</Chip>
          {doc.has_expiry && !doc.expiry_confirmed && doc.expiry_date ? <Chip tone="warn">{t("unconfirmed")}</Chip> : null}
        </div>
        {can("documents.upload") ? (
          <div className="g12" style={{ gap: 12 }}>
            <label className="field s6"><span>{t("number")}</span><input className="input" dir="ltr" value={number} onChange={(e) => setNumber(e.target.value)} /></label>
            <label className="field s6"><span>{t("expiryDate")}</span><input className="input" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></label>
          </div>
        ) : null}
        {confirmDel ? (
          <div className="note bad" role="alert">
            <span className="ico"><Icon name="alert" size={18} /></span>
            <div className="grow"><b>{t("deleteConfirm")}</b>{t("deleteText")}</div>
            <Button variant="danger" size="sm" onClick={() => del.mutate()} loading={del.isPending}>{t("deleteYes")}</Button>
          </div>
        ) : null}
      </div>
    </CDialog>
  );
}
