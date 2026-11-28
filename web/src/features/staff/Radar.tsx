"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Select, Textarea } from "@/components/ui/forms/Input";
import { Icon } from "@/components/ui/icons";
import * as A from "./api";
import { useNewRequest, type NewRequestPreset } from "./NewRequest";
import { Bubble, DaysChip, Kpi, PageHead, Panel, QueryBoundary, Seg, css as s, downloadFile, useLoc, useNotify } from "./kit";

const BUCKETS = ["expired", "d7", "d30", "d60", "d90"] as const;

/** Staff nudge for one document: notifies the client owners in the app and on their channels (once an hour per person, API_CONTRACT 17.4). */
export function RemindNowButton({ documentId, label }: { documentId: number; label?: string }) {
  const t = useTranslations("staff.radar");
  const { ok, fail } = useNotify();
  const m = useMutation({
    mutationFn: () => A.remindDocumentNow(documentId),
    onSuccess: (r) => { if (r.already_sent_recently && r.sent === 0) ok(t("remindRecent")); else ok(t("remindSent", { n: r.sent })); },
    onError: fail,
  });
  return <Button size="sm" variant="ghost" icon="bell" loading={m.isPending} onClick={() => m.mutate()} aria-label={label ? undefined : t("remindNow")}>{label ?? t("remindNow")}</Button>;
}

/** The preset that opens the new-request dialog for a renewal: the client, the renewal service and the person are pre-filled (demo: renewexp / rxrenew). */
export function renewPreset(i: A.RadarItem, clientId?: number, clientType?: string): NewRequestPreset | null {
  if (!i.renewable || !i.renewal_service) return null;
  const id = clientId ?? i.client_id;
  if (!id) return null;
  return { ...((clientType ?? i.client_type) === "individual" ? { individual: id } : { company: id }), service: i.renewal_service, employee: i.employee_id, documentId: i.document_id };
}
export function RenewButton({ item, clientId, clientType }: { item: A.RadarItem; clientId?: number; clientType?: string }) {
  const t = useTranslations("staff.radar");
  const nr = useNewRequest();
  const preset = renewPreset(item, clientId, clientType);
  if (!nr.allowed || !preset) return null;
  return <Button size="sm" variant="soft" onClick={() => nr.open(preset)}>{t("renew")}</Button>;
}

/** Reminder composer: pick a template, fill the variables, preview as WhatsApp / e-mail, then copy it or open WhatsApp with the text. */
export function ReminderDialog({ open, onClose, client, phone, items }: { open: boolean; onClose: () => void; client: string; phone?: string | null; items: A.RadarItem[] }) {
  const t = useTranslations("staff.radar");
  const { bi, locale } = useLoc();
  const { ok } = useNotify();
  const tpl = useQuery({ queryKey: ["staff", "templates"], queryFn: A.listTemplates, enabled: open, staleTime: 600_000 });
  const first = items[0];
  const [key, setKey] = useState("");
  const [ch, setCh] = useState<"whatsapp" | "email">("whatsapp");
  const [body, setBody] = useState("");
  const [edited, setEdited] = useState(false);
  const list = tpl.data ?? [];
  const days = first ? first.days_left : 0;
  const fill = (b: string) => b.replace(/\{name\}/g, client).replace(/\{doc\}/g, first ? bi(first.name) : "").replace(/\{days\}/g, days < 0 ? t("expiredWord") : t("inDays", { n: days }));
  const chosen = list.find((x) => x.key === key) ?? list.find((x) => x.key === (days <= 7 ? "canned_exp7" : "canned_exp30")) ?? list[0];
  const text = edited ? body : chosen ? fill(bi(chosen.body)) : "";
  const wa = phone ? `https://wa.me/${phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(text)}` : null;
  return (
    <Dialog open={open} onClose={onClose} title={t("reminderTitle", { client })} description={t("reminderHelp")} wide
      footer={<><Button variant="ghost" onClick={onClose}>{t("close")}</Button>
        <Button variant="soft" icon="file" onClick={() => { void navigator.clipboard?.writeText(text); ok(t("copied")); }}>{t("copy")}</Button>
        {wa ? <Button variant="whatsapp" icon="whatsapp" href={wa} target="_blank">{t("openWhatsapp")}</Button> : null}</>}>
      <div className={s.form}>
        <div className={s.row + " " + s.wrap}>
          <Select label={t("template")} value={chosen?.key ?? ""} onChange={(e) => { setKey(e.target.value); setEdited(false); }} options={list.map((x) => ({ value: x.key, label: bi(x.subject) }))} />
          <Seg label={t("channel")} value={ch} onChange={setCh} options={[["whatsapp", "WhatsApp"], ["email", t("email")]]} />
        </div>
        <Textarea label={t("message")} value={text} onChange={(e) => { setBody(e.target.value); setEdited(true); }} rows={4} lang={locale} />
        <Bubble channel={ch} text={text} />
        <p className={`${s.small} ${s.muted}`}>{t("sendNote")}</p>
      </div>
    </Dialog>
  );
}

export function ExpiryRadar() {
  const t = useTranslations("staff.radar");
  const { bi, n, d } = useLoc();
  const [within, setWithin] = useState("90");
  const [bucket, setBucket] = useState<string>("all");
  const [rem, setRem] = useState<{ client: string; phone: string | null; items: A.RadarItem[] } | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [bulk, setBulk] = useState(false);
  const radar = useQuery({ queryKey: ["staff", "radar", within], queryFn: ({ signal }) => A.getRadar({ within_days: Number(within) }, signal) });
  const digest = useQuery({ queryKey: ["staff", "digest"], queryFn: ({ signal }) => A.getDigest(signal) });
  const groups = radar.data?.groups ?? {};
  const rows = BUCKETS.flatMap((b) => (bucket === "all" || bucket === b ? groups[b] ?? [] : [])).sort((a, b) => a.days_left - b.days_left);
  const label = (b: string) => t(`b_${b}` as "b_d7");
  const chosen = rows.filter((r) => sel.has(r.document_id));
  const toggleSel = (id: number) => setSel((c) => { const x = new Set(c); if (x.has(id)) x.delete(id); else x.add(id); return x; });
  const exportIcs = () => {
    const CRLF = String.fromCharCode(13, 10);
    const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const ev = rows.map((r) => ["BEGIN:VEVENT", `UID:pq-expiry-${r.document_id}@proqatar`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${r.expiry_date.replace(/-/g, "")}`, `SUMMARY:${`${bi(r.name)} - ${r.owner} (${r.client ?? ""})`.replace(/[,;]/g, " ")}`, "END:VEVENT"].join(CRLF));
    downloadFile("expiry-radar.ics", "text/calendar;charset=utf-8", ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ProQatar//Expiry radar//EN", ...ev, "END:VCALENDAR"].join(CRLF));
  };
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={<><Button variant="soft" icon="calendar" disabled={rows.length === 0} onClick={exportIcs}>{t("exportIcs")}</Button><Seg label={t("window")} value={within} onChange={setWithin} options={[["30", t("w30")], ["60", t("w60")], ["90", t("w90")], ["180", t("w180")]]} /></>} />
      <div className={s.kpis}>
        {BUCKETS.map((b) => <Kpi key={b} label={label(b)} value={radar.isLoading ? "…" : n(groups[b]?.length ?? 0)} tone={b === "expired" || b === "d7" ? ((groups[b]?.length ?? 0) ? "bad" : "ok") : b === "d30" ? "warn" : undefined} />)}
      </div>
      <Panel title={t("callToday")} id="rd-call" flush right={<span className={s.small}>{digest.data ? t("callCount", { n: digest.data.documents, c: digest.data.clients.length }) : null}</span>}>
        <QueryBoundary q={digest} rows={2}>
          {(digest.data?.clients ?? []).length === 0 ? <div className={s.body}><EmptyState icon="check-circle" title={t("callEmpty")} text={t("callEmptyText")} /></div> : (
            <ul className={s.list}>
              {digest.data!.clients.map((c) => (
                <li key={`${c.type}-${c.id}`}>
                  <div className={s.grow}>
                    <b>{c.type === "company" ? <Link className={s.lnk} href={`/staff/companies/${c.id}`}>{c.client}</Link> : c.client}</b>
                    <div className={`${s.small} ${s.muted}`}>{c.items.map((i) => `${bi(i.name)} (${i.owner})`).join(", ")}</div>
                  </div>
                  <DaysChip days={Math.min(...c.items.map((i) => i.days_left))} />
                  {c.phone ? <a className={s.lnk} dir="ltr" href={`tel:${c.phone.replace(/\s/g, "")}`}><Icon name="phone" size={14} /> {c.phone}</a> : <span className={s.muted}>{t("noPhone")}</span>}
                  <Button size="sm" variant="soft" icon="whatsapp" onClick={() => setRem({ client: c.client, phone: c.phone, items: c.items })}>{t("remind")}</Button>
                </li>
              ))}
            </ul>
          )}
        </QueryBoundary>
      </Panel>
      <Panel title={t("all")} id="rd-all" flush right={<><Button size="sm" variant="soft" icon="whatsapp" disabled={chosen.length === 0} onClick={() => setBulk(true)}>{t("remindSelected", { n: chosen.length })}</Button><Seg label={t("bucket")} value={bucket} onChange={setBucket} options={[["all", t("allBuckets")], ...BUCKETS.map((b) => [b, label(b)] as [string, string])]} /></>}>
        <QueryBoundary q={radar} rows={5}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="check-circle" title={t("emptyTitle")} text={t("emptyText")} /></div> : (
            <div className={s.tableWrap} tabIndex={0}>
              <table className={s.tbl}>
                <caption className={s.sr}>{t("all")}</caption>
                <thead><tr><th scope="col" className={s.checkboxCol}><span className={s.sr}>{t("select")}</span></th><th scope="col">{t("client")}</th><th scope="col">{t("owner")}</th><th scope="col">{t("document")}</th><th scope="col">{t("expires")}</th><th scope="col">{t("left")}</th><th scope="col"><span className={s.sr}>{t("actions")}</span></th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.document_id}>
                      <td><Checkbox label={<span className={s.sr}>{r.owner}</span>} checked={sel.has(r.document_id)} onChange={() => toggleSel(r.document_id)} /></td>
                      <td>{r.client_type === "company" && r.client_id ? <Link className={s.lnk} href={`/staff/companies/${r.client_id}`}>{r.client}</Link> : r.client}</td>
                      <td>{r.owner}</td><td>{bi(r.name)}</td><td>{d(r.expiry_date)}</td><td><DaysChip days={r.days_left} /></td>
                      <td><span className={s.rowActions}>
                        <Button size="sm" variant="soft" icon="whatsapp" onClick={() => setRem({ client: r.client ?? r.owner, phone: null, items: [r] })}>{t("remind")}</Button>
                        <RemindNowButton documentId={r.document_id} />
                        <RenewButton item={r} />
                      </span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryBoundary>
      </Panel>
      {bulk ? <BulkReminders items={chosen} phones={new Map((digest.data?.clients ?? []).map((c) => [`${c.type}-${c.id}`, c.phone]))} onClose={() => setBulk(false)} /> : null}
      {rem ? <ReminderDialog open onClose={() => setRem(null)} client={rem.client} phone={rem.phone} items={rem.items} /> : null}
    </div>
  );
}

/** One message per client for the selected documents: copy it or open WhatsApp, client by client. */
function BulkReminders({ items, phones, onClose }: { items: A.RadarItem[]; phones: Map<string, string | null>; onClose: () => void }) {
  const t = useTranslations("staff.radar");
  const { bi } = useLoc();
  const { ok } = useNotify();
  const tpl = useQuery({ queryKey: ["staff", "templates"], queryFn: A.listTemplates, staleTime: 600_000 });
  const groups = new Map<string, A.RadarItem[]>();
  for (const i of items) { const k = `${i.client_type}-${i.client_id}`; groups.set(k, [...(groups.get(k) ?? []), i]); }
  const body = bi((tpl.data ?? []).find((x) => x.key === "canned_exp30")?.body ?? { en: "Hello {name}, your {doc} expires {days}.", ar: "مرحباً {name}، تنتهي {doc} {days}." });
  const msg = (client: string, list: A.RadarItem[]) => body.replace(/\{name\}/g, client).replace(/\{doc\}/g, list.map((i) => `${bi(i.name)} (${i.owner})`).join(", ")).replace(/\{days\}/g, t("inDays", { n: Math.min(...list.map((i) => i.days_left)) }));
  return (
    <Dialog open onClose={onClose} title={t("bulkTitle", { n: groups.size })} description={t("bulkHelp")} wide footer={<Button variant="ghost" onClick={onClose}>{t("close")}</Button>}>
      <ul className={s.list} style={{ margin: "0 -16px" }}>
        {[...groups.entries()].map(([k, list]) => {
          const client = list[0]!.client ?? list[0]!.owner;
          const text = msg(client, list);
          const phone = phones.get(k) ?? null;
          return (
            <li key={k} style={{ alignItems: "flex-start" }}>
              <div className={s.grow}><b>{client}</b><p className={`${s.small} ${s.muted}`} style={{ margin: "2px 0" }} dir="auto">{text}</p></div>
              <Button size="sm" variant="soft" icon="file" onClick={() => { void navigator.clipboard?.writeText(text); ok(t("copied")); }}>{t("copy")}</Button>
              {phone ? <Button size="sm" variant="whatsapp" icon="whatsapp" href={`https://wa.me/${phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(text)}`} target="_blank">{t("openWhatsapp")}</Button> : null}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
