"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import { api, requestsApi } from "@/lib/api";
import type { DocumentSlot, Invoice, ServiceRequest } from "@/lib/api/types";
import { requestTitle } from "@/lib/api/types";
import { formatDate, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { StatusChip, categoryIcon } from "@/features/personal/AppCard";
import * as p from "@/features/personal/api";
import type { DeliveryInfo } from "@/features/personal/api";
import { useCat } from "@/features/personal/hooks";
import { WhatsAppButton } from "@/features/personal/PersonalFrame";
import { PaySheet, ReceiptSheet } from "@/features/personal/Payments";
import { rejectionText, SlotStatusChip } from "@/features/personal/RequestedDocuments";
import { UploadSheet } from "@/features/personal/UploadSheet";
import { Avatar, Chip, EmptyBlock, Foot, GovTag, Ico, SkeletonView } from "@/features/personal/ui";

type Detail = ServiceRequest & { delivery?: DeliveryInfo | null; rating?: number | { stars: number } | null };

function Delivery({ d, done }: { d: DeliveryInfo; done: boolean }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const order = ["pending", "packed", "out", "delivered"] as const;
  const idx = order.indexOf(d.status);
  const steps = [
    { key: "packed", label: t("deliv.packed") },
    { key: "out", label: t("deliv.out") },
    { key: "delivered", label: t("deliv.delivered") },
  ];
  return (
    <section className="card deliv" aria-label={t("deliv.title")}>
      <div style={{ padding: 16, display: "grid", gap: 14 }}>
        <div className="row">
          <div className="grow">
            <b>{d.status === "delivered" ? t("deliv.delivered") : d.method === "pickup" ? t("deliv.pickup") : t("deliv.onTheWay")}</b>
            <div className="small muted">
              {d.method === "pickup" ? t("deliv.pickupAt") : d.address ? t("deliv.to", { address: d.address }) : t("deliv.toYou")}
              {d.courier_name ? ` · ${d.courier_name}` : ""}
              {d.scheduled_for ? ` · ${formatDate(d.scheduled_for, locale)}` : ""}
            </div>
          </div>
          {d.courier_phone ? (
            <a className="btn sm ghost" href={`tel:${d.courier_phone}`}>
              <Icon name="phone" size={16} /> {t("deliv.call")}
            </a>
          ) : null}
        </div>
        <ol className="tl" aria-label={t("deliv.title")}>
          {steps.map((s, i) => {
            const at = d.steps.find((x) => x.key === s.key)?.at;
            const cls = idx >= i + 1 ? (idx === i + 1 && !done && d.status !== "delivered" ? "n" : "d") : "";
            return (
              <li key={s.key} className={cls}>
                <span className="dot">{cls === "d" ? <Icon name="check" size={14} /> : i + 1}</span>
                <div>
                  <div className="tt">{s.label}</div>
                  <div className="ts">{at ? `${formatDate(at, locale)} ${formatTime(at, locale)}` : t("deliv.pendingStep")}</div>
                </div>
              </li>
            );
          })}
        </ol>
        {d.delivery_code && d.status !== "delivered" && d.method === "courier" ? (
          <div className="row" style={{ justifyContent: "space-between", padding: "12px 14px", borderRadius: 12, background: "var(--bg-2)" }}>
            <div>
              <div className="small"><b>{t("deliv.code")}</b></div>
              <div className="tiny muted">{t("deliv.codeHint")}</div>
            </div>
            <div className="code" data-testid="delivery-code">
              {d.delivery_code.split("").map((c, i) => (
                <b key={i}>{c}</b>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** One application as the demo's detail page: header, missing documents, six-stage timeline, delivery, fees with price status, documents, officer and rating. */
export function ApplicationDetail({ reference, transport }: { reference: string; transport?: UploadTransport }) {
  const t = useTranslations("personal");
  const tt = useTranslations("tracker");
  const ti = useTranslations("status.invoice");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const { cat } = useCat();
  const [upload, setUpload] = useState<DocumentSlot | null>(null);
  const [pay, setPay] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const q = useQuery({ queryKey: ["request", reference], queryFn: ({ signal }) => requestsApi.getRequest(reference, signal) as Promise<Detail>, refetchInterval: 30_000 });
  const r = q.data;
  const invNo = r?.invoices?.[0]?.number;
  const inv = useQuery({ queryKey: ["invoice", invNo], queryFn: ({ signal }) => p.getInvoiceFull(invNo as string, signal), enabled: !!invNo });
  const svcDetail = useQuery({
    queryKey: ["service-detail", r?.service?.id],
    queryFn: ({ signal }) => api<{ government_fees?: { source?: { url?: string } | null }[] }>(`/catalogue/services/${r?.service?.id}/`, { anonymous: true, signal }),
    enabled: !!r?.service?.id,
    staleTime: 10 * 60_000,
  });
  const rate = useMutation({
    mutationFn: (stars: number) => p.rateRequest(reference, stars),
    onSuccess: () => {
      toast.success(t("detail.thanksRating"));
      void qc.invalidateQueries({ queryKey: ["request", reference] });
    },
    onError: () => toast.error(t("common.failed")),
  });
  if (q.isLoading) return <SkeletonView label={t("apps.loading")} />;
  if (q.isError || !r)
    return <EmptyBlock icon="alert" title={t("apps.notFoundTitle")} text={t("apps.notFoundText")} action={<Link className="btn primary" href="/me/applications">{t("apps.back")}</Link>} />;
  const title = pick(requestTitle(r), locale);
  const svc = cat?.services.find((s) => s.id === r.service?.id);
  const done = r.stage === 6 || r.status === "done";
  const docs = r.documents ?? [];
  const open = docs.filter((d) => d.status === "requested" || d.status === "rejected");
  const who = r.subjects[0]?.name ?? r.owner.name;
  const events = (r.history ?? []).filter((h) => h.to_stage !== null && h.kind !== "status");
  const stageAt = (n: number) => events.find((h) => h.to_stage === n)?.at ?? null;
  const rawRating = r.rating as unknown;
  const rating = typeof rawRating === "number" ? rawRating : ((rawRating as { stars?: number } | null)?.stars ?? 0);
  const fees = r.fees;
  const govSource = svcDetail.data?.government_fees?.find((g) => g.source?.url)?.source?.url ?? null;
  const toConfirm = svc?.gov_fee.status === "to_confirm";
  const invoiceRow = inv.data ? { number: inv.data.number, status: inv.data.status, issued_on: inv.data.issued_on, due_date: inv.data.due_date, paid_at: inv.data.paid_at, request: r.ref, fee_minor: inv.data.fee_minor, gov_fee_minor: inv.data.gov_fee_minor, discount_minor: inv.data.discount_minor, total_minor: inv.data.total_minor } : null;
  const paid = inv.data?.status === "paid";
  const stageDesc = [t("detail.stage1"), t("detail.stage2"), t("detail.stage3"), t("detail.stage4"), t("detail.stage5"), t("detail.stage6")];
  const invFee = (i: Invoice | undefined) => i?.lines ?? [];
  return (
    <>
      <div className="dgrid">
        <div>
          <div className="card dhead">
            <div className="row">
              <Ico name={r.bundle ? "briefcase" : categoryIcon(cat, r.service?.category)} tone={done || r.status === "ready" ? "ok" : r.status === "needs-docs" ? "warn" : ""} size={22} />
              <div className="grow">
                <div className="ref">{r.ref}</div>
                <h1>{title}</h1>
              </div>
            </div>
            <div className="row wrap">
              <StatusChip status={r.status} />
              <Chip plain>{who}</Chip>
              {r.service?.authority ? <Chip plain>{svc ? pick({ en: svc.authority.en, ar: svc.authority.ar }, locale) : r.service.authority}</Chip> : null}
            </div>
            <div className="eta">
              <div>
                <span>{done ? t("detail.completedLabel") : t("detail.expectedBy")}</span>
                <b>{done ? (r.closed_at ? formatDate(r.closed_at, locale) : "") : r.eta_date ? formatDate(r.eta_date, locale) : t("apps.etaTbc")}</b>
              </div>
              <div style={{ textAlign: "end" }}>
                <span>{t("detail.stage")}</span>
                <b>{formatNumber(r.stage, locale)} / {formatNumber(6, locale)}</b>
              </div>
            </div>
          </div>

          {open.length > 0 ? (
            <>
              <div className="banner" style={{ margin: "12px 0 0" }} role="note">
                <span className="ic"><Icon name="alert" size={22} /></span>
                <div className="grow">
                  <b>{t("detail.needDocs", { count: open.length })}</b>
                  <span>{open.map((d) => pick(d.name, locale)).join(", ")}</span>
                </div>
              </div>
              <div className="card pad">
                {open.map((d) => (
                  <div className="upl" key={d.id} style={{ marginBottom: 8 }} data-testid={`open-slot-${d.id}`}>
                    <div className="row">
                      <div className="grow">
                        <div className="t">{pick(d.name, locale)}</div>
                        <div className="s">{d.status === "rejected" ? rejectionText(d, locale) : t("detail.photoHint")}</div>
                      </div>
                    </div>
                    <button type="button" className="btn primary" onClick={() => setUpload(d)}>
                      <Icon name="upload" size={18} /> {d.status === "rejected" ? t("req.reupload") : t("detail.takeOrUpload")}
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : null}
          {r.note ? (
            <div className="banner info" style={{ margin: "12px 0 0" }}>
              <span className="ic"><Icon name="clock" size={22} /></span>
              <div className="grow"><span>{r.note}</span></div>
            </div>
          ) : null}
          {r.status === "on-hold" && r.approval.status === "pending" ? (
            <div className="banner" style={{ margin: "12px 0 0" }} role="note">
              <span className="ic"><Icon name="shield" size={22} /></span>
              <div className="grow"><b>{t("detail.approvalPending")}</b></div>
            </div>
          ) : null}

          <div className="card pad">
            <div className="sec-h" style={{ marginBottom: 14 }}>
              <h2 style={{ fontSize: 16 }}>{t("detail.progress")}</h2>
              <span className="tiny muted">{t("detail.stepsFor")}</span>
            </div>
            <ol className="tl" aria-label={tt("label")}>
              {r.stages.slice(0, 6).map((g) => {
                const cls = g.n < r.stage || done ? "d" : g.n === r.stage ? "n" : "";
                const at = stageAt(g.n);
                return (
                  <li key={g.n} className={cls} aria-current={cls === "n" ? "step" : undefined}>
                    <span className="dot">{cls === "d" ? <Icon name="check" size={14} /> : g.n}</span>
                    <div>
                      <div className="tt">{pick(g.label, locale)}</div>
                      <div className="ts">
                        {cls ? `${at ? `${formatDate(at, locale)} · ` : ""}${stageDesc[g.n - 1]}` : g.n === 6 && r.eta_date ? t("detail.expectedOn", { date: formatDate(r.eta_date, locale) }) : t("detail.upcoming")}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          {r.delivery ? <Delivery d={r.delivery} done={done} /> : null}
          {r.history && r.history.length > 0 ? (
            <div className="card pad">
              <h2 style={{ fontSize: 16, marginBottom: 6 }}>{t("detail.history")}</h2>
              {r.history.slice().reverse().map((h, i) => (
                <div className="docrow" key={i}>
                  <Ico name="clock" size={18} />
                  <div className="grow">
                    <div className="t">{h.note && h.kind !== "status" ? h.note : t(`detail.event.${["created", "stage", "status", "assigned", "escalated", "priority", "approval", "reopened", "version", "delivery"].includes(h.kind) ? h.kind : "status"}`)}</div>
                    <div className="s">{formatDate(h.at, locale)} {formatTime(h.at, locale)}{h.by ? ` · ${h.by}` : ""}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          {r.items.length > 0 ? (
            <div className="card pad">
              <div className="sec-h" style={{ marginBottom: 8 }}>
                <h2 style={{ fontSize: 16 }}>{t("detail.packIncluded")}</h2>
                <Chip tone="gold">{t("detail.oneInvoice")}</Chip>
              </div>
              {r.items.map((it) => (
                <div className="docrow" key={it.id}>
                  <Ico name={it.status === "done" ? "check-circle" : "clock"} tone={it.status === "done" ? "ok" : "info"} size={18} />
                  <div className="grow">
                    <div className="t">{pick(it.name, locale)}</div>
                    <div className="s">{t("detail.stageN", { n: it.stage })}</div>
                  </div>
                  <span className="small muted num">{formatMoney(it.fee_minor + it.gov_fee_minor, locale)}</span>
                </div>
              ))}
            </div>
          ) : null}

          <div className="card pad" aria-labelledby="fees-h">
            <div className="sec-h" style={{ marginBottom: 6 }}>
              <h2 id="fees-h" style={{ fontSize: 16 }}>{t("detail.fees")}</h2>
              {inv.data ? <Chip tone={paid ? "ok" : inv.data.status === "unpaid" ? "warn" : ""}>{ti(inv.data.status)}</Chip> : null}
            </div>
            <div className="fee" data-testid="fee-block">
              {inv.data && invFee(inv.data).length ? (
                invFee(inv.data).map((l) => (
                  <div className="r" key={l.id} style={l.kind === "discount" ? { color: "var(--ok)" } : undefined}>
                    <span>
                      {pick(l.description, locale)}
                      {l.kind === "gov_fee" ? (
                        <small>
                          {t("detail.atCost")} <GovTag status={svc?.gov_fee.status} />
                          {govSource ? (
                            <>
                              {" "}
                              <a href={govSource} target="_blank" rel="noopener noreferrer">{t("detail.officialSource")}</a>
                            </>
                          ) : null}
                        </small>
                      ) : null}
                    </span>
                    <b className="num">{l.kind === "gov_fee" && toConfirm ? t("fee.status.to_confirm") : `${l.kind === "discount" ? "- " : ""}${formatMoney(Math.abs(l.amount_minor), locale)}`}</b>
                  </div>
                ))
              ) : (
                <>
                  <div className="r">
                    <span>{t("detail.ourFee")}</span>
                    <b className="num">{svc?.our_fee.quote_required && !fees.fee_minor ? t("fee.requestQuote") : formatMoney(fees.fee_minor, locale)}</b>
                  </div>
                  <div className="r">
                    <span>
                      {t("detail.govFee")}
                      <small>{t("detail.atCost")} <GovTag status={svc?.gov_fee.status} /></small>
                    </span>
                    <b className="num">{toConfirm ? t("fee.status.to_confirm") : formatMoney(fees.gov_fee_minor, locale)}</b>
                  </div>
                </>
              )}
              <div className="r tot">
                <span>{t("pay.total")}</span>
                <span className="num">{toConfirm ? t("fee.status.to_confirm") : formatMoney(fees.total_minor, locale)}</span>
              </div>
            </div>
            {inv.data && inv.data.status === "unpaid" ? (
              <button type="button" className="btn primary block" style={{ marginTop: 14 }} onClick={() => setPay(true)} data-testid="pay-invoice">
                <Icon name="wallet" size={18} /> {t("pay.payNow")}
              </button>
            ) : null}
            {paid ? (
              <button type="button" className="btn ghost block" style={{ marginTop: 14 }} onClick={() => setReceipt(true)}>
                <Icon name="receipt" size={18} /> {t("detail.viewReceipt")}
              </button>
            ) : null}
            <p className="tiny muted" style={{ marginTop: 10 }}>{t("detail.feesNote")}</p>
          </div>

          <div className="card pad">
            <h2 style={{ fontSize: 16, marginBottom: 6 }}>{t("detail.documents")}</h2>
            {docs.length === 0 ? <p className="small muted">{t("detail.noDocuments")}</p> : null}
            {docs.map((d) => (
              <div className="docrow" key={d.id}>
                <Ico name={d.status === "approved" ? "check-circle" : d.status === "rejected" ? "alert" : d.status === "requested" ? "alert" : "clock"} tone={d.status === "approved" ? "ok" : d.status === "requested" ? "warn" : d.status === "rejected" ? "bad" : "info"} size={18} />
                <div className="grow">
                  <div className="t">{pick(d.name, locale)}</div>
                  <div className="s">{d.current_file ? d.current_file.name : d.required ? t("detail.waitingForYou") : t("detail.optional")}</div>
                </div>
                <SlotStatusChip status={d.status} />
              </div>
            ))}
          </div>

          <div className="card pad">
            <div className="row">
              <Avatar name={r.officer?.name ?? "ProQatar"} />
              <div className="grow">
                <div style={{ fontWeight: 650 }}>{r.officer ? (locale === "ar" ? (r.officer.name_ar ?? r.officer.name) : r.officer.name) : t("msg.team")}</div>
                <div className="small muted">{t("detail.officerRole")}</div>
              </div>
            </div>
            <div className="actions" style={{ marginTop: 14 }}>
              <Link className="btn soft" href={`/me/messages?ref=${r.ref}`}>
                <Icon name="chat" size={18} /> {t("detail.chat")}
              </Link>
              <WhatsAppButton />
            </div>
          </div>

          {done ? (
            <div className="card pad">
              <h2 style={{ fontSize: 16 }}>{t("detail.howDidWeDo")}</h2>
              <div className="stars" role="radiogroup" aria-label={t("detail.rating")} style={{ marginTop: 6 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={rating === n} className={n <= rating ? "on" : ""} aria-label={String(n)} disabled={rate.isPending || rating > 0} onClick={() => rate.mutate(n)}>
                    <Icon name="star" size={28} />
                  </button>
                ))}
              </div>
              {rating ? <p className="small muted">{t("detail.thanksRating")}</p> : null}
            </div>
          ) : null}
        </div>
      </div>
      <Foot />
      {upload ? <UploadSheet slot={upload} forLabel={`${title} · ${r.ref}`} onClose={() => setUpload(null)} transport={transport} /> : null}
      {pay && invoiceRow ? <PaySheet row={invoiceRow} onClose={() => setPay(false)} /> : null}
      {receipt && invoiceRow ? <ReceiptSheet row={invoiceRow} onClose={() => setReceipt(false)} /> : null}
    </>
  );
}
