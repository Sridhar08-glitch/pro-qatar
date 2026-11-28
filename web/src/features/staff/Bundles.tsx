"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input } from "@/components/ui/forms/Input";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { Callout, PageHead, Panel, QueryBoundary, css as s, useCan, useLoc, useNotify } from "./kit";

/** Bundle builder: pick services, set the discount; the estimate is computed from the real catalogue fees (unknown amounts are flagged, never guessed). */
export function Bundles() {
  const t = useTranslations("staff.bundles");
  const tc = useTranslations("staff.common");
  const { bi, n, locale } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canEdit = useCan("catalogue");
  const bundles = useQuery({ queryKey: ["staff", "bundles"], queryFn: ({ signal }) => A.listBundles(signal) });
  const svc = useQuery({ queryKey: ["staff", "catalogue-services"], queryFn: ({ signal }) => A.listCatalogueServices(signal) });
  const [edit, setEdit] = useState<{ slug: string | null; name: A.Bi; discount: string; items: string[]; active: boolean } | null>(null);
  const [filter, setFilter] = useState("");
  const byId = useMemo(() => new Map((svc.data ?? []).map((x) => [x.id, x])), [svc.data]);
  const est = (items: string[], discount: number) => {
    let fee = 0, gov = 0, feeUnknown = false, govUnknown = false;
    for (const id of items) {
      const x = byId.get(id);
      if (!x) continue;
      if (x.our_fee.amount_minor === null) feeUnknown = true; else fee += x.our_fee.amount_minor;
      if (x.gov_fee.estimate_minor === null) govUnknown = true; else gov += x.gov_fee.estimate_minor;
    }
    const disc = Math.round((fee * discount) / 100);
    return { fee, gov, disc, total: fee - disc + gov, feeUnknown, govUnknown };
  };
  const save = useMutation({
    mutationFn: () => {
      const e = edit!;
      const body = { name: e.name, discount_pct: Number(e.discount || 0), items: e.items, active: e.active };
      return A.saveBundle(e.slug, e.slug ? body : { ...body, slug: e.name.en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") });
    },
    onSuccess: () => { ok(t("saved")); setEdit(null); void qc.invalidateQueries({ queryKey: ["staff", "bundles"] }); void qc.invalidateQueries({ queryKey: ["catalogue"] }); },
    onError: fail,
  });
  const list = bundles.data ?? [];
  const cand = (svc.data ?? []).filter((x) => x.active && (!filter || `${x.id} ${x.name.en} ${x.name.ar}`.toLowerCase().includes(filter.toLowerCase())));
  const e = edit ? est(edit.items, Number(edit.discount || 0)) : null;
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={canEdit ? <Button icon="plus" onClick={() => setEdit({ slug: null, name: { en: "", ar: "" }, discount: "0", items: [], active: true })}>{t("new")}</Button> : undefined} />
      <Callout tone="info" icon="briefcase">{t("oneInvoice")}</Callout>
      <QueryBoundary q={bundles} rows={4}>
        {list.length === 0 ? <EmptyState icon="briefcase" title={t("emptyTitle")} text={t("emptyText")} /> : (
          <div className={s.grid3}>
            {list.map((b) => {
              const x = est(b.items, b.discount_pct);
              return (
                <Panel key={b.id} title={bi(b.name)} id={`bd-${b.id}`} right={<>{b.active ? null : <Badge tone="neutral">{t("inactive")}</Badge>}{b.discount_pct ? <Badge tone="gold" dot={false}>-{n(b.discount_pct)}%</Badge> : <Badge tone="neutral" dot={false}>{t("noDiscount")}</Badge>}</>}>
                  <ul className={s.chk}>{b.items.map((id) => (<li key={id}><span className={s.chkI}>·</span><span>{byId.get(id) ? bi(byId.get(id)!.name) : id}</span></li>))}</ul>
                  <dl className={s.dl} style={{ marginTop: 10 }}>
                    <dt>{t("ourFees")}</dt><dd className={s.num}>{x.feeUnknown ? t("someUnset") : formatMoney(x.fee, locale)}</dd>
                    <dt>{t("govFees")}</dt><dd className={s.num}>{x.govUnknown ? t("someToConfirm") : formatMoney(x.gov, locale)}</dd>
                    {b.discount_pct && !x.feeUnknown ? (<><dt>{t("discount")}</dt><dd className={s.num}>-{formatMoney(x.disc, locale)}</dd></>) : null}
                  </dl>
                  {canEdit ? <div style={{ marginTop: 10 }}><Button size="sm" variant="soft" onClick={() => setEdit({ slug: b.id, name: b.name, discount: String(b.discount_pct), items: b.items, active: b.active })}>{tc("edit")}</Button></div> : null}
                </Panel>
              );
            })}
          </div>
        )}
      </QueryBoundary>
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.slug ? t("edit") : t("new")} wide
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>{tc("cancel")}</Button><Button loading={save.isPending} disabled={!edit || !edit.name.en.trim() || edit.items.length < 2} onClick={() => save.mutate()}>{tc("save")}</Button></>}>
        {edit ? (
          <div className={s.form}>
            <div className={s.fgrid}>
              <Input label="English" value={edit.name.en} onChange={(ev) => setEdit({ ...edit, name: { ...edit.name, en: ev.target.value } })} required />
              <Input label="العربية" dir="rtl" value={edit.name.ar} onChange={(ev) => setEdit({ ...edit, name: { ...edit.name, ar: ev.target.value } })} />
              <Input label={t("discountPct")} type="number" min={0} max={50} value={edit.discount} onChange={(ev) => setEdit({ ...edit, discount: ev.target.value })} hint={t("discountHint")} />
              <Checkbox label={t("active")} checked={edit.active} onChange={(ev) => setEdit({ ...edit, active: ev.target.checked })} />
            </div>
            <Input label={t("pick")} type="search" icon="search" value={filter} onChange={(ev) => setFilter(ev.target.value)} hint={t("pickHint", { n: edit.items.length })} />
            <ul className={s.list} style={{ maxHeight: 240, overflow: "auto", border: "1px solid var(--line)", borderRadius: 10 }}>
              {cand.slice(0, 80).map((x) => (
                <li key={x.id}><Checkbox label={bi(x.name)} checked={edit.items.includes(x.id)} onChange={(ev) => setEdit({ ...edit, items: ev.target.checked ? [...edit.items, x.id] : edit.items.filter((i) => i !== x.id) })} /></li>
              ))}
            </ul>
            {e ? (
              <Callout tone={e.feeUnknown || e.govUnknown ? "warn" : "info"} icon="receipt">
                {t("livePreview", { fees: e.feeUnknown ? t("someUnset") : formatMoney(e.fee, locale), gov: e.govUnknown ? t("someToConfirm") : formatMoney(e.gov, locale), total: e.feeUnknown || e.govUnknown ? t("incomplete") : formatMoney(e.total, locale) })}
              </Callout>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
