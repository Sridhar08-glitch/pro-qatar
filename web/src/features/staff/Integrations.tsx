"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input } from "@/components/ui/forms/Input";
import { Icon } from "@/components/ui/icons";
import { Tabs } from "@/components/ui/Tabs";
import type { Tone } from "@/config/constants";
import { isApiError } from "@/lib/api/errors";
import * as A from "./api";
import { Callout, PageHead, Panel, QueryBoundary, Seg, css as s, errorText, useCan, useLoc, useNotify } from "./kit";

const KINDS = ["payment", "whatsapp", "sms", "email", "storage", "ocr"] as const;
const HEALTH: Record<string, Tone> = { ok: "ok", healthy: "ok", degraded: "warn", failing: "bad", down: "bad", unknown: "neutral" };

export function Integrations() {
  const t = useTranslations("staff.integrations");
  const [kind, setKind] = useState<string>("payment");
  const q = useQuery({ queryKey: ["staff", "integrations"], queryFn: () => A.listIntegrations() });
  const all = q.data ?? [];
  const counts = (k: string) => all.filter((i) => i.kind === k && i.enabled).length;
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} />
      <Callout tone="info" icon="lock">{t("secretsNote")}</Callout>
      <Tabs label={t("title")} value={kind} onChange={setKind} tabs={KINDS.map((k) => ({ id: k, label: t(`k_${k}`), count: counts(k) || undefined }))} />
      <QueryBoundary q={q} rows={4}>
        {all.filter((i) => i.kind === kind).length === 0 ? <EmptyState icon="link" title={t("none")} /> : (
          <div className={s.stack}>{all.filter((i) => i.kind === kind).map((i) => <ProviderCard key={`${i.kind}-${i.provider}`} item={i} />)}</div>
        )}
      </QueryBoundary>
      {kind === "payment" ? <PaymentPolicy /> : null}
    </div>
  );
}

function ProviderCard({ item }: { item: A.Integration }) {
  const t = useTranslations("staff.integrations");
  const tc = useTranslations("staff.common");
  const { bi, d } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const [open, setOpen] = useState(item.enabled || item.configured);
  const [pub, setPub] = useState<Record<string, string>>(item.public_config ?? {});
  const [sec, setSec] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [to, setTo] = useState("");
  const [rot, setRot] = useState<string | null>(null);
  const [rotVal, setRotVal] = useState("");
  const [hooks, setHooks] = useState(false);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["staff", "integrations"] }); void qc.invalidateQueries({ queryKey: ["staff", "setup"] }); };
  const messaging = item.kind !== "payment";
  const save = useMutation({
    mutationFn: () => A.saveIntegration(item, { public_config: pub, secrets: Object.fromEntries(Object.entries(sec).filter(([, v]) => v.trim() !== "")) }),
    onSuccess: () => { ok(t("saved")); setSec({}); refresh(); }, onError: fail,
  });
  const enable = useMutation({
    mutationFn: (b: { enabled: boolean; mode: "test" | "live" }) => A.enableIntegration(item, b),
    onSuccess: (_r, v) => { ok(v.enabled ? t("enabledOk") : t("disabledOk")); refresh(); },
    onError: (e) => { if (isApiError(e) && e.code === "go_live_checklist_incomplete") setResult({ tone: "bad", text: t("goLiveBlocked") }); else if (isApiError(e) && e.code === "credentials_missing") setResult({ tone: "bad", text: t("credsMissing") }); else fail(e); },
  });
  const run = async (kind: "conn" | "sandbox") => {
    setResult(null);
    try {
      const r = kind === "conn" ? await A.testConnection(item) : await A.sandboxTest(item, messaging ? { to } : {});
      setResult({ tone: r.ok === false ? "bad" : "ok", text: r.message ?? r.detail ?? (r.ok === false ? t("testFailed") : t("testPassed")) });
      refresh();
    } catch (e) { setResult({ tone: "bad", text: errorText(e, t("testFailed")) }); refresh(); }
  };
  const step = useMutation({ mutationFn: (k: string) => A.checklistStep(item, k), onSuccess: () => { ok(t("stepDone")); refresh(); }, onError: fail });
  const rotate = useMutation({ mutationFn: () => A.rotateSecret(item, rot!, rotVal), onSuccess: () => { ok(t("rotated")); setRot(null); setRotVal(""); refresh(); }, onError: fail });
  const manual = ["webhook_registered", "refund_checked"];
  return (
    <section className={s.panel} aria-label={bi(item.label)} data-testid={`prov-${item.kind}-${item.provider}`}>
      <header className={s.ph}>
        <h2 style={{ fontSize: 15 }}><button type="button" className={s.lnk} aria-expanded={open} onClick={() => setOpen(!open)} style={{ color: "var(--ink)" }}>{bi(item.label)}</button></h2>
        <div className={s.phr}>
          <Badge tone={item.configured ? "ok" : "neutral"}>{item.configured ? t("configured") : t("notConfigured")}</Badge>
          <Badge tone={item.enabled ? "ok" : "neutral"}>{item.enabled ? t("on") : t("off")}</Badge>
          <Badge tone={item.mode === "live" ? "gold" : "info"} dot={false}>{item.mode === "live" ? t("live") : t("test")}</Badge>
          <Badge tone={HEALTH[item.health] ?? "neutral"}>{t("health")}: {item.health}</Badge>
        </div>
      </header>
      {open ? (
        <div className={s.body}>
          <div className={s.form}>
            {item.doc_url ? <a className={s.lnk} href={item.doc_url} target="_blank" rel="noopener noreferrer">{t("docs")}</a> : null}
            <div className={s.fgrid}>
              {item.public_fields.map((f) => (<Input key={f.name} label={f.label} value={pub[f.name] ?? ""} onChange={(e) => setPub({ ...pub, [f.name]: e.target.value })} required={f.required} optional={!f.required} />))}
              {item.secret_fields.map((f) => {
                const cur = item.secrets[f.name];
                return (
                  <div key={f.name}>
                    <Input label={f.label} type="password" autoComplete="off" value={sec[f.name] ?? ""} onChange={(e) => setSec({ ...sec, [f.name]: e.target.value })} placeholder={cur?.set ? cur.masked || "••••••••" : ""}
                      hint={cur?.set ? t("secretSet", { masked: cur.masked || "••••" }) : t("secretMissing")} required={f.required && !cur?.set} optional={!f.required || !!cur?.set} />
                    {cur?.set ? <Button size="sm" variant="ghost" onClick={() => { setRot(f.name); setRotVal(""); }}>{t("rotate")}</Button> : null}
                  </div>
                );
              })}
            </div>
            <div className={s.formActions} style={{ justifyContent: "flex-start" }}>
              <Button loading={save.isPending} onClick={() => save.mutate()}>{tc("save")}</Button>
              <Button variant="soft" icon="refresh" disabled={!item.configured} onClick={() => void run("conn")}>{t("testConnection")}</Button>
              {messaging ? <Input label={t("testTo")} value={to} onChange={(e) => setTo(e.target.value)} dir="ltr" optional /> : null}
              <Button variant="soft" icon="sparkle" disabled={!item.configured || (messaging && !to.trim())} onClick={() => void run("sandbox")}>{t("sandbox")}</Button>
            </div>
            {result ? <div aria-live="polite"><Callout tone={result.tone} icon={result.tone === "ok" ? "check-circle" : "alert"}>{result.text}</Callout></div> : null}

            <div className={s.grid2}>
              <div>
                <h3 style={{ fontSize: 13.5 }}>{t("goLive")}</h3>
                <ul className={s.chk} data-testid="checklist">
                  {item.checklist.items.map((c) => (
                    <li key={c.key}><span className={`${s.chkI} ${c.done ? s.ok : ""}`}><Icon name={c.done ? "check" : "clock"} size={13} /></span><span className={s.grow}>{bi(c.label)}</span>
                      {!c.done && manual.includes(c.key) ? <Button size="sm" variant="ghost" onClick={() => step.mutate(c.key)}>{t("markDone")}</Button> : null}</li>
                  ))}
                </ul>
                <div className={s.row} style={{ marginTop: 10 }}>
                  <Seg label={t("mode")} value={item.mode} onChange={(m) => enable.mutate({ enabled: item.enabled, mode: m })} options={[["test", t("test")], ["live", t("live")]]} />
                  <Checkbox label={t("enable")} checked={item.enabled} onChange={(e) => enable.mutate({ enabled: e.target.checked, mode: item.mode })} />
                </div>
                {item.mode === "test" && item.checklist.ready_for_live ? <p className={`${s.small} ${s.muted}`}>{t("readyForLive")}</p> : null}
              </div>
              <div>
                {item.webhook ? (
                  <>
                    <h3 style={{ fontSize: 13.5 }}>{t("webhookUrls")}</h3>
                    <p className={`${s.small} ${s.muted}`}>{t("webhookHelp")}</p>
                    <div className={s.stack}>
                      <div><span className={s.small}>{t("webhookUrl")}</span><pre className={s.pre} dir="ltr">{item.webhook.webhook_url}</pre></div>
                      <div><span className={s.small}>{t("returnUrl")}</span><pre className={s.pre} dir="ltr">{item.webhook.return_url}</pre></div>
                    </div>
                  </>
                ) : null}
                <h3 style={{ fontSize: 13.5, marginTop: 12 }}>{t("recentErrors")}</h3>
                {item.last_error ? <Callout tone="bad">{item.last_error}{item.last_failure_at ? ` (${d(item.last_failure_at)})` : ""}</Callout> : <p className={`${s.small} ${s.muted}`}>{t("noErrors")}</p>}
                {item.last_success_at ? <p className={`${s.small} ${s.muted}`}>{t("lastSuccess", { date: d(item.last_success_at) })}</p> : null}
              </div>
            </div>
            {item.supports_webhooks ? <div><Button variant="soft" onClick={() => setHooks(!hooks)}>{hooks ? t("hideInbox") : t("showInbox")}</Button>{hooks ? <WebhookInbox item={item} /> : null}</div> : null}
          </div>
        </div>
      ) : null}
      <Dialog open={rot !== null} onClose={() => setRot(null)} title={t("rotate")} description={t("rotateHelp")}
        footer={<><Button variant="ghost" onClick={() => setRot(null)}>{tc("cancel")}</Button><Button loading={rotate.isPending} disabled={rotVal.trim().length < 4} onClick={() => rotate.mutate()}>{t("rotate")}</Button></>}>
        <Input label={t("newSecret")} type="password" autoComplete="off" value={rotVal} onChange={(e) => setRotVal(e.target.value)} />
      </Dialog>
    </section>
  );
}

function WebhookInbox({ item }: { item: A.Integration }) {
  const t = useTranslations("staff.integrations");
  const { d } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const q = useQuery({ queryKey: ["staff", "webhooks", item.kind, item.provider], queryFn: ({ signal }) => A.listWebhooks(item, signal), retry: false });
  const replay = useMutation({ mutationFn: (id: number) => A.replayWebhook(id), onSuccess: () => { ok(t("replayed")); void qc.invalidateQueries({ queryKey: ["staff", "webhooks"] }); }, onError: fail });
  const rows = q.data ?? [];
  return (
    <div style={{ marginTop: 10 }} aria-live="polite">
      {q.isLoading ? <p className={s.muted}>{t("loadingInbox")}</p> : q.isError ? <Callout tone="warn">{t("inboxUnavailable")}</Callout> : rows.length === 0 ? <p className={s.muted}>{t("inboxEmpty")}</p> : (
        <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("showInbox")}</caption>
          <thead><tr><th scope="col">{t("received")}</th><th scope="col">{t("signature")}</th><th scope="col">{t("status")}</th><th scope="col">{t("error")}</th><th scope="col"><span className={s.sr}>{t("actions")}</span></th></tr></thead>
          <tbody>{rows.map((w) => (<tr key={w.id}><td>{d(w.received_at ?? w.created_at)}</td><td>{w.signature_valid ? <Badge tone="ok">{t("valid")}</Badge> : <Badge tone="bad">{t("invalid")}</Badge>}</td><td>{w.status}</td><td className={s.small}>{w.error || "-"}</td><td><Button size="sm" variant="soft" icon="refresh" loading={replay.isPending && replay.variables === w.id} onClick={() => replay.mutate(w.id)}>{t("replay")}</Button></td></tr>))}</tbody></table></div>
      )}
    </div>
  );
}

function PaymentPolicy() {
  const t = useTranslations("staff.integrations");
  const tc = useTranslations("staff.common");
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canEdit = useCan("integrations");
  const q = useQuery({ queryKey: ["staff", "payment-policy"], queryFn: ({ signal }) => A.getPaymentPolicy(signal), retry: false });
  const [edit, setEdit] = useState<Record<string, Partial<A.PaymentPolicy>>>({});
  const save = useMutation({ mutationFn: (p: A.PaymentPolicy) => A.putPaymentPolicy(p.customer_type, { ...p, ...edit[p.customer_type] }), onSuccess: () => { ok(t("policySaved")); setEdit({}); void qc.invalidateQueries({ queryKey: ["staff", "payment-policy"] }); }, onError: fail });
  const methods = ["wallet", "bank_transfer", "fawran", "card"];
  return (
    <Panel title={t("policyTitle")} id="pp-title">
      <p className={`${s.small} ${s.muted}`} style={{ marginTop: 0 }}>{t("policyHelp")}</p>
      <QueryBoundary q={q} rows={2}>
        <div className={s.grid2}>
          {(q.data ?? []).map((p) => {
            const cur = { ...p, ...edit[p.customer_type] };
            return (
              <div key={p.customer_type} className={s.form}>
                <h3 style={{ fontSize: 14 }}>{t(`ct_${p.customer_type}`)}</h3>
                <div className={s.row + " " + s.wrap}>{methods.map((m) => (<Checkbox key={m} label={t(`m_${m}`)} disabled={!canEdit} checked={cur.methods.includes(m)} onChange={(e) => setEdit({ ...edit, [p.customer_type]: { ...edit[p.customer_type], methods: e.target.checked ? [...cur.methods, m] : cur.methods.filter((x) => x !== m) } })} />))}</div>
                <div className={s.fgrid}>
                  <Input label={t("surchargePct")} type="number" min={0} step="0.01" disabled={!canEdit} value={cur.surcharge_pct} onChange={(e) => setEdit({ ...edit, [p.customer_type]: { ...edit[p.customer_type], surcharge_pct: e.target.value } })} />
                  <Input label={t("defaultProvider")} value={cur.default_card_provider} disabled={!canEdit} onChange={(e) => setEdit({ ...edit, [p.customer_type]: { ...edit[p.customer_type], default_card_provider: e.target.value } })} optional />
                </div>
                {canEdit ? <div><Button size="sm" loading={save.isPending} disabled={!edit[p.customer_type]} onClick={() => save.mutate(p)}>{tc("save")}</Button></div> : null}
              </div>
            );
          })}
        </div>
      </QueryBoundary>
    </Panel>
  );
}
