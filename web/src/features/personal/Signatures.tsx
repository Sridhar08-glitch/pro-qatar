"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { buildUrl } from "@/lib/api/client";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { tokenStore } from "@/lib/auth/token-store";
import { formatDate } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import * as p from "./api";
import type { Signature, SignatureStatus } from "./api";
import { useIndividual, useSignatures } from "./hooks";
import { Chip, ErrorBlock, Ico, Seg, Sheet, type Tone } from "./ui";

const TONE: Record<SignatureStatus, Tone> = { pending: "warn", signed: "ok", declined: "plain", cancelled: "plain", expired: "bad" };
const CANVAS_W = 600;
const CANVAS_H = 200;

/** Finger / mouse drawing area. Exposes the PNG data URL through `read`. Keyboard users use the Type option instead. */
function SignaturePad({ label, hint, clearLabel, onInk, padRef }: { label: string; hint: string; clearLabel: string; onInk: (has: boolean) => void; padRef: React.MutableRefObject<{ png: () => string | null } | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const ink = useRef(false);
  useEffect(() => {
    padRef.current = { png: () => (ink.current ? (canvas.current?.toDataURL("image/png") ?? null) : null) };
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (c && ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
    }
  }, [padRef]);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / (r.width || 1)) * CANVAS_W, y: ((e.clientY - r.top) / (r.height || 1)) * CANVAS_H };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    drawing.current = true;
    canvas.current?.setPointerCapture?.(e.pointerId);
    const { x, y } = pos(e);
    ctx.strokeStyle = "#1b1b1b";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
    if (!ink.current) {
      ink.current = true;
      onInk(true);
    }
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const up = () => {
    drawing.current = false;
  };
  const clear = () => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (c && ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ink.current = false;
    onInk(false);
  };
  return (
    <div className="sigpad-wrap">
      <canvas ref={canvas} className="sigpad" width={CANVAS_W} height={CANVAS_H} role="img" aria-label={label} data-testid="sig-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="tiny muted">{hint}</span>
        <button type="button" className="btn sm ghost" onClick={clear}>{clearLabel}</button>
      </div>
    </div>
  );
}

function SignSheet({ sig, onClose }: { sig: Signature; onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const ind = useIndividual();
  const detail = useQuery({ queryKey: ["signature", sig.ref], queryFn: ({ signal }) => p.getSignature(sig.ref, signal) });
  const full = detail.data ?? sig;
  const [method, setMethod] = useState<"drawn" | "typed">("drawn");
  const [name, setName] = useState(user?.name ?? "");
  const [typed, setTyped] = useState("");
  const [idType, setIdType] = useState<"qid" | "passport">("qid");
  const [idNumber, setIdNumber] = useState("");
  const [accept, setAccept] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const padRef = useRef<{ png: () => string | null } | null>(null);
  const prefilled = useRef(false);
  useEffect(() => {
    if (!prefilled.current && ind.data?.qid_number && idType === "qid" && !idNumber) {
      prefilled.current = true;
      setIdNumber(ind.data.qid_number.replace(/\D/g, "").slice(0, 11));
    }
  }, [ind.data, idType, idNumber]);
  const sign = useMutation({
    mutationFn: () =>
      p.signSignature(sig.ref, {
        method,
        signature: method === "drawn" ? (padRef.current?.png() ?? undefined) : undefined,
        typed_name: method === "typed" ? typed.trim() : undefined,
        signer_name: name.trim(),
        id_type: idType,
        id_number: idNumber.trim(),
        accept: true,
        document_hash: full.content_sha256,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["signatures"] });
      void qc.invalidateQueries({ queryKey: ["signature", sig.ref] });
      toast.success(t("sign.done"));
      onClose();
    },
    onError: (e) => {
      if (isApiError(e) && e.code === "document_changed") {
        void qc.invalidateQueries({ queryKey: ["signature", sig.ref] });
        setErrs({ _form: t("sign.changed") });
        return;
      }
      setErrs({ ...fieldErrors(e), _form: isApiError(e) ? e.message : t("common.failed") });
    },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (name.trim().length < 3) next.signer_name = t("sign.errName");
    if (idType === "qid" ? !/^\d{11}$/.test(idNumber) : idNumber.trim().length < 5) next.id_number = idType === "qid" ? t("sign.errIdQid") : t("sign.errIdPassport");
    if (method === "drawn" && !padRef.current?.png()) next.signature = t("sign.errDraw");
    if (method === "typed" && typed.trim().length < 3) next.typed_name = t("sign.errTyped");
    if (!accept) next.accept = t("sign.errAccept");
    setErrs(next);
    if (Object.keys(next).length === 0) sign.mutate();
  };
  const body = full.body ? pick(full.body, locale) : "";
  return (
    <Sheet title={t("sign.sheetTitle")} onClose={onClose} size="wide">
      <p className="small muted" style={{ marginTop: -6 }}>{pick(full.title, locale)} · {t("sign.reference", { ref: full.ref })}</p>
      <div className="sig-text" tabIndex={0} role="region" aria-label={t("sign.textLabel")} data-testid="sig-text">
        {detail.isLoading ? <span role="status">{t("common.loading")}</span> : body}
      </div>
      <div className="tiny muted" style={{ marginTop: 8 }}>
        {t("sign.fingerprint")}
        <div className="mono" dir="ltr" style={{ overflowWrap: "anywhere", textAlign: "start" }} data-testid="sig-hash">{full.content_sha256}</div>
        {t("sign.fingerprintHint")}
      </div>
      <form className="formgrid" onSubmit={submit} noValidate style={{ marginTop: 14 }}>
        <label className={`field ${errs.signer_name ? "invalid" : ""}`}>
          <span>{t("sign.signerName")}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={!!errs.signer_name} />
          {errs.signer_name ? <span className="err" role="alert" style={{ display: "block" }}>{errs.signer_name}</span> : null}
        </label>
        <div className="twocol">
          <label className="field">
            <span>{t("sign.idType")}</span>
            <select className="input" value={idType} onChange={(e) => { setIdType(e.target.value as "qid" | "passport"); setIdNumber(""); }}>
              <option value="qid">{t("sign.qid")}</option>
              <option value="passport">{t("sign.passport")}</option>
            </select>
          </label>
          <label className={`field ${errs.id_number ? "invalid" : ""}`}>
            <span>{t("sign.idNumber")}</span>
            <input className="input" value={idNumber} onChange={(e) => setIdNumber(idType === "qid" ? e.target.value.replace(/\D/g, "").slice(0, 11) : e.target.value.toUpperCase().slice(0, 20))} inputMode={idType === "qid" ? "numeric" : "text"} dir="ltr" style={{ textAlign: "start" }} autoComplete="off" aria-invalid={!!errs.id_number} />
            {idType === "qid" ? <span className="hint">{t("sign.qidHint")}</span> : null}
            {errs.id_number ? <span className="err" role="alert" style={{ display: "block" }}>{errs.id_number}</span> : null}
          </label>
        </div>
        <div>
          <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>{t("sign.method")}</div>
          <Seg value={method} onChange={setMethod} label={t("sign.method")} options={[{ value: "drawn", label: t("sign.draw") }, { value: "typed", label: t("sign.type") }]} />
        </div>
        {method === "drawn" ? (
          <div className={errs.signature ? "invalid" : ""}>
            <SignaturePad label={t("sign.canvasLabel")} hint={t("sign.drawHint")} clearLabel={t("sign.clear")} onInk={setHasInk} padRef={padRef} />
            {errs.signature && !hasInk ? <span className="err" role="alert" style={{ display: "block", color: "var(--bad)", fontWeight: 600, fontSize: 12.5 }}>{errs.signature}</span> : null}
          </div>
        ) : (
          <>
            <label className={`field ${errs.typed_name ? "invalid" : ""}`}>
              <span>{t("sign.typedName")}</span>
              <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" aria-invalid={!!errs.typed_name} data-testid="sig-typed" />
              {errs.typed_name ? <span className="err" role="alert" style={{ display: "block" }}>{errs.typed_name}</span> : null}
            </label>
            <div className="sigprev" dir="auto" aria-label={t("sign.preview")} role="img">{typed.trim() || " "}</div>
          </>
        )}
        <label className={`chk ${errs.accept ? "invalid" : ""}`}>
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} aria-invalid={!!errs.accept} data-testid="sig-accept" />
          <span>{t("sign.accept")}</span>
          {errs.accept ? <span className="err" role="alert" style={{ display: "block" }}>{errs.accept}</span> : null}
        </label>
        {errs._form ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{errs._form}</b></div></div> : null}
        <button type="submit" className="btn primary lg block" disabled={sign.isPending || detail.isLoading} data-testid="sig-submit">
          <Icon name="lock" size={18} /> {sign.isPending ? t("sign.signing") : t("sign.submit")}
        </button>
      </form>
    </Sheet>
  );
}

function DeclineSheet({ sig, onClose }: { sig: Signature; onClose: () => void }) {
  const t = useTranslations("personal");
  const toast = useToast();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const decline = useMutation({
    mutationFn: () => p.declineSignature(sig.ref, reason.trim()),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["signatures"] });
      toast.success(t("sign.declined"));
      onClose();
    },
    onError: (e) => toast.error(isApiError(e) ? e.message : t("common.failed")),
  });
  return (
    <Sheet title={t("sign.declineTitle")} onClose={onClose}>
      <p>{t("sign.declineText")}</p>
      <label className="field">
        <span>{t("sign.declineReason")}</span>
        <textarea className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      </label>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onClose}>{t("common.cancel")}</button>
        <button type="button" className="btn primary" onClick={() => decline.mutate()} disabled={decline.isPending} data-testid="sig-decline-confirm">{t("sign.declineConfirm")}</button>
      </div>
    </Sheet>
  );
}

function CertificateSheet({ sig, onClose }: { sig: Signature; onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const q = useQuery({ queryKey: ["signature-cert", sig.ref], queryFn: ({ signal }) => p.getCertificate(sig.ref, signal) });
  const c = q.data;
  const ver = c?.verification ?? c?.evidence?.verification;
  const checks = Object.entries(ver?.checks ?? {});
  return (
    <Sheet title={t("sign.certTitle")} onClose={onClose}>
      {q.isLoading ? <p role="status">{t("common.loading")}</p> : null}
      {q.isError ? <p role="alert">{t("common.loadError")}</p> : null}
      {c ? (
        <>
          {ver ? (
            <div className={`banner ${ver.valid ? "ok" : "bad"}`} role="status" style={{ margin: 0 }} data-testid="sig-verified">
              <span className="ic"><Icon name={ver.valid ? "shield" : "alert"} size={22} /></span>
              <div className="grow"><b>{ver.valid ? t("sign.verified") : t("sign.notVerified")}</b></div>
            </div>
          ) : null}
          <p className="small muted" style={{ margin: 0 }}>{pick(c.title, locale)} · {c.ref}</p>
          <div className="kv"><span>{t("sign.certSigner")}</span><span>{c.signer?.name}</span></div>
          <div className="kv"><span>{t("sign.idNumber")}</span><span dir="ltr" className="mono">{c.signer?.id_number}</span></div>
          <div className="kv"><span>{t("sign.certMethod")}</span><span>{c.method ? t(`sign.method_${c.method}`) : ""}</span></div>
          <div className="kv"><span>{t("sign.status.signed")}</span><span>{c.signed_at ? formatDate(c.signed_at, locale) : ""}</span></div>
          <div className="kv"><span>{t("sign.certValid")}</span><span>{c.valid_until ? formatDate(c.valid_until, locale) : ""}</span></div>
          <div className="tiny muted">
            {t("sign.certRecord")}
            <div className="mono" dir="ltr" style={{ overflowWrap: "anywhere", textAlign: "start" }}>{c.record_sha256}</div>
          </div>
          {checks.length ? (
            <ul className="ticks" aria-label={t("sign.certTitle")}>
              {checks.map(([k, ok]) => (
                <li key={k}>
                  <Icon name={ok ? "check" : "x"} size={16} />
                  <span>{t(`sign.checks.${k}` as "sign.checks.content")}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

/** Opens the printable signed record (needs the bearer token, so it is fetched and shown as a blob). */
async function openRecord(ref: string, lang: string) {
  const token = tokenStore.get();
  const res = await fetch(buildUrl(p.signatureRecordPath(ref, lang)), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error("record");
  const blob = new Blob([await res.text()], { type: "text/html" });
  window.open(URL.createObjectURL(blob), "_blank", "noopener");
}

function SignatureRow({ sig, onSign, onDecline, onCertificate }: { sig: Signature; onSign: () => void; onDecline: () => void; onCertificate: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const fail = () => toast.error(t("sign.downloadError"));
  const open = sig.status === "pending";
  return (
    <div className="docrow" data-testid={`signature-${sig.ref}`} style={{ flexWrap: "wrap" }}>
      <Ico name="file" tone={sig.status === "signed" ? "ok" : "gold"} />
      <div className="grow" style={{ minWidth: 180 }}>
        <div className="t">{pick(sig.title, locale)}</div>
        <div className="s">
          {sig.status === "signed" && sig.signed_at
            ? t("sign.signedOn", { date: formatDate(sig.signed_at, locale), until: sig.valid_until ? formatDate(sig.valid_until, locale) : "" })
            : open && sig.expires_at
              ? t("sign.signBy", { date: formatDate(sig.expires_at, locale) })
              : sig.decided_at
                ? t("sign.declinedOn", { date: formatDate(sig.decided_at, locale) })
                : t("sign.reference", { ref: sig.ref })}
        </div>
      </div>
      <Chip tone={TONE[sig.status]} plain={TONE[sig.status] === "plain"}>{t(`sign.status.${sig.status}`)}</Chip>
      <div className="row wrap" style={{ gap: 8, flexBasis: "100%", justifyContent: "flex-end" }}>
        {open && sig.can_sign ? (
          <>
            <button type="button" className="btn sm primary" onClick={onSign} data-testid="sig-open"><Icon name="check" size={16} /> {t("sign.sign")}</button>
            <button type="button" className="btn sm ghost" onClick={onDecline}>{t("sign.decline")}</button>
          </>
        ) : null}
        {open && !sig.can_sign ? <span className="small muted">{t("sign.notAllowed")}</span> : null}
        {sig.status === "signed" ? (
          <>
            <button type="button" className="btn sm ghost" onClick={onCertificate} data-testid="sig-cert">{t("sign.certificate")}</button>
            <button type="button" className="btn sm ghost" onClick={() => void openRecord(sig.ref, locale).catch(fail)}>{t("sign.record")}</button>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() =>
                void p
                  .signatureImageUrl(sig.ref)
                  .then((r) => window.open(r.url, "_blank", "noopener"))
                  .catch(fail)
              }
            >
              <Icon name="download" size={16} /> {t("sign.image")}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** The demo's "Authorisation to ProQatar" block: the real list, request, sign (drawn or typed), decline, certificate and record. */
export function AuthorisationCard() {
  const t = useTranslations("personal");
  const toast = useToast();
  const qc = useQueryClient();
  const list = useSignatures();
  const [sheet, setSheet] = useState<null | { kind: "sign" | "decline" | "cert"; sig: Signature }>(null);
  const request = useMutation({
    mutationFn: () => p.requestSignature("poa"),
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ["signatures"] });
      toast.success(t("sign.requested"));
      setSheet({ kind: "sign", sig: s });
    },
    onError: (e) => toast.error(isApiError(e) ? e.message : t("common.failed")),
  });
  // the newest first, one live request per kind: hide older closed ones once a newer one exists
  const sorted = [...(list.data ?? [])].sort((a, b) => b.requested_at.localeCompare(a.requested_at));
  const shown = sorted.filter((s, i) => i === 0 || s.status === "signed" || s.status === "pending");
  const active = sorted.some((s) => s.status === "pending" || (s.status === "signed" && (!s.valid_until || s.valid_until >= new Date().toISOString().slice(0, 10))));
  return (
    <section className="card pad poa" aria-labelledby="h-poa" style={{ marginBottom: 16 }} data-testid="authorisation">
      <div className="row">
        <Ico name="file" tone="gold" />
        <div className="grow">
          <h2 id="h-poa" style={{ fontSize: 16 }}>{t("sign.title")}</h2>
          <div className="small muted">{t("sign.lead")}</div>
        </div>
      </div>
      {list.isLoading ? <p className="small muted" role="status" style={{ marginTop: 10 }}>{t("common.loading")}</p> : null}
      {list.isError ? <ErrorBlock title={t("common.loadErrorTitle")} text={t("sign.loadError")} onRetry={() => void list.refetch()} /> : null}
      {list.isSuccess && shown.length === 0 ? (
        <div className="row" style={{ marginTop: 10 }}>
          <div className="grow">
            <b>{t("sign.none")}</b>
            <div className="small muted">{t("sign.noneText")}</div>
          </div>
        </div>
      ) : null}
      {shown.map((s) => (
        <SignatureRow key={s.ref} sig={s} onSign={() => setSheet({ kind: "sign", sig: s })} onDecline={() => setSheet({ kind: "decline", sig: s })} onCertificate={() => setSheet({ kind: "cert", sig: s })} />
      ))}
      {list.isSuccess && !active ? (
        <div style={{ marginTop: 12 }}>
          <button type="button" className="btn primary" onClick={() => request.mutate()} disabled={request.isPending} data-testid="sig-request">
            <Icon name="plus" size={18} /> {request.isPending ? t("sign.requesting") : shown.length ? t("sign.requestAgain") : t("sign.request")}
          </button>
        </div>
      ) : null}
      {sheet?.kind === "sign" ? <SignSheet sig={sheet.sig} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === "decline" ? <DeclineSheet sig={sheet.sig} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === "cert" ? <CertificateSheet sig={sheet.sig} onClose={() => setSheet(null)} /> : null}
    </section>
  );
}

/** The demo asks for the signature on the review step. Here it is a non-blocking banner: signed, waiting for your signature, or ask for it. */
export function AuthorisationBanner() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const list = useSignatures();
  const [sheet, setSheet] = useState<Signature | null>(null);
  const request = useMutation({
    mutationFn: () => p.requestSignature("poa"),
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ["signatures"] });
      setSheet(s);
    },
    onError: (e) => toast.error(isApiError(e) ? e.message : t("common.failed")),
  });
  if (!list.isSuccess) return null;
  const today = new Date().toISOString().slice(0, 10);
  const signed = list.data.find((s) => s.status === "signed" && (!s.valid_until || s.valid_until >= today));
  const pending = list.data.find((s) => s.status === "pending");
  if (signed) {
    return (
      <div className="banner ok" style={{ margin: "0 0 14px" }} data-testid="authorisation-signed">
        <span className="ic"><Icon name="check-circle" size={22} /></span>
        <div className="grow">
          <b>{t("sign.status.signed")}</b>
          {signed.valid_until ? <span>{t("sign.certValid")} {formatDate(signed.valid_until, locale)}</span> : null}
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="banner" style={{ margin: "0 0 14px" }} data-testid="authorisation-needed">
        <span className="ic"><Icon name="file" size={22} /></span>
        <div className="grow">
          <b>{t("sign.title")}</b>
          <span>{t("sign.lead")}</span>
        </div>
        <button type="button" className="btn sm primary" onClick={() => (pending ? setSheet(pending) : request.mutate())} disabled={request.isPending}>
          {t("sign.sign")}
        </button>
      </div>
      {sheet ? <SignSheet sig={sheet} onClose={() => setSheet(null)} /> : null}
    </>
  );
}
