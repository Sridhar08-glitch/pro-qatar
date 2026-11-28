"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { isApiError } from "@/lib/api/errors";
import { intlLocale } from "@/lib/format";
import { useCan, useCompany } from "../CompanyProvider";
import { CDialog, Chip, DaysChip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, dayTone, useFmt } from "../kit";
import { getRadar, renewExpiry, saveBlob, type RadarItem } from "./api";
import { buildIcs, eventsByDay, icsItems, urgencyClass } from "./ics";

export function RenewalsPage() {
  const t = useTranslations("company.money.renewals");
  const f = useFmt();
  const can = useCan();
  const toast = useToast();
  const router = useRouter();
  const qc = useQueryClient();
  const { companyId } = useCompany();
  const today = new Date();
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [sel, setSel] = useState<number | null>(null);
  const [bulk, setBulk] = useState(false);
  const q = useQuery({ queryKey: ["radar", companyId, 365], queryFn: ({ signal }) => getRadar(365, signal) });
  const items = useMemo(() => [...(q.data?.items ?? [])].sort((a, b) => a.days_left - b.days_left), [q.data]);
  const y = cursor.getFullYear();
  const m = cursor.getMonth();
  const ev = useMemo(() => eventsByDay(items, y, m), [items, y, m]);
  const tag = intlLocale(f.locale);
  const name = (i: RadarItem) => `${i.owner ? `${i.owner} · ` : ""}${f.L(i.name)}`;
  const short = (i: RadarItem) => `${i.owner ? i.owner.split(" ")[0] : t("company")} · ${f.L(i.name)}`;
  const list = sel ? (ev[sel] ?? []) : items.filter((i) => i.days_left >= -15 && i.days_left <= 90);
  const first = new Date(y, m, 1).getDay();
  const dim = new Date(y, m + 1, 0).getDate();
  const isNow = today.getFullYear() === y && today.getMonth() === m;
  const dow = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(tag, { weekday: "short" }).format(new Date(2024, 0, 7 + i)));

  const renew = useMutation({
    mutationFn: (id: number) => renewExpiry(id),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["company"] });
      toast.success(t("renewOpened", { ref: r.ref }));
      router.push(`/company/requests/${r.ref}`);
    },
    onError: (e) => toast.error(isApiError(e) && e.code === "no_renewal_service" ? t("noRenewalService") : t("renewFailed"), e instanceof Error && !(isApiError(e) && e.code === "no_renewal_service") ? e.message : undefined),
  });
  const exportIcs = () => {
    const ics = buildIcs(icsItems(items, name));
    saveBlob("proqatar-renewals.ics", new Blob([ics], { type: "text/calendar" }));
    toast.success(t("icsDone"));
  };
  const dueSoon = items.filter((i) => i.renewable && i.days_left <= 30);
  const row = (it: RadarItem) => (
    <div className="nx" key={`${it.document_id}`} data-testid="renewal-row">
      <span className={`ib ${dayTone(it.days_left)}`}><Icon name={it.document_type === "health-card" ? "heart" : it.owner ? "id" : "building"} size={18} /></span>
      <div className="t">
        <b>{name(it)}</b>
        <small>{f.whenTxt(it.days_left)} · {f.date(it.expiry_date)}</small>
      </div>
      <DaysChip days={it.days_left} sm />
      {it.renewable && can("requests.create") ? (
        <button type="button" className="btn primary sm" disabled={renew.isPending} onClick={() => renew.mutate(it.document_id)}>{t("renewNow")}</button>
      ) : null}
    </div>
  );
  return (
    <>
      <PageHead title={t("title")} sub={t("sub")}>
        <Button variant="ghost" icon="download" onClick={exportIcs} disabled={!items.length}>{t("export")}</Button>
        {can("requests.create") ? (
          <Button icon="refresh" onClick={() => setBulk(true)} disabled={!dueSoon.length}>{t("renewAll")}</Button>
        ) : null}
      </PageHead>
      {q.isLoading ? <LoadingBlock rows={4} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {q.data ? (
        <div className="g12">
          <section className="card s7" aria-label={t("calendar")}>
            <div className="card-h">
              <h2>{new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(cursor)}</h2>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn ghost sm icon" aria-label={t("prev")} onClick={() => { setSel(null); setCursor(new Date(y, m - 1, 1)); }}>
                  <span className="ico" style={{ transform: `scaleX(${f.ar ? 1 : -1})` }}><Icon name="chevron-right" size={16} /></span>
                </button>
                <button type="button" className="btn ghost sm" onClick={() => { setSel(null); setCursor(new Date(today.getFullYear(), today.getMonth(), 1)); }}>{t("today")}</button>
                <button type="button" className="btn ghost sm icon" aria-label={t("next")} onClick={() => { setSel(null); setCursor(new Date(y, m + 1, 1)); }}>
                  <span className="ico" style={{ transform: `scaleX(${f.ar ? -1 : 1})` }}><Icon name="chevron-right" size={16} /></span>
                </button>
              </div>
            </div>
            <div className="card-b">
              <div className="cal big" data-testid="calendar">
                {dow.map((d, i) => <div className="dn" key={i}>{d}</div>)}
                {Array.from({ length: first }, (_, i) => <div key={`o${i}`} className="d out" style={{ visibility: "hidden" }} />)}
                {Array.from({ length: dim }, (_, i) => {
                  const d = i + 1;
                  const e = ev[d] ?? [];
                  return (
                    <button key={d} type="button" className={`d${isNow && d === today.getDate() ? " today" : ""}${sel === d ? " sel" : ""}`} onClick={() => setSel(sel === d ? null : d)} aria-label={`${f.num(d)}${e.length ? `: ${f.num(e.length)}` : ""}`} aria-pressed={sel === d}>
                      <span className="dd">{f.num(d)}</span>
                      <span className="evs">
                        {e.slice(0, 2).map((x) => <span key={x.document_id} className={`ev ${urgencyClass(x.days_left)}`}>{short(x)}</span>)}
                        {e.length > 2 ? <span className="more">+{f.num(e.length - 2)}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
          <section className="card s5" aria-label={t("list")}>
            <div className="card-h">
              <h2>{sel ? new Intl.DateTimeFormat(tag, { day: "numeric", month: "long" }).format(new Date(y, m, sel)) : t("next90")}</h2>
              {sel ? <button type="button" className="linkbtn" onClick={() => setSel(null)}>{t("showAll")}</button> : null}
            </div>
            <div className="card-b" style={{ maxHeight: 640, overflow: "auto" }} aria-live="polite">
              {list.length ? list.map(row) : <div className="empty"><p>{sel ? t("nothingDay") : items.length ? t("nothingSoon") : t("nothingAtAll")}</p></div>}
            </div>
          </section>
        </div>
      ) : null}
      {q.data && items.length === 0 ? <div style={{ marginTop: 16 }}><EmptyBlock icon="calendar" title={t("emptyTitle")} text={t("emptyText")} action={<Button href="/company/documents" variant="soft" icon="upload">{t("addDocs")}</Button>} /></div> : null}
      {bulk ? <BulkDialog items={dueSoon} name={name} onClose={() => setBulk(false)} /> : null}
    </>
  );
}

function BulkDialog({ items, name, onClose }: { items: RadarItem[]; name: (i: RadarItem) => string; onClose: () => void }) {
  const t = useTranslations("company.money.renewals");
  const qc = useQueryClient();
  const toast = useToast();
  const [sel, setSel] = useState<Set<number>>(() => new Set(items.map((i) => i.document_id)));
  const [out, setOut] = useState<{ id: number; ref?: string; error?: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const res: { id: number; ref?: string; error?: string }[] = [];
    for (const it of items.filter((i) => sel.has(i.document_id))) {
      try {
        const r = await renewExpiry(it.document_id);
        res.push({ id: it.document_id, ref: r.ref });
      } catch (e) {
        res.push({ id: it.document_id, error: isApiError(e) && e.code === "no_renewal_service" ? t("noRenewalService") : e instanceof Error ? e.message : t("renewFailed") });
      }
    }
    setOut(res);
    setBusy(false);
    void qc.invalidateQueries({ queryKey: ["company"] });
    void qc.invalidateQueries({ queryKey: ["radar"] });
    if (res.some((r) => r.ref)) toast.success(t("bulkDone", { count: res.filter((r) => r.ref).length }));
  };
  return (
    <CDialog open onClose={onClose} title={t("renewAll")} description={t("bulkDesc")} footer={out ? <Button onClick={onClose}>{t("close")}</Button> : <><Button variant="ghost" onClick={onClose}>{t("cancel")}</Button><Button onClick={() => void run()} loading={busy} disabled={sel.size === 0}>{t("bulkGo", { count: sel.size })}</Button></>}>
      <ul className="stack" style={{ listStyle: "none" }}>
        {items.map((it) => {
          const r = out?.find((x) => x.id === it.document_id);
          return (
            <li key={it.document_id} className="nx">
              {out ? null : <input type="checkbox" className="cb" checked={sel.has(it.document_id)} aria-label={name(it)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(it.document_id)) n.delete(it.document_id); else n.add(it.document_id); return n; })} />}
              <div className="t"><b>{name(it)}</b><small>{it.expiry_date}</small></div>
              {r ? r.ref ? <Chip tone="ok">{r.ref}</Chip> : <Chip tone="bad" title={r.error}>{r.error}</Chip> : <DaysChip days={it.days_left} sm />}
            </li>
          );
        })}
      </ul>
    </CDialog>
  );
}
