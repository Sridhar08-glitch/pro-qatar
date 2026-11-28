"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { isApiError } from "@/lib/api/errors";
import { daysLeft } from "@/lib/format";
import { useAuth } from "@/components/auth/AuthProvider";
import { CDialog, DaysChip, ErrorBlock, LoadingBlock, dayTone, dayUrg, useFmt } from "../kit";
import { useCan } from "../CompanyProvider";
import { renewDocument, type FixItem, type RadarItem } from "./api";
import { iconOf } from "./docKinds";
import { openRequestFor, renewHref, useActivity, useCompliance, useCompanyRequests, useEmployeesLite, useOpenDocumentRequests, useRadar, useUpdatesFeed, useWalletBalance } from "./hooks";
import { Radar } from "./Radar";
import { ScoreTrend } from "../trust/ScoreTrend";

function Ring({ value, label, ofLabel }: { value: number; label: string; ofLabel: string }) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const col = value >= 85 ? "var(--ok)" : value >= 70 ? "var(--gold-500)" : "var(--bad)";
  return (
    <div className="ring">
      <svg viewBox="0 0 132 132" role="img" aria-label={label}>
        <circle cx="66" cy="66" r={r} fill="none" stroke="var(--bg-2)" strokeWidth="12" />
        <circle cx="66" cy="66" r={r} fill="none" stroke={col} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${((c * value) / 100).toFixed(1)} ${c.toFixed(1)}`} />
      </svg>
      <div className="rv">
        <b>{value}</b>
        <span>{ofLabel}</span>
      </div>
    </div>
  );
}

function MiniCal({ items }: { items: RadarItem[] }) {
  const f = useFmt();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const first = new Date(y, m, 1).getDay();
  const dim = new Date(y, m + 1, 0).getDate();
  const ev: Record<number, RadarItem[]> = {};
  for (const it of items) {
    const d = new Date(`${it.expiry_date}T00:00:00`);
    if (d.getFullYear() === y && d.getMonth() === m) (ev[d.getDate()] ??= []).push(it);
  }
  const tag = f.ar ? "ar-QA" : "en-GB";
  const cells: ReactNode[] = [];
  for (let i = 0; i < 7; i++)
    cells.push(
      <div key={`n${i}`} className="dn">
        {new Date(2024, 0, 7 + i).toLocaleDateString(tag, { weekday: "narrow" })}
      </div>,
    );
  for (let i = 0; i < first; i++) cells.push(<div key={`e${i}`} />);
  for (let d = 1; d <= dim; d++) {
    const e = ev[d];
    const cls = `d${d === now.getDate() ? " today" : ""}`;
    cells.push(
      e ? (
        <Link key={d} href="/company/renewals" className={cls} aria-label={`${f.num(d)}: ${e.length}`}>
          {f.num(d)}
          <i>
            {e.slice(0, 3).map((x) => (
              <b key={x.document_id} className={dayUrg(x.days_left)} />
            ))}
          </i>
        </Link>
      ) : (
        <div key={d} className={cls}>
          {f.num(d)}
        </div>
      ),
    );
  }
  return <div className="cal">{cells}</div>;
}

/** "Renew all expiring": one renewal request per renewable document through POST /expiry/{id}/renew/, with a per-item result. */
function BulkRenewDialog({ onClose, items }: { onClose: () => void; items: RadarItem[] }) {
  const t = useTranslations("company.core.bulk");
  const f = useFmt();
  const qc = useQueryClient();
  const toast = useToast();
  const [sel, setSel] = useState<Set<number>>(() => new Set(items.map((i) => i.document_id)));
  const [res, setRes] = useState<Record<number, string>>({});
  const run = useMutation({
    mutationFn: async () => {
      const out: Record<number, string> = {};
      for (const it of items.filter((i) => sel.has(i.document_id))) {
        try {
          const r = await renewDocument(it.document_id);
          out[it.document_id] = `ok:${r.ref}`;
        } catch (e) {
          out[it.document_id] = `err:${isApiError(e) ? e.message : "error"}`;
        }
      }
      return out;
    },
    onSuccess: (out) => {
      setRes(out);
      const okN = Object.values(out).filter((v) => v.startsWith("ok:")).length;
      toast.push({ tone: okN ? "ok" : "bad", title: t("done", { ok: okN, total: Object.keys(out).length }) });
      void qc.invalidateQueries({ queryKey: ["company"] });
    },
  });
  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const finished = Object.keys(res).length > 0;
  return (
    <CDialog
      open
      onClose={onClose}
      title={t("title")}
      description={t("lead")}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            {finished ? t("close") : t("cancel")}
          </button>
          {!finished ? (
            <button type="button" className="btn primary" disabled={sel.size === 0 || run.isPending} onClick={() => run.mutate()}>
              {run.isPending ? t("working") : t("create", { count: sel.size })}
            </button>
          ) : null}
        </>
      }
    >
      {items.length === 0 ? (
        <p className="muted">{t("none")}</p>
      ) : (
        <div className="docs-need" aria-live="polite">
          {items.map((it) => {
            const r = res[it.document_id];
            return (
              <label key={it.document_id} className="dn-i">
                <input type="checkbox" className="cb" checked={sel.has(it.document_id)} disabled={!!r || run.isPending} onChange={() => toggle(it.document_id)} />
                <div className="grow">
                  <b>
                    {it.owner} · {f.L(it.name)}
                  </b>
                  <br />
                  <span className="small muted">{f.whenTxt(it.days_left)}</span>
                </div>
                {r?.startsWith("ok:") ? (
                  <Link className="chip ok" href={`/company/requests/${r.slice(3)}`}>
                    {r.slice(3)}
                  </Link>
                ) : r ? (
                  <span className="chip bad" title={r.slice(4)}>
                    {t("failed")}
                  </span>
                ) : (
                  <DaysChip days={it.days_left} sm />
                )}
              </label>
            );
          })}
        </div>
      )}
    </CDialog>
  );
}

function fixText(fx: FixItem, f: ReturnType<typeof useFmt>, t: ReturnType<typeof useTranslations>): { title: string; sub: string } {
  const name = f.L(fx.document_name);
  if (fx.kind === "expired") return { title: t("fixExpired", { owner: fx.owner, doc: name }), sub: fx.days_left != null ? f.whenTxt(fx.days_left) : "" };
  if (fx.kind === "expiring") return { title: t("fixExpiring", { owner: fx.owner, doc: name }), sub: fx.days_left != null ? f.whenTxt(fx.days_left) : "" };
  return { title: t("fixMissing", { owner: fx.owner, doc: name }), sub: t("fixMissingSub") };
}

function Kpi({ icon, label, value, sub }: { icon: IconName; label: string; value: string; sub: ReactNode }) {
  return (
    <div className="card kpi">
      <span className="ico-b">
        <Icon name={icon} size={18} />
      </span>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="sub">{sub}</div>
    </div>
  );
}

/** Company overview: compliance score with the things to fix, what expires next, the Expiry Radar, KPIs, needed actions, this month, activity, quick actions. */
export function Overview() {
  const t = useTranslations("company.core.overview");
  const f = useFmt();
  const can = useCan();
  const { user } = useAuth();
  const compliance = useCompliance();
  const radar = useRadar(90);
  const requests = useCompanyRequests();
  const employees = useEmployeesLite();
  const docReq = useOpenDocumentRequests();
  const updates = useUpdatesFeed();
  const activity = useActivity();
  const wallet = useWalletBalance(can("billing.view"));
  const [bulk, setBulk] = useState(false);

  if (compliance.isLoading || radar.isLoading) return <LoadingBlock rows={4} />;
  if (compliance.isError || radar.isError)
    return (
      <ErrorBlock
        onRetry={() => {
          void compliance.refetch();
          void radar.refetch();
        }}
      />
    );
  const sc = compliance.data?.score ?? 0;
  const fix = compliance.data?.fix ?? [];
  const items = radar.data?.items ?? [];
  const reqList = requests.data ?? [];
  const over = items.filter((i) => i.days_left < 0).length;
  const n30 = items.filter((i) => i.days_left >= 0 && i.days_left <= 30).length;
  const n90 = items.filter((i) => i.days_left > 30 && i.days_left <= 90).length;
  const act = reqList.filter((r) => r.status === "needs-docs" || r.approval.status === "pending");
  const ready = reqList.filter((r) => r.status === "ready");
  const openReqs = reqList.filter((r) => r.status !== "done");
  const nextRows = [...items.filter((i) => i.days_left < 0).slice(0, 2), ...items.filter((i) => i.days_left >= 0 && i.days_left <= 60)].slice(0, 5);
  const renewable = items.filter((i) => i.renewable && i.days_left <= 30 && !openRequestFor(reqList, i));
  const hr = new Date().getHours();
  const greet = hr < 12 ? t("morning") : hr < 18 ? t("afternoon") : t("evening");
  const first = (f.ar && user?.name_ar ? user.name_ar : (user?.name ?? "")).split(" ")[0];
  const openDocs = (docReq.data ?? []).slice().sort((a, b) => ((a.due_date ?? "9999") < (b.due_date ?? "9999") ? -1 : 1));
  const unread = (updates.data ?? []).filter((u) => !u.read).length;
  const needEmp = (employees.data ?? []).filter((e) => e.next_expiry_days != null && e.next_expiry_days <= 30).length;
  const tag = f.ar ? "ar-QA" : "en-GB";
  const dateLabel = new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const pill = (tone: "bad" | "warn" | "info" | "ok", n: number, text: string, href: string) => (
    <Link className={`chip lg ${tone}`} href={href} style={{ textDecoration: "none" }}>
      <b>{f.num(n)}</b> {text}
    </Link>
  );
  const noData = items.length === 0 && reqList.length === 0 && (employees.data ?? []).length === 0;
  const firstDoc = openDocs[0];

  return (
    <>
      <div className="ph">
        <div>
          <div className="hello">
            <Icon name="calendar" size={15} />
            {dateLabel}
          </div>
          <h1>
            {greet}
            {first ? `, ${first}` : ""}
          </h1>
          <div className="row wrap" style={{ marginTop: 12, gap: 8 }}>
            {over ? pill("bad", over, t("expired"), "/company/renewals") : null}
            {act.length ? pill("warn", act.length, t("needDocs"), "/company/requests") : null}
            {pill("info", n30, t("within30"), "/company/renewals")}
            {ready.length ? pill("ok", ready.length, t("ready"), `/company/requests/${ready[0]?.ref}`) : null}
          </div>
        </div>
        <div className="acts">
          {can("employees.manage") ? (
            <Link className="btn ghost" href="/company/employees?add=1">
              <Icon name="user" size={16} />
              {t("addEmployee")}
            </Link>
          ) : null}
          {can("requests.create") ? (
            <Link className="btn primary" href="/company/requests/new">
              <Icon name="plus" size={16} />
              {t("newRequest")}
            </Link>
          ) : null}
        </div>
      </div>

      {openDocs.length || unread ? (
        <section className="act-banner" role="region" aria-label={t("actionNeeded")}>
          <span className="ab-ico">
            <Icon name={openDocs.length ? "upload" : "globe"} size={22} />
          </span>
          <div className="grow">
            <b>{openDocs.length ? t("docsRequested", { count: openDocs.length }) : t("newUpdates")}</b>
            <span>{firstDoc ? t("nextDeadline", { name: f.L(firstDoc.name), when: firstDoc.due_date ? f.whenTxt(daysLeft(firstDoc.due_date)) : t("noDeadline") }) : t("readUpdates")}</span>
          </div>
          {openDocs.length ? (
            <Link className="btn primary" href="/company/requested-documents">
              {t("uploadNow")}
            </Link>
          ) : null}
          {unread ? (
            <Link className="btn ghost" href="/company/updates">
              {t("viewUpdates", { count: unread })}
            </Link>
          ) : null}
        </section>
      ) : null}

      {noData ? (
        <section className="card" style={{ marginBottom: 16 }}>
          <div className="empty">
            <h3>{t("emptyTitle")}</h3>
            <p>{t("emptyText")}</p>
            <div className="row wrap" style={{ justifyContent: "center" }}>
              {can("employees.manage") ? (
                <Link className="btn primary" href="/company/employees?add=1">
                  {t("addFirst")}
                </Link>
              ) : null}
              {can("requests.create") ? (
                <Link className="btn ghost" href="/company/requests/new">
                  {t("newRequest")}
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <div className="g12 eq">
        <section className="card score-card s5" aria-labelledby="h-score">
          <div className="score-top">
            <Ring value={sc} label={t("scoreLabel", { value: sc })} ofLabel={t("of100")} />
            <div>
              <div className="eyebrow">{t("areWeCompliant")}</div>
              <h2 id="h-score">{fix.length === 0 ? t("scoreStrong") : sc >= 85 ? t("scoreGoodFix", { count: fix.length }) : t("scoreNeedsWork")}</h2>
              <p>{t("scoreBasis", { checked: f.num(compliance.data?.checked ?? 0), issues: f.num(compliance.data?.issues_total ?? 0) })}</p>
              <ScoreTrend />
            </div>
          </div>
          <div className="fixlist">
            <div className="sec-t" style={{ margin: "14px 22px 2px" }}>
              <span>{fix.length ? t("fixTitle", { count: fix.length }) : t("fixNone")}</span>
            </div>
            {fix.map((fx, i) => {
              const tx = fixText(fx, f, t);
              const empId = fx.owner_ref.startsWith("employee:") ? Number(fx.owner_ref.split(":")[1]) : null;
              const href = (fx.renewal_service ? renewHref({ renewal_service: fx.renewal_service, employee_id: empId }) : null) ?? "/company/documents";
              return (
                <Link key={`${fx.document_id}-${i}`} className="fix" href={href} style={{ color: "inherit", textDecoration: "none" }}>
                  <span className="n">{f.num(i + 1)}</span>
                  <span className="t">
                    {tx.title}
                    <small>{tx.sub}</small>
                  </span>
                  <span className="ico mir">
                    <Icon name="chevron-right" size={16} />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="card s7" aria-labelledby="h-next">
          <div className="card-h">
            <div>
              <h2 id="h-next">{t("nextTitle")}</h2>
              <div className="sub">{t("nextSub")}</div>
            </div>
            <Link className="linkbtn" href="/company/renewals">
              {t("allRenewals")}
              <span className="ico mir">
                <Icon name="arrow" size={14} />
              </span>
            </Link>
          </div>
          <div className="card-b">
            {nextRows.length === 0 ? (
              <p className="muted">{t("nothingSoon")}</p>
            ) : (
              nextRows.map((it) => {
                const rq = openRequestFor(reqList, it);
                const url = renewHref(it);
                return (
                  <div className="nx" key={it.document_id}>
                    <span className={`ib ${dayTone(it.days_left)}`}>
                      <Icon name={iconOf(it.document_type)} size={19} />
                    </span>
                    <div className="t">
                      <b>
                        {it.employee_id ? `${it.owner} · ` : ""}
                        {f.L(it.name)}
                      </b>
                      <small>
                        {f.whenTxt(it.days_left)} · {f.date(it.expiry_date)}
                      </small>
                    </div>
                    <DaysChip days={it.days_left} sm />
                    {rq ? (
                      <Link className="btn soft sm" href={`/company/requests/${rq.ref}`}>
                        {t("track")}
                      </Link>
                    ) : url && can("requests.create") ? (
                      <Link className="btn primary sm" href={url}>
                        {t("renewNow")}
                      </Link>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
          <div className="stat-row">
            <div className={over ? "hot" : ""}>
              <b>{f.num(over)}</b>
              <span>{t("overdue")}</span>
            </div>
            <div>
              <b>{f.num(n30)}</b>
              <span>{t("next30")}</span>
            </div>
            <div>
              <b>{f.num(n90)}</b>
              <span>{t("d31to90")}</span>
            </div>
          </div>
        </section>

        <section className="card s12" aria-labelledby="h-radar">
          <div className="card-h">
            <div>
              <h2 id="h-radar">{t("radarTitle")}</h2>
              <div className="sub">{t("radarSub")}</div>
            </div>
            <Link className="btn soft sm" href="/company/renewals">
              <Icon name="calendar" size={15} />
              {t("calendarView")}
            </Link>
          </div>
          <Radar items={items} requests={reqList} />
        </section>

        <div className="s12">
          <div className="kpis">
            <Kpi icon="users" label={t("kpiEmployees")} value={f.num((employees.data ?? []).length)} sub={needEmp ? t("kpiEmployeesSub", { count: needEmp }) : t("kpiEmployeesOk")} />
            <Kpi icon="file" label={t("kpiOpen")} value={f.num(openReqs.length)} sub={t("kpiOpenSub", { count: act.length })} />
            <Kpi icon="upload" label={t("kpiDocs")} value={f.num(openDocs.length)} sub={openDocs.length ? <Link href="/company/requested-documents">{t("uploadNow")}</Link> : t("kpiDocsOk")} />
            {can("billing.view") ? (
              <Kpi icon="wallet" label={t("kpiWallet")} value={wallet.data ? f.money(wallet.data.balance_minor) : "–"} sub={<Link href="/company/billing">{t("topUp")}</Link>} />
            ) : (
              <Kpi icon="shield" label={t("kpiScore")} value={f.num(sc)} sub={t("of100")} />
            )}
          </div>
        </div>

        <section className="card s4" aria-labelledby="h-act">
          <div className="card-h">
            <h2 id="h-act">{t("needsAction")}</h2>
            <span className={`chip ${act.length ? "warn" : "ok"}`}>
              {f.num(act.length + ready.length)} {t("open")}
            </span>
          </div>
          <div className="card-b">
            {[...act, ...ready].slice(0, 6).map((r) => (
              <div className="nx" key={r.ref}>
                <span className={`ib ${r.status === "ready" ? "ok" : "warn"}`}>
                  <Icon name={r.status === "ready" ? "truck" : r.approval.status === "pending" ? "shield" : "upload"} size={19} />
                </span>
                <div className="t">
                  <b>{f.L(r.service?.name ?? r.bundle?.name)}</b>
                  <small>
                    {r.subjects[0]?.name ?? r.owner.name}
                    {r.subjects.length > 1 ? ` +${f.num(r.subjects.length - 1)}` : ""}
                  </small>
                </div>
                <Link className={`btn ${r.status === "ready" ? "soft" : "primary"} sm`} href={`/company/requests/${r.ref}`}>
                  {r.status === "ready" ? t("details") : r.approval.status === "pending" ? t("review") : t("upload")}
                </Link>
              </div>
            ))}
            {act.length + ready.length === 0 ? (
              <div className="empty">
                <p>{t("allClear")}</p>
              </div>
            ) : null}
          </div>
        </section>

        <section className="card s4" aria-labelledby="h-cal">
          <div className="card-h">
            <div>
              <h2 id="h-cal">{new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(new Date())}</h2>
              <div className="sub">{t("renewalsThisMonth")}</div>
            </div>
          </div>
          <div className="card-b">
            <MiniCal items={items} />
          </div>
        </section>

        <section className="card s4" aria-labelledby="h-feed">
          <div className="card-h">
            <h2 id="h-feed">{t("recent")}</h2>
          </div>
          <div className="card-b">
            {(activity.data ?? []).length === 0 ? (
              <p className="muted">{t("noActivity")}</p>
            ) : (
              <ul className="feed">
                {(activity.data ?? []).slice(0, 5).map((n) => (
                  <li key={n.id}>
                    <span className={`fd ${n.tone}`}>
                      <Icon name={n.tone === "ok" ? "check-circle" : n.tone === "warn" || n.tone === "bad" ? "alert" : "bell"} size={16} />
                    </span>
                    <div>
                      {f.L(n.title)}
                      <small>{f.date(n.created_at)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="card pad s12" aria-labelledby="h-qa">
          <h2 id="h-qa" style={{ fontSize: 16, marginBottom: 12 }}>
            {t("quick")}
          </h2>
          <div className="qa">
            {can("requests.create") ? (
              <button type="button" onClick={() => setBulk(true)}>
                <Icon name="refresh" size={20} />
                {t("renewAll")}
              </button>
            ) : null}
            {can("requests.create") ? (
              <Link href="/company/requests/new">
                <Icon name="plus" size={20} />
                {t("newRequest")}
              </Link>
            ) : null}
            {can("employees.manage") ? (
              <Link href="/company/employees?add=1">
                <Icon name="user" size={20} />
                {t("addEmployee")}
              </Link>
            ) : null}
            {can("employees.manage") ? (
              <Link href="/company/employees?import=1">
                <Icon name="upload" size={20} />
                {t("importCsv")}
              </Link>
            ) : null}
            <Link href="/company/documents">
              <Icon name="file" size={20} />
              {t("documents")}
            </Link>
          </div>
        </section>
      </div>
      {bulk ? <BulkRenewDialog onClose={() => setBulk(false)} items={renewable} /> : null}
    </>
  );
}
