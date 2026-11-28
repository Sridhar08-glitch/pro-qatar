"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/forms/Input";
import * as A from "./api";
import { Callout, Kpi, PageHead, Panel, QueryBoundary, css as s, useLoc, useNotify } from "./kit";
import { SetupChecklist } from "./Overview";

/** Platform: demo data load/purge (admin only; the API refuses unless ALLOW_DEMO_DATA), system status and the go-live checklist. */
export function Platform() {
  const t = useTranslations("staff.platform");
  const tc = useTranslations("staff.common");
  const { n } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const q = useQuery({ queryKey: ["staff", "demo"], queryFn: ({ signal }) => A.getDemo(signal) });
  const [dlg, setDlg] = useState<null | "load" | "purge">(null);
  const [typed, setTyped] = useState("");
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const refresh = () => { void qc.invalidateQueries(); };
  const dry = useMutation({ mutationFn: () => A.purgeDemo(true), onSuccess: (r) => setPreview(r), onError: fail });
  const load = useMutation({ mutationFn: () => A.loadDemo(), onSuccess: () => { ok(t("loaded")); setDlg(null); refresh(); }, onError: fail });
  const purge = useMutation({ mutationFn: () => A.purgeDemo(false), onSuccess: () => { ok(t("purged")); setDlg(null); setTyped(""); setPreview(null); refresh(); }, onError: fail });
  const d = q.data;
  const models = Object.entries(d?.records_by_model ?? {}).sort((a, b) => b[1] - a[1]);
  const total = d?.counts?.records ?? 0;
  const close = () => { setDlg(null); setTyped(""); setPreview(null); };
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={d ? <Badge tone={d.demo_mode ? "gold" : "ok"}>{d.demo_mode ? t("demoLoaded") : t("noDemo")}</Badge> : null} />
      <QueryBoundary q={q} rows={4}>
        {d ? (
          <>
            {d.demo_mode ? <Callout tone="warn" icon="alert">{t("bannerNote")}</Callout> : null}
            {!d.demo_allowed ? <Callout tone="info" icon="lock">{t("notAllowed")}</Callout> : null}
            <div className={s.kpis}>
              <Kpi label={t("kRecords")} value={n(total)} tone={d.demo_mode ? "gold" : "ok"} />
              <Kpi label={t("kUsers")} value={n(d.counts.users ?? 0)} />
              <Kpi label={t("kCompanies")} value={n(d.counts.companies ?? 0)} />
              <Kpi label={t("kIndividuals")} value={n(d.counts.individuals ?? 0)} />
            </div>
            <div className={s.split}>
              <Panel title={t("demoData")} id="pl-demo">
                <p style={{ marginTop: 0 }}>{t("demoText")}</p>
                <div className={s.row + " " + s.wrap}>
                  <Button icon="download" disabled={!d.demo_allowed || d.demo_mode} onClick={() => setDlg("load")}>{t("load")}</Button>
                  <Button variant="danger" icon="x" disabled={!d.demo_mode} onClick={() => { setDlg("purge"); dry.mutate(); }}>{t("purge")}</Button>
                </div>
                {d.demo_mode && models.length ? (
                  <>
                    <h3 style={{ fontSize: 13.5, margin: "16px 0 6px" }}>{t("whatIsLoaded")}</h3>
                    <div className={s.tableWrap} tabIndex={0} style={{ maxHeight: 280, overflow: "auto" }}><table className={s.tbl}><caption className={s.sr}>{t("whatIsLoaded")}</caption><thead><tr><th scope="col">{t("model")}</th><th scope="col" className={s.end}>{t("rows")}</th></tr></thead>
                      <tbody>{models.map(([m, c]) => (<tr key={m}><td className={s.mono}>{m}</td><td className={`${s.end} ${s.num}`}>{n(c)}</td></tr>))}</tbody></table></div>
                  </>
                ) : null}
              </Panel>
              <SetupChecklist />
            </div>
          </>
        ) : null}
      </QueryBoundary>
      <Dialog open={dlg === "load"} onClose={close} title={t("loadTitle")} description={t("loadText")} dismissOnScrim={false}
        footer={<><Button variant="ghost" onClick={close}>{tc("cancel")}</Button><Button loading={load.isPending} onClick={() => load.mutate()}>{t("load")}</Button></>}>
        <Callout tone="warn" icon="alert">{t("loadWarn")}</Callout>
      </Dialog>
      <Dialog open={dlg === "purge"} onClose={close} title={t("purgeTitle")} description={t("purgeText")} dismissOnScrim={false}
        footer={<><Button variant="ghost" onClick={close}>{tc("cancel")}</Button><Button variant="danger" loading={purge.isPending} disabled={typed.trim().toUpperCase() !== "PURGE"} onClick={() => purge.mutate()}>{t("purge")}</Button></>}>
        <div className={s.form}>
          <div aria-live="polite">{dry.isPending ? <p className={s.muted}>{t("dryRunning")}</p> : preview ? <pre className={s.pre} dir="ltr">{JSON.stringify(preview, null, 2).slice(0, 900)}</pre> : null}</div>
          <Input label={t("typePurge")} value={typed} onChange={(e) => setTyped(e.target.value)} dir="ltr" autoComplete="off" />
        </div>
      </Dialog>
    </div>
  );
}
