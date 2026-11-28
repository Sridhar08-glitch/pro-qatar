"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { Input, Select, Textarea } from "@/components/ui/forms/Input";
import type { Tone } from "@/config/constants";
import * as A from "./api";
import { Callout, PageHead, Panel, QueryBoundary, ReasonDialog, Seg, css as s, useCan, useLoc, useNotify } from "./kit";

const KINDS = ["poa", "authorisation", "engagement", "other"] as const;
const OWN_TEXT = new Set(["engagement", "other"]);
const STATUS_TONE: Record<string, Tone> = { pending: "warn", signed: "ok", declined: "bad", cancelled: "neutral", expired: "neutral" };
const CHECKS = ["content", "record", "seal", "signature_image"] as const;

export function SigStatus({ status }: { status: string }) {
  const t = useTranslations("staff.signatures");
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{t(`st_${status}` as "st_signed")}</Badge>;
}

/** Signature requests: staff.signatures.view lists, staff.signatures.manage (senior officer and up) creates, cancels and reminds. */
export function SignaturesList() {
  const t = useTranslations("staff.signatures");
  const tc = useTranslations("staff.common");
  const { d } = useLoc();
  const router = useRouter();
  const canManage = useCan("assign");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [create, setCreate] = useState(false);
  const query = useQuery({ queryKey: ["staff", "signatures", status, kind, q], queryFn: ({ signal }) => A.listSignatures({ status: status || undefined, kind: kind || undefined, q: q.trim() || undefined }, signal), placeholderData: (p) => p });
  const rows = query.data?.results ?? [];
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={canManage ? <Button icon="plus" onClick={() => setCreate(true)}>{t("new")}</Button> : undefined} />
      <Panel flush>
        <div className={s.toolbar} style={{ paddingTop: 14 }}>
          <div className={s.toolbarGrow}><Input label={t("search")} type="search" icon="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} /></div>
          <Select label={t("status")} value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: "", label: tc("all") }, ...["pending", "signed", "declined", "cancelled", "expired"].map((v) => ({ value: v, label: t(`st_${v}` as "st_signed") }))]} />
          <Select label={t("kind")} value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: "", label: tc("all") }, ...KINDS.map((v) => ({ value: v, label: t(`k_${v}` as "k_poa") }))]} />
        </div>
        <QueryBoundary q={query} rows={4}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="stamp" title={t("emptyTitle")} text={canManage ? t("emptyText") : t("emptyTextRead")} /></div> : (
            <div className={s.tableWrap} tabIndex={0}>
              <table className={s.tbl}>
                <caption className={s.sr}>{t("title")}</caption>
                <thead><tr><th scope="col">{t("ref")}</th><th scope="col">{t("kind")}</th><th scope="col">{t("client")}</th><th scope="col">{t("status")}</th><th scope="col">{t("requested")}</th><th scope="col">{t("expires")}</th><th scope="col">{t("signer")}</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.ref} className={s.click} onClick={() => router.push(`/staff/signatures/${r.ref}`)}>
                      <td><Link className={`${s.lnk} ${s.mono}`} href={`/staff/signatures/${r.ref}`} onClick={(e) => e.stopPropagation()}>{r.ref}</Link></td>
                      <td>{t(`k_${r.kind}` as "k_poa")}</td>
                      <td>{r.owner.type === "company" ? <Link className={s.lnk} href={`/staff/companies/${r.owner.id}`} onClick={(e) => e.stopPropagation()}>{r.owner.name}</Link> : r.owner.name}</td>
                      <td><SigStatus status={r.status} /></td>
                      <td>{d(r.requested_at)}</td>
                      <td>{r.status === "pending" ? d(r.expires_at) : "-"}</td>
                      <td>{r.signer?.name ?? r.designated_signer?.name ?? <span className={s.muted}>{t("anyOwner")}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className={s.tfoot}><span>{t("count", { n: query.data?.count ?? 0 })}</span></div>
        </QueryBoundary>
      </Panel>
      {create ? <NewSignatureDialog onClose={() => setCreate(false)} /> : null}
    </div>
  );
}

/** Create a signature request for a company or an individual: kind, designated signer (company owner/admin) and expiry. */
export function NewSignatureDialog({ onClose, preset }: { onClose: () => void; preset?: { company?: number } }) {
  const t = useTranslations("staff.signatures");
  const tc = useTranslations("staff.common");
  const tn = useTranslations("staff.newRequest");
  const router = useRouter();
  const qc = useQueryClient();
  const { bi } = useLoc();
  const { ok, fail } = useNotify();
  const [owner, setOwner] = useState<"company" | "individual">("company");
  const [find, setFind] = useState("");
  const [client, setClient] = useState(preset?.company ? String(preset.company) : "");
  const [kind, setKind] = useState<string>("poa");
  const [signer, setSigner] = useState("");
  const [days, setDays] = useState("14");
  const [months, setMonths] = useState("");
  const [scope, setScope] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const companies = useQuery({ queryKey: ["staff", "newreq", "companies", find], queryFn: ({ signal }) => A.listCompanies({ q: find.trim() || undefined, page_size: 100 }, signal), enabled: owner === "company" && !preset?.company, placeholderData: (p) => p });
  const people = useQuery({ queryKey: ["staff", "newreq", "individuals", find], queryFn: ({ signal }) => A.searchIndividuals(find.trim(), signal), enabled: owner === "individual", placeholderData: (p) => p });
  const company360 = useQuery({ queryKey: ["staff", "company", client], queryFn: ({ signal }) => A.getCompany(client, signal), enabled: owner === "company" && !!client });
  const signers = (company360.data?.members ?? []).filter((m) => m.active && (m.role === "owner" || m.role === "admin"));
  const own = OWN_TEXT.has(kind);
  const clientOptions = owner === "company"
    ? (preset?.company && company360.data ? [{ value: String(preset.company), label: bi(company360.data.company.name) }] : (companies.data?.results ?? []).map((c) => ({ value: String(c.id), label: bi(c.name) })))
    : (people.data?.results ?? []).map((p) => ({ value: String(p.id), label: bi(p.name) }));
  const nDays = Number(days), nMonths = Number(months);
  const valid = !!client && nDays >= 1 && nDays <= 90 && (!months || (nMonths >= 1 && nMonths <= 60)) && (!own || (titleEn.trim().length > 1 && bodyEn.trim().length > 9));
  const submit = useMutation({
    mutationFn: () => A.createSignature({
      kind, ...(owner === "company" ? { company: Number(client) } : { individual: Number(client) }), expires_in_days: nDays,
      ...(owner === "company" && signer ? { designated_signer: Number(signer) } : {}), ...(months ? { valid_months: nMonths } : {}),
      ...(own ? { title_en: titleEn.trim(), title_ar: titleAr.trim() || undefined, body_en: bodyEn.trim(), body_ar: bodyAr.trim() || undefined } : scope.trim() ? { scope: scope.trim() } : {}),
    }),
    onSuccess: (r) => { ok(t("created", { ref: r.ref })); void qc.invalidateQueries({ queryKey: ["staff", "signatures"] }); onClose(); router.push(`/staff/signatures/${r.ref}`); },
    onError: fail,
  });
  return (
    <Dialog open onClose={onClose} title={t("newTitle")} description={t("newHelp")} wide dismissOnScrim={false}
      footer={<><Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button loading={submit.isPending} disabled={!valid} onClick={() => submit.mutate()}>{t("send")}</Button></>}>
      <div className={s.form}>
        {preset?.company ? null : (
          <>
            <Seg label={tn("clientType")} value={owner} onChange={(v) => { setOwner(v); setClient(""); setSigner(""); setFind(""); }} options={[["company", tn("company")], ["individual", tn("individual")]]} />
            <Input label={tn("find")} type="search" icon="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={owner === "company" ? tn("findCompany") : tn("findIndividual")} />
          </>
        )}
        <Select label={owner === "company" ? tn("company") : tn("individual")} value={client} onChange={(e) => { setClient(e.target.value); setSigner(""); }} placeholder={tc("choose")} options={clientOptions} required disabled={!!preset?.company} />
        <Select label={t("kind")} value={kind} onChange={(e) => setKind(e.target.value)} options={KINDS.map((v) => ({ value: v, label: t(`k_${v}` as "k_poa") }))} hint={t(`kh_${kind}` as "kh_poa")} />
        {own ? (
          <>
            <div className={s.fgrid}>
              <Input label={t("titleEn")} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} maxLength={200} required />
              <Input label={t("titleAr")} value={titleAr} onChange={(e) => setTitleAr(e.target.value)} dir="rtl" maxLength={200} optional />
            </div>
            <Textarea label={t("bodyEn")} value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} rows={5} required />
            <Textarea label={t("bodyAr")} value={bodyAr} onChange={(e) => setBodyAr(e.target.value)} rows={5} dir="rtl" optional />
          </>
        ) : (
          <>
            <Input label={t("scope")} hint={t("scopeHint")} value={scope} onChange={(e) => setScope(e.target.value)} maxLength={300} optional />
            <Callout tone="info">{t("legalNote")}</Callout>
          </>
        )}
        <div className={s.fgrid}>
          {owner === "company" ? (
            <Select label={t("designated")} hint={t("designatedHint")} value={signer} onChange={(e) => setSigner(e.target.value)} disabled={!client}
              options={[{ value: "", label: t("anyOwner") }, ...signers.map((m) => ({ value: String(m.id), label: `${m.name} (${m.role})` }))]} />
          ) : null}
          <Input label={t("expiresIn")} type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} hint={t("expiresHint")} />
          <Input label={t("validMonths")} type="number" min={1} max={60} value={months} onChange={(e) => setMonths(e.target.value)} optional />
        </div>
      </div>
    </Dialog>
  );
}

/** Signature requests of one company, on Company 360. */
export function CompanySignatures({ companyId }: { companyId: number }) {
  const t = useTranslations("staff.signatures");
  const { d } = useLoc();
  const canManage = useCan("assign");
  const [create, setCreate] = useState(false);
  const q = useQuery({ queryKey: ["staff", "signatures", "company", companyId], queryFn: ({ signal }) => A.listSignatures({ company: companyId }, signal) });
  const rows = q.data?.results ?? [];
  return (
    <Panel flush title={t("title")} right={canManage ? <Button size="sm" variant="soft" icon="plus" onClick={() => setCreate(true)}>{t("new")}</Button> : null}>
      <QueryBoundary q={q} rows={2}>
        {rows.length === 0 ? <div className={s.body}><EmptyState icon="stamp" title={t("emptyCompany")} /></div> : (
          <ul className={s.list}>{rows.map((r) => (<li key={r.ref}><div className={s.grow}><Link className={`${s.lnk} ${s.mono}`} href={`/staff/signatures/${r.ref}`}>{r.ref}</Link> · {t(`k_${r.kind}` as "k_poa")}<div className={`${s.small} ${s.muted}`}>{d(r.requested_at)}</div></div><SigStatus status={r.status} /></li>))}</ul>
        )}
      </QueryBoundary>
      {create ? <NewSignatureDialog preset={{ company: companyId }} onClose={() => setCreate(false)} /> : null}
    </Panel>
  );
}

export function SignatureView({ reference }: { reference: string }) {
  const t = useTranslations("staff.signatures");
  const { bi, d, locale } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canManage = useCan("assign");
  const [cancel, setCancel] = useState(false);
  const [cert, setCert] = useState<A.SignatureDetail | null>(null);
  const q = useQuery({ queryKey: ["staff", "signature", reference], queryFn: ({ signal }) => A.getSignature(reference, signal) });
  const remind = useMutation({ mutationFn: () => A.remindSignature(reference), onSuccess: (r) => ok(r.sent ? t("reminded", { n: r.sent }) : t("remindedNone")), onError: fail });
  const openRecord = useMutation({
    mutationFn: async () => { const blob = await A.fetchSignatureRecord(reference, locale); const url = URL.createObjectURL(blob); window.open(url, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(url), 60_000); },
    onError: fail,
  });
  const image = useMutation({ mutationFn: async () => { const r = await A.getSignatureImageUrl(reference); window.open(r.url, "_blank", "noopener"); }, onError: fail });
  const certificate = useMutation({ mutationFn: () => A.getCertificate(reference), onSuccess: setCert, onError: fail });
  if (q.isLoading || q.isError || !q.data) return <div className={s.page}><QueryBoundary q={q} rows={6}><span /></QueryBoundary></div>;
  const r = q.data;
  const v = r.evidence?.verification;
  const pending = r.status === "pending";
  return (
    <div className={s.page}>
      <PageHead crumbs={[{ label: t("title"), href: "/staff/signatures" }, { label: r.ref }]} title={<span className={s.who}>{bi(r.title)} <SigStatus status={r.status} /></span>} sub={t("subDetail", { ref: r.ref, kind: t(`k_${r.kind}` as "k_poa"), client: r.owner.name })}
        actions={<>
          {pending && canManage ? <Button variant="soft" icon="bell" loading={remind.isPending} onClick={() => remind.mutate()}>{t("remind")}</Button> : null}
          {pending && canManage ? <Button variant="danger" icon="x" onClick={() => setCancel(true)}>{t("cancel")}</Button> : null}
          {r.status === "signed" ? <Button variant="soft" icon="shield" loading={certificate.isPending} onClick={() => certificate.mutate()}>{t("certificate")}</Button> : null}
          {r.status === "signed" ? <Button variant="soft" icon="file" loading={openRecord.isPending} onClick={() => openRecord.mutate()}>{t("record")}</Button> : null}
        </>} />
      <div className={s.grid2}>
        <Panel title={t("details")}>
          <dl className={s.dl}>
            <dt>{t("client")}</dt><dd>{r.owner.type === "company" ? <Link className={s.lnk} href={`/staff/companies/${r.owner.id}`}>{r.owner.name}</Link> : r.owner.name}</dd>
            <dt>{t("kind")}</dt><dd>{t(`k_${r.kind}` as "k_poa")}</dd>
            <dt>{t("requested")}</dt><dd>{d(r.requested_at)}{r.requested_by.name ? ` · ${r.requested_by.name}` : ""}</dd>
            <dt>{t("expires")}</dt><dd>{d(r.expires_at)}</dd>
            <dt>{t("designated")}</dt><dd>{r.designated_signer?.name ?? t("anyOwner")}</dd>
            {r.valid_months ? (<><dt>{t("validMonths")}</dt><dd>{r.valid_months}</dd></>) : null}
            <dt>{t("contentHash")}</dt><dd className={s.hash} dir="ltr">{r.content_sha256}</dd>
            {r.decided_reason ? (<><dt>{t("reason")}</dt><dd>{r.decided_reason}</dd></>) : null}
          </dl>
        </Panel>
        <Panel title={t("signature")}>
          {r.status === "signed" && r.signer ? (
            <>
              <dl className={s.dl}>
                <dt>{t("signedBy")}</dt><dd>{r.signer.name} ({r.signer.role})</dd>
                <dt>{t("identity")}</dt><dd dir="ltr">{r.signer.id_type.toUpperCase()} {r.signer.id_number}</dd>
                <dt>{t("signedAt")}</dt><dd>{d(r.signed_at)}</dd>
                <dt>{t("validUntil")}</dt><dd>{d(r.valid_until)}</dd>
                <dt>{t("method")}</dt><dd>{r.method === "drawn" ? t("drawn") : t("typed")}</dd>
                {r.evidence ? (<><dt>{t("ip")}</dt><dd dir="ltr">{r.evidence.signer_ip ?? "-"}</dd></>) : null}
                <dt>{t("recordHash")}</dt><dd className={s.hash} dir="ltr">{r.record_sha256}</dd>
              </dl>
              {v ? (
                <div className={s.form} style={{ marginTop: 12 }}>
                  <Callout tone={v.valid ? "ok" : "bad"} icon={v.valid ? "check-circle" : "alert"}>{v.valid ? t("verified") : t("notVerified")}</Callout>
                  <ul className={s.chk}>{CHECKS.filter((c) => c in v.checks).map((c) => (<li key={c} className={s.checkRow}><span className={`${s.chkI} ${v.checks[c] ? s.ok : ""}`}><Icon name={v.checks[c] ? "check" : "x"} size={13} /></span>{t(`chk_${c}` as "chk_content")}</li>))}</ul>
                  <div><Button size="sm" variant="ghost" icon="eye" loading={image.isPending} onClick={() => image.mutate()}>{t("viewImage")}</Button></div>
                </div>
              ) : null}
            </>
          ) : (
            <p className={s.muted}>{pending ? t("waiting") : t(`ended_${r.status}` as "ended_declined")}</p>
          )}
        </Panel>
      </div>
      <Panel title={t("text")}>
        <pre className={s.sigBody} dir="auto">{bi(r.body)}</pre>
      </Panel>
      <ReasonDialog open={cancel} onClose={() => setCancel(false)} title={t("cancelTitle")} description={t("cancelHelp")} label={t("reason")} confirmLabel={t("cancel")} danger minLength={0}
        onConfirm={async (text) => { try { await A.cancelSignature(reference, text); ok(t("cancelled")); void qc.invalidateQueries({ queryKey: ["staff"] }); } catch (e) { fail(e); throw e; } }} />
      <Dialog open={!!cert} onClose={() => setCert(null)} title={t("certificate")} description={cert ? t("certHelp", { ref: cert.ref }) : undefined} wide footer={<Button variant="soft" onClick={() => setCert(null)}>{t("close")}</Button>}>
        {cert ? <pre className={s.sigBody} dir="ltr">{JSON.stringify({ ref: cert.ref, kind: cert.kind, owner: cert.owner, signer: cert.signer, method: cert.method, signed_at: cert.signed_at, valid_until: cert.valid_until, content_sha256: cert.content_sha256, record_sha256: cert.record_sha256, seal: cert.evidence?.seal, verification: cert.evidence?.verification }, null, 2)}</pre> : null}
      </Dialog>
    </div>
  );
}
