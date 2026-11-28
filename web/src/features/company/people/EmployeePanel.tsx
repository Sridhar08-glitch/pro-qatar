"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { useCatalogue } from "@/hooks/useCatalogue";
import { useFeature } from "@/hooks/useFeature";
import { api } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { results } from "@/lib/api/mappers";
import type { Page, ServiceRequest } from "@/lib/api/types";
import { requestTitle } from "@/lib/api/types";
import { Chip, DaysChip, dayTone, useFmt } from "../kit";
import { useCan, useCompany } from "../CompanyProvider";
import { employeesApi, useEmployee, useInvalidateEmployees, type DocStatus, type EmployeeDetail } from "./api";
import { phaseIndex } from "./logic";
import { SelfLinkDialog } from "./dialogs";

/** Chip for the work permit (demo: Valid / Expired / Pending). */
export function PermitChip({ status }: { status: string }) {
  const t = useTranslations("company.people.permit");
  const tone = status === "valid" ? "ok" : status === "expired" ? "bad" : status === "pending" ? "info" : "plain";
  return (
    <Chip tone={tone} sm>
      {t(status === "valid" || status === "expired" || status === "pending" ? status : "none")}
    </Chip>
  );
}

/** Days cell: chip + date, or an honest "no expiry on file". */
export function DocCell({ d }: { d: DocStatus }) {
  const t = useTranslations("company.people");
  const f = useFmt();
  if (d.days_left === null || !d.expiry_date) {
    return (
      <div className="dcell">
        <Chip tone="plain" sm>{d.status === "unconfirmed" ? t("unconfirmed") : t("noExpiry")}</Chip>
      </div>
    );
  }
  return (
    <div className="dcell">
      <DaysChip days={d.days_left} sm />
      <small>{f.date(d.expiry_date)}</small>
    </div>
  );
}

const DOC_ICON: Record<string, IconName> = { qid: "id", "health-card": "heart", passport: "file" };

/** Employee card used in the drawer and on the detail page: documents (renew, set expiry, upload, optional OCR), lifecycle, history, self-service link. */
export function EmployeePanel({ id, page }: { id: number; page?: boolean }) {
  const t = useTranslations("company.people");
  const f = useFmt();
  const toast = useToast();
  const can = useCan();
  const ocr = useFeature("ocr");
  const { companyId } = useCompany();
  const inv = useInvalidateEmployees();
  const q = useEmployee(id);
  const cat = useCatalogue();
  const [linkFor, setLinkFor] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState({ expiry: "", number: "" });
  const [busy, setBusy] = useState(false);
  const hist = useQuery({
    queryKey: ["company", companyId, "employees", "history", id],
    queryFn: ({ signal }) => api<Page<ServiceRequest> | ServiceRequest[]>("/requests/", { query: { employee: id, page_size: 50 }, signal }).then(results),
    enabled: !!companyId,
  });
  if (q.isLoading) return <p role="status" className="muted">{t("loading")}</p>;
  if (q.isError || !q.data) return <div className="note bad" role="alert"><span className="ico"><Icon name="alert" size={18} /></span><div>{t("loadError")}</div></div>;
  const e: EmployeeDetail = q.data;
  const manage = can("employees.manage");
  const stages = e.lifecycle.stages;
  const cur = phaseIndex(stages, e.lifecycle.phase);
  const rows: { type: string; label: string; d: DocStatus; svc: string; number: string }[] = [
    { type: "qid", label: t("doc.qid"), d: e.qid, svc: "rp-renew", number: e.qid_number },
    { type: "health-card", label: t("doc.health"), d: e.health_card, svc: "hc-renew", number: e.health_card_number },
    { type: "passport", label: t("doc.passport"), d: e.passport, svc: "rp-passport", number: e.passport_number },
  ];
  const docOf = (type: string) => e.documents.find((x) => x.document_type === type);
  const fail = (err: unknown) => toast.error(t("saveFailed"), isApiError(err) ? err.message : undefined);
  const saveExpiry = async (docId: number) => {
    setBusy(true);
    try {
      await employeesApi.setDocument(docId, { expiry_date: draft.expiry || null, number: draft.number });
      toast.success(t("saved"));
      setEditing(null);
      inv();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const upload = async (type: string, file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      await employeesApi.uploadDocument({ employeeId: e.id, documentType: type, file });
      toast.success(t("uploaded"));
      inv();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const read = async (docId: number) => {
    setBusy(true);
    try {
      const r = await employeesApi.extract(docId);
      const ex = r.fields.expiry_date ?? "";
      if (!ex && !r.fields.number) {
        toast.push({ tone: "warn", title: t("ocrNothing") });
        setEditing(docId);
        setDraft({ expiry: "", number: "" });
      } else {
        setEditing(docId);
        setDraft({ expiry: ex, number: r.fields.number ?? "" });
        toast.push({ tone: "info", title: t("ocrCheck") });
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const first = f.L(e.name).split(" ")[0] ?? "";
  const nextServices = e.lifecycle.next_services;
  return (
    <div className="dr-b" style={page ? { padding: 0, overflow: "visible" } : undefined}>
      <div>
        <div className="sec-t">{t("documents")}</div>
        {rows.map((r) => {
          const doc = docOf(r.type);
          const tone = r.d.days_left === null ? "info" : dayTone(r.d.days_left);
          return (
            <div key={r.type}>
              <div className="nx">
                <span className={`ib ${tone}`}><Icon name={DOC_ICON[r.type] ?? "file"} size={19} /></span>
                <div className="t">
                  <b>
                    {r.label} {r.number ? <span className="mono muted">{r.number}</span> : null}
                  </b>
                  <small>{r.d.expiry_date && r.d.days_left !== null ? `${f.date(r.d.expiry_date)} · ${f.whenTxt(r.d.days_left)}` : t("noExpiry")}</small>
                </div>
                {r.d.days_left !== null ? <DaysChip days={r.d.days_left} sm /> : null}
                {manage ? (
                  <Link className="btn soft sm" href={`/company/requests/new?svc=${r.svc}&emp=${e.id}`}>
                    {t("renew")}
                  </Link>
                ) : null}
              </div>
              {manage ? (
                <div className="row wrap" style={{ margin: "2px 0 10px", paddingInlineStart: 48 }}>
                  {doc ? (
                    <button type="button" className="linkbtn" onClick={() => { setEditing(doc.id); setDraft({ expiry: doc.expiry_date ?? "", number: doc.number }); }}>
                      {t("setExpiry")}
                    </button>
                  ) : null}
                  {doc && ocr ? (
                    <button type="button" className="linkbtn" onClick={() => void read(doc.id)} disabled={busy}>
                      {t("readFile")}
                    </button>
                  ) : null}
                  <label className="linkbtn" style={{ cursor: "pointer" }}>
                    {doc ? t("replaceFile") : t("uploadFile")}
                    <input type="file" hidden accept="application/pdf,image/jpeg,image/png" onChange={(ev) => void upload(r.type, ev.target.files?.[0])} aria-label={`${t("uploadFile")} ${r.label}`} />
                  </label>
                </div>
              ) : null}
              {doc && editing === doc.id ? (
                <div className="form-grid" style={{ margin: "0 0 12px", paddingInlineStart: 48 }}>
                  <label className="field"><span>{t("add.expiry")}</span><input className="input" type="date" value={draft.expiry} onChange={(ev) => setDraft((d) => ({ ...d, expiry: ev.target.value }))} /></label>
                  <label className="field"><span>{t("add.number")}</span><input className="input" dir="ltr" value={draft.number} onChange={(ev) => setDraft((d) => ({ ...d, number: ev.target.value }))} /></label>
                  <div className="row full">
                    <Button size="sm" loading={busy} onClick={() => void saveExpiry(doc.id)}>{t("save")}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{t("cancel")}</Button>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <div>
        <div className="sec-t">{t("lifecycle")}</div>
        <ol className="lcbar mini">
          {stages.map((p, i) => (
            <li key={p.id}>
              <span className={i === cur ? "cur" : ""} aria-current={i === cur ? "step" : undefined}>
                <span className="n">{i < cur ? <Icon name="check" size={12} /> : f.num(i + 1)}</span>
                <b>{f.L(p.name)}</b>
              </span>
            </li>
          ))}
        </ol>
        {nextServices.length ? (
          <>
            <p className="small muted" style={{ margin: "10px 0 8px" }}>{t("nextFor", { name: first })}</p>
            <div className="row wrap">
              {nextServices.map((sid) => (
                <Link key={sid} className="btn soft sm" href={`/company/requests/new?svc=${sid}&emp=${e.id}`}>
                  <Icon name="plus" size={14} />
                  {f.L(cat.byId.get(sid)?.name) || sid}
                </Link>
              ))}
            </div>
          </>
        ) : null}
      </div>
      <div>
        <div className="sec-t">{t("history")}</div>
        {hist.data && hist.data.length ? (
          hist.data.map((r) => (
            <Link key={r.ref} className="nx" style={{ color: "inherit", textDecoration: "none" }} href={`/company/requests/${r.ref}`}>
              <span className="ib"><Icon name="file" size={18} /></span>
              <div className="t">
                <b>{f.L(requestTitle(r))}</b>
                <small>{r.ref} · {f.date(r.opened_at)}</small>
              </div>
              <Chip tone={r.status === "done" ? "ok" : r.status === "needs-docs" ? "warn" : "info"} sm>{t(`reqStatus.${r.status}`)}</Chip>
            </Link>
          ))
        ) : (
          <p className="muted small">{t("noRequests")}</p>
        )}
      </div>
      {manage ? (
        <div className="note">
          <span className="ico"><Icon name="link" size={18} /></span>
          <div>
            <b>{t("link.noteTitle")}</b>
            {t("link.noteText", { name: first })}
          </div>
        </div>
      ) : null}
      {manage ? (
        <div className="dr-f" style={page ? { padding: 0, border: 0 } : undefined}>
          <button type="button" className="btn soft" onClick={() => setLinkFor(true)} data-testid="selflink">
            <Icon name="link" size={16} />
            {t("link.send")}
          </button>
          <Link className="btn primary" href={`/company/requests/new?svc=rp-renew&emp=${e.id}`}>
            {t("renewQid")}
          </Link>
        </div>
      ) : null}
      <SelfLinkDialog employee={linkFor ? e : null} onClose={() => setLinkFor(false)} />
    </div>
  );
}
