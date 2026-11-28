"use client";
import { useId, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { useCan, useCompany } from "../CompanyProvider";
import { CDialog, Chip, EmptyBlock, ErrorBlock, LoadingBlock, Seg, useFmt, type ChipTone } from "../kit";
import { fetchBlob, saveBlob } from "../money/api";
import { declineSignature, getCertificate, getSignature, listSignatures, requestSignature, signatureImageUrl, signSignature, type Signature, type SignatureStatus } from "./api";

const TONE: Record<SignatureStatus, ChipTone> = { pending: "warn", signed: "ok", declined: "bad", cancelled: "plain", expired: "plain" };
const QID = /^\d{11}$/;

/** Drawn signature: a canvas that records pointer strokes. Typing the name is the keyboard and screen reader alternative (always offered). */
function SignaturePad({ onChange, label, clearLabel, hint }: { onChange: (png: string | null) => void; label: string; clearLabel: string; hint: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [dirty, setDirty] = useState(false);
  const pt = (e: RPointerEvent<HTMLCanvasElement>) => {
    const c = ref.current as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  const ctx = () => {
    const c = ref.current;
    const x = c?.getContext("2d") ?? null;
    if (x) {
      x.lineWidth = 3.2;
      x.lineCap = "round";
      x.lineJoin = "round";
      x.strokeStyle = "#1d1d22";
    }
    return x;
  };
  const down = (e: RPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawing.current = true;
    last.current = pt(e);
    const c = ctx();
    if (c && last.current) {
      c.beginPath();
      c.arc(last.current.x, last.current.y, 1.6, 0, Math.PI * 2);
      c.fillStyle = "#1d1d22";
      c.fill();
    }
  };
  const move = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const c = ctx();
    const p = pt(e);
    if (c && last.current) {
      c.beginPath();
      c.moveTo(last.current.x, last.current.y);
      c.lineTo(p.x, p.y);
      c.stroke();
    }
    last.current = p;
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    setDirty(true);
    onChange(ref.current ? ref.current.toDataURL("image/png") : null);
  };
  const clear = () => {
    const c = ref.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setDirty(false);
    onChange(null);
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <canvas
        ref={ref}
        width={720}
        height={216}
        role="img"
        aria-label={label}
        data-testid="sig-canvas"
        data-dirty={dirty ? "1" : "0"}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{ width: "100%", aspectRatio: "10 / 3", background: "#fff", border: "1px dashed var(--line-2, var(--line))", borderRadius: "var(--r-md, 12px)", touchAction: "none", cursor: "crosshair", display: "block" }}
      />
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <small className="muted">{hint}</small>
        <Button variant="ghost" size="sm" onClick={clear} disabled={!dirty}>{clearLabel}</Button>
      </div>
    </div>
  );
}

function useSigLabels() {
  const t = useTranslations("company.trust.sign");
  return {
    status: (s: SignatureStatus) => t(`status.${s}`),
    kind: (k: string) => (t.has(`kind.${k}`) ? t(`kind.${k}` as never) : k),
  };
}

function useSigErrorMessage() {
  const t = useTranslations("company.trust.sign");
  return (e: unknown): string => {
    if (isApiError(e)) {
      if (t.has(`err.${e.code}`)) return t(`err.${e.code}` as never);
      if (e.message) return e.message;
    }
    return t("err.generic");
  };
}

/** "Authorisations and e-signature" block of the documents screen. */
export function SignaturesSection() {
  const t = useTranslations("company.trust.sign");
  const f = useFmt();
  const can = useCan();
  const L = useSigLabels();
  const [filter, setFilter] = useState<"all" | "pending" | "signed">("all");
  const [request, setRequest] = useState(false);
  const [sign, setSign] = useState<Signature | null>(null);
  const [decline, setDecline] = useState<Signature | null>(null);
  const [view, setView] = useState<Signature | null>(null);
  const q = useQuery({ queryKey: ["company", "signatures"], queryFn: ({ signal }) => listSignatures("", signal), enabled: can("signatures.view") });
  if (!can("signatures.view")) return null;
  const rows = q.data ?? [];
  const shown = rows.filter((r) => (filter === "all" ? true : filter === "pending" ? r.status === "pending" : r.status === "signed"));
  const pending = rows.filter((r) => r.status === "pending").length;
  return (
    <section aria-labelledby="esign-h" data-testid="esign">
      <div className="sec-t">
        <span id="esign-h">{t("title")}</span>
        {can("signatures.sign") ? (
          <Button variant="soft" size="sm" icon="plus" onClick={() => setRequest(true)} data-testid="esign-request">
            {t("request")}
          </Button>
        ) : null}
      </div>
      {!can("signatures.sign") ? (
        <div className="note" style={{ marginBottom: 12 }}>
          <span className="ico"><Icon name="lock" size={18} /></span>
          <div>{t("readOnly")}</div>
        </div>
      ) : null}
      {rows.length > 0 ? (
        <div className="row wrap" style={{ marginBottom: 12 }}>
          <Seg
            value={filter}
            onChange={setFilter}
            label={t("filters")}
            options={[
              { id: "all", label: t("filterAll"), n: rows.length },
              { id: "pending", label: t("filterPending"), n: pending },
              { id: "signed", label: t("filterSigned"), n: rows.filter((r) => r.status === "signed").length },
            ]}
          />
        </div>
      ) : null}
      {q.isLoading ? <LoadingBlock rows={2} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {q.data && rows.length === 0 ? (
        <div style={{ marginBottom: 24 }}>
          <EmptyBlock
            icon="stamp"
            title={t("emptyTitle")}
            text={t("emptyText")}
            action={can("signatures.sign") ? <Button icon="stamp" onClick={() => setRequest(true)}>{t("request")}</Button> : undefined}
          />
        </div>
      ) : null}
      {rows.length > 0 && shown.length === 0 ? <p className="muted small" style={{ marginBottom: 24 }}>{t("noMatch")}</p> : null}
      {shown.length > 0 ? (
        <ul className="stack" style={{ margin: "0 0 24px", padding: 0, listStyle: "none" }} data-testid="esign-list">
          {shown.map((s) => (
            <li key={s.ref} className="sig" data-testid={`sig-${s.ref}`}>
              <span className="ico-b"><Icon name="stamp" size={20} /></span>
              <div className="grow">
                <b>{f.L(s.title)}</b>
                <br />
                <span className="small muted">
                  {s.status === "signed"
                    ? t("signedLine", { name: s.signer?.name ?? "", date: f.date(s.signed_at), until: s.valid_until ? f.date(s.valid_until) : "" })
                    : s.status === "pending"
                      ? t("pendingLine", { date: f.date(s.requested_at), expires: s.expires_at ? f.date(s.expires_at) : "" })
                      : t("closedLine", { date: f.date(s.decided_at ?? s.requested_at) })}
                  {s.status === "pending" && !s.can_sign ? ` · ${s.designated_signer ? t("onlyDesignated", { name: s.designated_signer.name }) : t("onlyOwner")}` : ""}
                  {s.status === "declined" && s.decided_reason ? ` · ${s.decided_reason}` : ""}
                </span>
              </div>
              <Chip tone={TONE[s.status]}>{L.status(s.status)}</Chip>
              <div className="row wrap" style={{ gap: 6 }}>
                {s.status === "pending" && s.can_sign && can("signatures.sign") ? (
                  <>
                    <Button size="sm" icon="stamp" onClick={() => setSign(s)} data-testid={`sign-${s.ref}`}>{t("signNow")}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setDecline(s)}>{t("decline")}</Button>
                  </>
                ) : null}
                <Button size="sm" variant="ghost" icon="eye" onClick={() => setView(s)} aria-label={t("viewFor", { title: f.L(s.title) })}>
                  {t("view")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {request ? <RequestDialog onClose={() => setRequest(false)} /> : null}
      {sign ? <SignDialog sig={sign} onClose={() => setSign(null)} /> : null}
      {decline ? <DeclineDialog sig={decline} onClose={() => setDecline(null)} /> : null}
      {view ? <ViewDialog sig={view} onClose={() => setView(null)} /> : null}
    </section>
  );
}

function RequestDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("company.trust.sign");
  const toast = useToast();
  const qc = useQueryClient();
  const errMsg = useSigErrorMessage();
  const [kind, setKind] = useState<"poa" | "authorisation">("poa");
  const name = useId();
  const m = useMutation({
    mutationFn: () => requestSignature(kind),
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ["company", "signatures"] });
      toast.success(t("requested", { ref: s.ref }));
      onClose();
    },
    onError: (e) => toast.error(t("requestFailed"), errMsg(e)),
  });
  return (
    <CDialog
      open
      onClose={onClose}
      title={t("requestTitle")}
      description={t("requestDesc")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} data-testid="esign-request-go">{t("requestGo")}</Button>
        </>
      }
    >
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="sr-only">{t("requestKind")}</legend>
        {(["poa", "authorisation"] as const).map((k) => (
          <label key={k} className="row" style={{ gap: 12, alignItems: "flex-start", padding: 12, border: "1px solid var(--line)", borderRadius: "var(--r-md, 12px)", cursor: "pointer" }}>
            <input type="radio" name={name} value={k} checked={kind === k} onChange={() => setKind(k)} style={{ marginTop: 4 }} />
            <span>
              <b>{t(`kind.${k}`)}</b>
              <br />
              <span className="small muted">{t(`kindDesc.${k}`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="small muted" style={{ marginTop: 12 }}>{t("legalNote")}</p>
    </CDialog>
  );
}

function SignDialog({ sig, onClose }: { sig: Signature; onClose: () => void }) {
  const t = useTranslations("company.trust.sign");
  const f = useFmt();
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const errMsg = useSigErrorMessage();
  const detail = useQuery({ queryKey: ["company", "signature", sig.ref], queryFn: ({ signal }) => getSignature(sig.ref, signal) });
  const [method, setMethod] = useState<"typed" | "drawn">("typed");
  const [typed, setTyped] = useState("");
  const [png, setPng] = useState<string | null>(null);
  const [name, setName] = useState(user?.name ?? "");
  const [idType, setIdType] = useState<"qid" | "passport">("qid");
  const [idNumber, setIdNumber] = useState("");
  const [accept, setAccept] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState("");
  const firstErr = useRef<HTMLDivElement>(null);
  const hash = detail.data?.content_sha256 ?? sig.content_sha256;

  const m = useMutation({
    mutationFn: () =>
      signSignature(sig.ref, {
        method,
        ...(method === "drawn" ? { signature: png as string } : { typed_name: typed.trim() }),
        signer_name: name.trim(),
        id_type: idType,
        id_number: idNumber.trim(),
        accept: true,
        document_hash: hash,
      }),
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ["company", "signatures"] });
      void qc.invalidateQueries({ queryKey: ["company", "signature", sig.ref] });
      toast.success(t("signedToast"), t("signedToastText", { until: s.valid_until ? f.date(s.valid_until) : "" }));
      onClose();
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      setBanner(errMsg(e));
      if (isApiError(e) && ["document_changed", "already_signed", "signature_closed"].includes(e.code)) {
        void qc.invalidateQueries({ queryKey: ["company", "signatures"] });
        void detail.refetch();
      }
    },
  });
  const submit = () => {
    const err: Record<string, string> = {};
    if (method === "typed" && typed.trim().length < 3) err.typed_name = t("errTyped");
    if (method === "drawn" && !png) err.signature = t("errDrawn");
    if (name.trim().length < 3) err.signer_name = t("errName");
    if (idType === "qid" ? !QID.test(idNumber.trim()) : idNumber.trim().length < 5) err.id_number = idType === "qid" ? t("errQid") : t("errPassport");
    if (!accept) err.accept = t("errAccept");
    setErrors(err);
    setBanner("");
    if (Object.keys(err).length === 0) m.mutate();
    else setTimeout(() => firstErr.current?.focus(), 0);
  };
  const bad = (k: string) => (errors[k] ? { "aria-invalid": true, "aria-describedby": `sg-${k}` } : {});
  const msg = (k: string) => (errors[k] ? <small id={`sg-${k}`} role="alert" style={{ color: "var(--bad)" }}>{errors[k]}</small> : null);
  return (
    <CDialog
      open
      wide
      onClose={onClose}
      dismissOnScrim={false}
      title={t("signTitle")}
      description={f.L(sig.title)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={submit} loading={m.isPending} disabled={!detail.data} icon="stamp" data-testid="sign-submit">{t("signAndSend")}</Button>
        </>
      }
    >
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {detail.isLoading ? <LoadingBlock rows={2} /> : null}
        {detail.isError ? <ErrorBlock onRetry={() => void detail.refetch()} /> : null}
        {detail.data ? (
          <div className="paper" style={{ padding: 22, boxShadow: "none" }} tabIndex={0} role="region" aria-label={t("documentText")} data-testid="sign-body">
            <h3 style={{ fontSize: 18 }}>{f.L(detail.data.title)}</h3>
            <div className="rule" />
            <p className="small" style={{ lineHeight: 1.7, whiteSpace: "pre-wrap", maxHeight: 260, overflow: "auto", margin: 0 }}>{f.L(detail.data.body)}</p>
          </div>
        ) : null}
        <p className="small muted" style={{ margin: 0 }}>
          {t("hashLabel")}: <code dir="ltr" data-testid="sign-hash" style={{ overflowWrap: "anywhere" }}>{hash}</code>
        </p>
        {banner ? (
          <div className="note bad" role="alert" ref={firstErr} tabIndex={-1}>
            <span className="ico"><Icon name="alert" size={18} /></span>
            <div>{banner}</div>
          </div>
        ) : null}

        <Seg value={method} onChange={setMethod} label={t("method")} options={[{ id: "typed", label: t("methodTyped") }, { id: "drawn", label: t("methodDrawn") }]} />
        {method === "typed" ? (
          <label className="field">
            <span>{t("typedLabel")}</span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" {...bad("typed_name")} data-testid="sign-typed" />
            {msg("typed_name")}
            <div className="signpad" aria-hidden="true" data-testid="sign-preview">{typed || " "}</div>
          </label>
        ) : (
          <div className="field">
            <span>{t("drawLabel")}</span>
            <SignaturePad onChange={setPng} label={t("canvasLabel")} clearLabel={t("clear")} hint={t("canvasHint")} />
            {msg("signature")}
          </div>
        )}

        <div className="g12" style={{ gap: 12 }}>
          <label className="field s12">
            <span>{t("signerName")}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" {...bad("signer_name")} data-testid="sign-name" />
            {msg("signer_name")}
          </label>
          <label className="field s5">
            <span>{t("idType")}</span>
            <select className="input" value={idType} onChange={(e) => setIdType(e.target.value as "qid" | "passport")} data-testid="sign-idtype">
              <option value="qid">{t("idQid")}</option>
              <option value="passport">{t("idPassport")}</option>
            </select>
          </label>
          <label className="field s7">
            <span>{t("idNumber")}</span>
            <input className="input" dir="ltr" inputMode={idType === "qid" ? "numeric" : "text"} value={idNumber} onChange={(e) => setIdNumber(e.target.value)} autoComplete="off" {...bad("id_number")} data-testid="sign-idnumber" />
            {msg("id_number")}
          </label>
        </div>
        <div>
          <label className="row" style={{ gap: 10, alignItems: "flex-start" }}>
            <input type="checkbox" className="cb" checked={accept} onChange={(e) => setAccept(e.target.checked)} style={{ marginTop: 3 }} {...bad("accept")} data-testid="sign-accept" />
            <span className="small">{t("accept")}</span>
          </label>
          {msg("accept")}
        </div>
      </form>
    </CDialog>
  );
}

function DeclineDialog({ sig, onClose }: { sig: Signature; onClose: () => void }) {
  const t = useTranslations("company.trust.sign");
  const f = useFmt();
  const toast = useToast();
  const qc = useQueryClient();
  const errMsg = useSigErrorMessage();
  const [reason, setReason] = useState("");
  const m = useMutation({
    mutationFn: () => declineSignature(sig.ref, reason.trim()),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["company", "signatures"] });
      toast.success(t("declinedToast"));
      onClose();
    },
    onError: (e) => toast.error(t("declineFailed"), errMsg(e)),
  });
  return (
    <CDialog
      open
      onClose={onClose}
      dismissOnScrim={false}
      title={t("declineTitle")}
      description={f.L(sig.title)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button variant="danger" onClick={() => m.mutate()} loading={m.isPending} data-testid="decline-go">{t("declineGo")}</Button>
        </>
      }
    >
      <label className="field">
        <span>{t("declineReason")}</span>
        <textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <p className="small muted" style={{ marginTop: 8 }}>{t("declineNote")}</p>
    </CDialog>
  );
}

function ViewDialog({ sig, onClose }: { sig: Signature; onClose: () => void }) {
  const t = useTranslations("company.trust.sign");
  const f = useFmt();
  const toast = useToast();
  const { companyId } = useCompany();
  const L = useSigLabels();
  const q = useQuery({ queryKey: ["company", "signature", sig.ref], queryFn: ({ signal }) => getSignature(sig.ref, signal) });
  const s = q.data ?? sig;
  const signed = s.status === "signed";
  const ver = s.evidence?.verification;
  const run = async (what: "record" | "cert" | "image") => {
    try {
      if (what === "record") {
        const blob = await fetchBlob(`/signatures/${encodeURIComponent(s.ref)}/record/`, { lang: f.ar ? "ar" : "en" }, companyId);
        const url = URL.createObjectURL(new Blob([blob], { type: "text/html" }));
        const w = window.open(url, "_blank");
        if (!w) saveBlob(`${s.ref}.html`, blob);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else if (what === "cert") {
        const c = await getCertificate(s.ref);
        saveBlob(`${s.ref}-certificate.json`, new Blob([JSON.stringify(c, null, 2)], { type: "application/json" }));
      } else {
        const r = await signatureImageUrl(s.ref);
        window.open(r.url, "_blank", "noopener,noreferrer");
      }
    } catch (e) {
      toast.error(t("openFailed"), isApiError(e) ? e.message : undefined);
    }
  };
  return (
    <CDialog open wide onClose={onClose} title={f.L(s.title)} description={`${s.ref} · ${L.kind(s.kind)}`} footer={<Button onClick={onClose}>{t("close")}</Button>}>
      <div className="stack" data-testid="sig-detail">
        <div className="row wrap" style={{ gap: 8 }}>
          <Chip tone={TONE[s.status]}>{L.status(s.status)}</Chip>
          {signed && ver ? <Chip tone={ver.valid ? "ok" : "bad"}>{ver.valid ? t("verified") : t("notVerified")}</Chip> : null}
        </div>
        {q.isLoading ? <LoadingBlock rows={2} /> : null}
        {q.data?.body ? (
          <div className="paper" style={{ padding: 18, boxShadow: "none" }}>
            <p className="small" style={{ lineHeight: 1.7, whiteSpace: "pre-wrap", maxHeight: 220, overflow: "auto", margin: 0 }} tabIndex={0}>{f.L(q.data.body)}</p>
          </div>
        ) : null}
        <dl className="stack small" style={{ margin: 0 }}>
          <Row k={t("requestedBy")} v={`${s.requested_by.name ?? ""} · ${f.date(s.requested_at)}`} />
          {s.status === "pending" && s.expires_at ? <Row k={t("expires")} v={f.date(s.expires_at)} /> : null}
          {s.designated_signer ? <Row k={t("designated")} v={s.designated_signer.name} /> : null}
          {signed && s.signer ? (
            <>
              <Row k={t("signedBy")} v={`${s.signer.name} (${s.signer.role})`} />
              <Row k={t("signedAt")} v={f.date(s.signed_at, "long")} />
              <Row k={t("validUntil")} v={f.date(s.valid_until)} />
              <Row k={t("identity")} v={`${s.signer.id_type === "qid" ? t("idQid") : t("idPassport")} ${s.signer.id_number}`} mono />
              <Row k={t("methodLabel")} v={s.method === "drawn" ? t("methodDrawn") : t("methodTyped")} />
            </>
          ) : null}
          {s.status === "declined" || s.status === "cancelled" ? <Row k={t("reason")} v={s.decided_reason ?? t("noReason")} /> : null}
          <Row k={t("hashLabel")} v={s.content_sha256} mono />
          {signed && s.record_sha256 ? <Row k={t("recordHash")} v={s.record_sha256} mono /> : null}
        </dl>
        {ver ? (
          <div>
            <div className="sec-t" style={{ marginTop: 4 }}><span>{t("checks")}</span></div>
            <ul className="row wrap" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
              {Object.entries(ver.checks).map(([k, ok]) => (
                <li key={k}>
                  <Chip tone={ok ? "ok" : "bad"}>{t.has(`check.${k}`) ? t(`check.${k}` as never) : k}: {ok ? t("pass") : t("fail")}</Chip>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {signed ? (
          <div className="row wrap" style={{ gap: 8 }}>
            <Button variant="soft" size="sm" icon="file" onClick={() => void run("record")} data-testid="sig-record">{t("openRecord")}</Button>
            <Button variant="ghost" size="sm" icon="download" onClick={() => void run("cert")} data-testid="sig-cert">{t("downloadCert")}</Button>
            {s.method === "drawn" ? <Button variant="ghost" size="sm" icon="download" onClick={() => void run("image")}>{t("downloadImage")}</Button> : null}
          </div>
        ) : null}
      </div>
    </CDialog>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
      <dt className="muted">{k}</dt>
      <dd style={{ margin: 0, overflowWrap: "anywhere", textAlign: "end" }} dir={mono ? "ltr" : undefined} className={mono ? "mono" : undefined}>{v}</dd>
    </div>
  );
}
