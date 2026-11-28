"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { DocumentCard } from "@/components/ui/DocumentCard";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { DocumentSlot } from "@/features/apply/DocumentSlot";
import { isApiError } from "@/lib/api/errors";
import { requestTitle, type DocumentSlot as Slot, type ServiceRequest } from "@/lib/api/types";
import { Av, CDialog, Chip, EmptyBlock, ErrorBlock, LoadingBlock, useFmt } from "../kit";
import { useCan } from "../CompanyProvider";
import { decideRequest, getInvoice, rateRequest, sendMessage, type RequestMessage } from "./api";
import { useCompanyRequest, useMessages } from "./hooks";
import { PayPanel } from "./PayPanel";
import { ReqStatusChip } from "./RequestParts";

function Tracker({ r }: { r: ServiceRequest }) {
  const t = useTranslations("company.core.detail");
  const f = useFmt();
  const when = (n: number) => r.history?.find((h) => h.to_stage === n)?.at;
  return (
    <ol className="trk">
      {r.stages.map((s) => {
        const done = r.status === "done" || s.n < r.stage;
        const now = !done && s.n === r.stage;
        const hold = now && (r.status === "needs-docs" || r.status === "on-hold" || r.approval.status === "pending");
        const sub = now ? (r.approval.status === "pending" ? t("waitApproval") : r.status === "needs-docs" ? t("waitDocs") : r.status === "ready" ? t("readyDelivery") : r.officer ? t("workingWith", { name: f.ar && r.officer.name_ar ? r.officer.name_ar : r.officer.name }) : "") : "";
        const stamp = done ? when(s.n) : null;
        return (
          <li key={s.n} className={done ? "done" : now ? `now${hold ? " hold" : ""}` : "todo"} aria-current={now ? "step" : undefined}>
            <span className="dot">{done ? <Icon name="check" size={15} /> : f.num(s.n)}</span>
            <span className="tt">
              {f.L(s.label)}
              {sub ? <small>{sub}</small> : null}
            </span>
            <span className="dt">{stamp ? f.date(stamp) : s.n === 6 && r.eta_date ? `${t("eta")} ${f.date(r.eta_date)}` : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Chat({ reference }: { reference: string }) {
  const t = useTranslations("company.core.detail");
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const msgs = useMessages(reference);
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const send = useMutation({
    mutationFn: (body: string) => sendMessage(reference, body),
    onSuccess: () => {
      setText("");
      void qc.invalidateQueries({ queryKey: ["company", "messages", reference] });
      setTimeout(() => box.current?.scrollTo({ top: 99999 }), 50);
    },
    onError: (e) => toast.error(t("sendFailed"), isApiError(e) ? e.message : undefined),
  });
  const list: RequestMessage[] = msgs.data ?? [];
  return (
    <div className="minichat">
      <div className="msgs" ref={box} role="log" aria-live="polite" aria-label={t("chat")}>
        {msgs.isLoading ? <div className="muted small">{t("loading")}</div> : null}
        {msgs.isError ? <div className="muted small">{t("chatError")}</div> : null}
        {list.map((m) => (
          <div key={m.id} className={`bub${m.side === "client" ? " me" : ""}`}>
            {m.body}
            {m.attachments.map((a) => (
              <div key={a.url} className="small">
                <a href={a.url} target="_blank" rel="noopener noreferrer">{a.name}</a>
              </div>
            ))}
          </div>
        ))}
        {msgs.isSuccess && list.length === 0 ? <div className="muted small">{t("noMessages")}</div> : null}
      </div>
      {can("messages.send") ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send.mutate(text.trim());
          }}
        >
          <input className="input" name="m" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("writeTo")} aria-label={t("message")} />
          <button className="btn primary icon" aria-label={t("send")} disabled={send.isPending || !text.trim()}>
            <Icon name="arrow" size={18} flip />
          </button>
        </form>
      ) : null}
    </div>
  );
}

function Rating({ reference, current }: { reference: string; current: number | null }) {
  const t = useTranslations("company.core.detail");
  const f = useFmt();
  const qc = useQueryClient();
  const toast = useToast();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const rate = useMutation({
    mutationFn: () => rateRequest(reference, stars, comment),
    onSuccess: () => {
      toast.success(t("thanks"));
      void qc.invalidateQueries({ queryKey: ["company", "request", reference] });
    },
    onError: (e) => toast.error(t("rateFailed"), isApiError(e) ? e.message : undefined),
  });
  if (current)
    return (
      <div className="note ok">
        <Icon name="star" size={20} />
        <div>
          <b>{t("thanks")}</b>
          {t("rated", { n: f.num(current) })}
        </div>
      </div>
    );
  return (
    <>
      <div className="stars" role="radiogroup" aria-label={t("rating")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className={stars >= n ? "on" : ""} role="radio" aria-checked={stars === n} aria-label={f.num(n)} onClick={() => setStars(n)}>
            <Icon name="star" size={26} />
          </button>
        ))}
      </div>
      <form
        className="stack"
        style={{ marginTop: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (stars) rate.mutate();
        }}
      >
        <textarea className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("commentOptional")} aria-label={t("commentOptional")} />
        <button className="btn soft" style={{ justifySelf: "start" }} disabled={!stars || rate.isPending}>
          {t("sendFeedback")}
        </button>
      </form>
    </>
  );
}

function InvoiceRows({ r }: { r: ServiceRequest }) {
  const t = useTranslations("company.core.detail");
  const f = useFmt();
  const can = useCan();
  const qc = useQueryClient();
  const [paying, setPaying] = useState<string | null>(null);
  const invs = r.invoices ?? [];
  const receipts = useQuery({
    queryKey: ["company", "invoice-lines", r.ref, invs.map((i) => i.number).join(",")],
    queryFn: async ({ signal }) => (await Promise.all(invs.map((i) => getInvoice(i.number, signal)))).flatMap((i) => i.lines.filter((l) => l.receipt_url)),
    enabled: invs.some((i) => i.status === "paid"),
  });
  return (
    <>
      <div className="fee">
        <div>
          <span>
            {t("ourFee")}
            <small>{t("ourFeeSub")}</small>
          </span>
          <span className="num">{f.money(r.fees.fee_minor)}</span>
        </div>
        <div>
          <span>
            {t("govFee")}
            <small>{t("govFeeSub")}</small>
          </span>
          <span className="num">{f.money(r.fees.gov_fee_minor)}</span>
        </div>
        {r.fees.discount_minor ? (
          <div>
            <span>{t("discount")}</span>
            <span className="num" style={{ color: "var(--ok)" }}>
              <bdi dir="ltr">−{f.money(r.fees.discount_minor)}</bdi>
            </span>
          </div>
        ) : null}
        <div className="t">
          <span>{t("total")}</span>
          <span className="num">{f.money(r.fees.total_minor)}</span>
        </div>
        {invs.map((inv) => (
          <div key={inv.number}>
            <span>
              <span className="mono">{inv.number}</span>{" "}
              <Chip tone={inv.status === "paid" ? "ok" : inv.status === "unpaid" ? "warn" : undefined}>{t(`inv.${inv.status}`)}</Chip>
            </span>
            {inv.status === "unpaid" && can("billing.pay") ? (
              <button type="button" className="btn primary sm" onClick={() => setPaying(inv.number)}>
                {t("payNow")}
              </button>
            ) : (
              <span className="num">{f.money(inv.total_minor)}</span>
            )}
          </div>
        ))}
        {(receipts.data ?? []).map((l) => (
          <div key={l.id}>
            <span />
            <a className="rcpt" href={l.receipt_url ?? "#"} target="_blank" rel="noopener noreferrer">
              <Icon name="receipt" size={15} />
              {t("govReceipt")}
            </a>
          </div>
        ))}
      </div>
      {paying ? (
        <CDialog open onClose={() => setPaying(null)} title={t("payTitle")}>
          <PayPanel
            invoiceNumber={paying}
            onCancel={() => setPaying(null)}
            onPaid={() => {
              setPaying(null);
              void qc.invalidateQueries({ queryKey: ["company"] });
            }}
          />
        </CDialog>
      ) : null}
    </>
  );
}

/** One request: approval, what is needed, ETA, six-stage tracker with the service labels, bundle sub-steps, documents with upload, fees and invoices, chat, rating. */
export function RequestDetail({ reference }: { reference: string }) {
  const t = useTranslations("company.core.detail");
  const f = useFmt();
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useCompanyRequest(reference);
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const decide = useMutation({
    mutationFn: (d: "approve" | "reject") => decideRequest(reference, d, note),
    onSuccess: (_r, d) => {
      toast.success(d === "approve" ? t("approved") : t("rejectedToast"));
      setDecision(null);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["company"] });
    },
    onError: (e) => toast.error(t("decisionFailed"), isApiError(e) ? e.message : undefined),
  });
  if (q.isLoading) return <LoadingBlock rows={5} />;
  if (q.isError || !q.data) {
    const nf = isApiError(q.error) && q.error.status === 404;
    return nf ? <EmptyBlock icon="file" title={t("notFoundTitle")} text={t("notFoundText")} action={<Link className="btn soft sm" href="/company/requests">{t("back")}</Link>} /> : <ErrorBlock onRetry={() => void q.refetch()} />;
  }
  const r = q.data;
  const docs = r.documents ?? [];
  const missing = docs.filter((d) => d.status === "requested" || d.status === "rejected");
  const title = f.L(requestTitle(r));
  const refresh = () => void qc.invalidateQueries({ queryKey: ["company", "request", reference] });
  const withSubject = (d: Slot): Slot => (d.subject?.name ? { ...d, name: { en: `${d.name.en} (${d.subject.name})`, ar: `${d.name.ar} (${d.subject.name})` } } : d);
  const mergeSlot = (_s: Slot) => refresh();
  const etaDays = r.eta_date ? f.daysLeft(r.eta_date) : null;
  const overview: ReactNode = (
    <>
      {r.approval.status === "pending" ? (
        <div className="note warn" role="status">
          <Icon name="shield" size={20} />
          <div>
            <b>{t("awaitingApproval")}</b>
            {t("approvalText", { amount: f.money(r.approval.threshold_minor ?? 200000) })}
            {can("requests.approve") ? (
              <div className="row wrap" style={{ marginTop: 10 }}>
                <button type="button" className="btn primary sm" onClick={() => setDecision("approve")}>
                  {t("approve")}
                </button>
                <button type="button" className="btn ghost sm" onClick={() => setDecision("reject")}>
                  {t("reject")}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {r.approval.status === "rejected" ? (
        <div className="note bad" role="status">
          <Icon name="x" size={20} />
          <div>
            <b>{t("rejectedTitle")}</b>
            {r.on_hold_reason}
          </div>
        </div>
      ) : null}
      {r.status === "needs-docs" && missing.length ? (
        <div className="note warn" role="alert">
          <Icon name="alert" size={20} />
          <div>
            <b>{t("actionNeeded")}</b>
            {r.note || t("missingDocs", { count: missing.length })}
          </div>
        </div>
      ) : null}
      {r.status === "ready" ? (
        <div className="note ok">
          <Icon name="truck" size={20} />
          <div>
            <b>{t("readyTitle")}</b>
            {r.note || t("readyText")}
          </div>
        </div>
      ) : null}
      <div className="eta">
        <Icon name="clock" size={22} />
        <div>
          <b>{r.status === "done" ? t("completedOn", { date: f.date(r.closed_at) }) : r.eta_date ? t("expectedOn", { date: f.date(r.eta_date) }) : t("etaTbc")}</b>
          <small>{r.status === "done" ? t("deliveredClosed") : etaDays != null ? `${etaDays <= 0 ? t("today") : f.whenTxt(etaDays)} · ${t("indicative")}` : t("etaSet")}</small>
        </div>
      </div>
    </>
  );
  return (
    <>
      <div className="ph">
        <div>
          <Link className="linkbtn" href="/company/requests" style={{ marginBottom: 6 }}>
            <span className="ico mir" style={{ transform: "scaleX(-1)" }}>
              <Icon name="arrow" size={14} />
            </span>
            {t("back")}
          </Link>
          <h1>{title}</h1>
          <p>
            <span className="mono">{r.ref}</span> · {r.subjects[0]?.name ?? r.owner.name}
            {r.subjects.length > 1 ? ` +${f.num(r.subjects.length - 1)}` : ""}
          </p>
        </div>
        <div className="acts">
          <ReqStatusChip r={r} />
        </div>
      </div>
      <div className="g12">
        <div className="s7 stack" style={{ gap: 16 }}>
          <section className="card pad stack" style={{ gap: 16 }}>
            {overview}
            <div>
              <div className="sec-t">{t("progress")}</div>
              <Tracker r={r} />
            </div>
          </section>
          {r.items.length > 0 ? (
            <section className="card pad">
              <div className="sec-t">
                <span>{t("included")}</span>
                <span className="chip sm info plain">
                  {f.num(r.items.filter((i) => i.status === "done").length)}/{f.num(r.items.length)}
                </span>
              </div>
              <div className="bar ok" style={{ marginBottom: 10 }}>
                <i style={{ width: `${(r.items.filter((i) => i.status === "done").length / r.items.length) * 100}%` }} />
              </div>
              <div className="docs-need">
                {r.items.map((i) => (
                  <div key={i.id} className={`dn-i ${i.status === "done" ? "ok" : ""}`}>
                    <span className="st">{i.status === "done" ? <Icon name="check" size={14} /> : f.num(i.stage)}</span>
                    <div className="grow">
                      <b>{f.L(i.name)}</b>
                    </div>
                    <span className={`chip sm ${i.status === "done" ? "ok" : "info"}`}>{i.status === "done" ? t("done") : t("stageN", { n: f.num(i.stage) })}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          <section className="card pad" aria-labelledby="docs-h">
            <div className="sec-t">
              <span id="docs-h">{t("documents")}</span>
              <span className={`chip sm ${missing.length ? "warn" : "ok"}`}>{missing.length ? t("missingN", { count: missing.length }) : t("complete")}</span>
            </div>
            {docs.length === 0 ? <p className="muted small">{t("noDocuments")}</p> : null}
            <div className="stack">
              {docs.map((d) =>
                (d.status === "requested" || d.status === "rejected") && can("documents.upload") ? (
                  <DocumentSlot key={d.id} doc={withSubject(d)} onChanged={mergeSlot} />
                ) : (
                  <DocumentCard
                    key={d.id}
                    name={withSubject(d).name}
                    status={d.status}
                    required={d.required}
                    dueDate={d.due_date}
                    files={d.current_file ? [{ id: String(d.current_file.id), name: d.current_file.name, size: d.current_file.size }] : []}
                  />
                ),
              )}
            </div>
          </section>
        </div>
        <aside className="s5 stack" style={{ gap: 16 }}>
          <section className="card pad" aria-labelledby="fees-h">
            <div className="sec-t" id="fees-h">
              {t("fees")}
            </div>
            <InvoiceRows r={r} />
            <p className="tiny muted" style={{ marginTop: 10 }}>
              {t("feesNote")}
            </p>
          </section>
          <section className="card pad" aria-labelledby="chat-h">
            <div className="sec-t">
              <span id="chat-h">{r.officer ? t("chatWith", { name: f.ar && r.officer.name_ar ? r.officer.name_ar : r.officer.name }) : t("chat")}</span>
              {can("messages.send") ? <Link className="linkbtn" href="/company/messages">{t("allMessages")}</Link> : null}
            </div>
            <Chat reference={r.ref} />
          </section>
          {r.status === "done" ? (
            <section className="card pad">
              <div className="sec-t">{t("howDidWeDo")}</div>
              {can("requests.rate") ? <Rating reference={r.ref} current={r.rating ?? null} /> : null}
            </section>
          ) : null}
          {r.history && r.history.length > 0 ? (
            <section className="card pad">
              <div className="sec-t">{t("history")}</div>
              <ul className="feed">
                {r.history.slice().reverse().map((h, i) => (
                  <li key={`${h.at}-${i}`}>
                    <span className="fd info">
                      <Icon name="clock" size={16} />
                    </span>
                    <div>
                      {t.has(`h.${h.kind}`) ? t(`h.${h.kind}`, { status: h.to_status ?? "", stage: h.to_stage ?? "" }) : t("h.other")}
                      {h.note ? ` · ${h.note}` : ""}
                      <small>
                        {f.date(h.at)} {h.by ? `· ${h.by}` : ""}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <div className="row wrap">
            <Av name={r.owner.name} />
            <span className="small muted">{r.owner.name}</span>
          </div>
        </aside>
      </div>
      {decision ? (
        <CDialog
          open
          onClose={() => setDecision(null)}
          title={decision === "approve" ? t("approveTitle") : t("rejectTitle")}
          description={r.ref}
          footer={
            <>
              <button type="button" className="btn ghost" onClick={() => setDecision(null)}>
                {t("cancel")}
              </button>
              <button type="button" className="btn primary" disabled={decide.isPending} onClick={() => decide.mutate(decision)}>
                {decision === "approve" ? t("approve") : t("reject")}
              </button>
            </>
          }
        >
          <label className="field">
            <span>{t("noteLabel")}</span>
            <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </CDialog>
      ) : null}
    </>
  );
}
