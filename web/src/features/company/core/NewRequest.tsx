"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { PriceTag } from "@/components/ui/PriceTag";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { DocumentSlot } from "@/features/apply/DocumentSlot";
import { useCatalogue } from "@/hooks/useCatalogue";
import { isApiError } from "@/lib/api/errors";
import { requestsApi } from "@/lib/api";
import type { Bundle, DocumentSlot as Slot, Page, PaymentResult, Service, ServiceRequest } from "@/lib/api/types";
import { api } from "@/lib/api/client";
import { results } from "@/lib/api/mappers";
import { useBusinessProfile } from "@/hooks/useSystem";
import { Av, ErrorBlock, LoadingBlock, PageHead, DaysChip, useFmt } from "../kit";
import { useCan } from "../CompanyProvider";
import { createCompanyRequest, estimate, getServiceDetail, useCompanyInfo, type Estimate, type NewRequestInput } from "./api";
import { useEmployeesLite } from "./hooks";
import { PayPanel } from "./PayPanel";

type Mode = "svc" | "bundle";
interface VaultLite {
  document_type: string;
  employee_id: number | null;
  current_file: unknown;
}
const STEPS = ["service", "who", "documents", "review", "payment", "confirm"] as const;
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(16).slice(2)}`);

interface Wiz {
  step: number;
  mode: Mode;
  svc: string | null;
  bundle: string | null;
  emps: Set<number>;
  hire: string;
  units: number;
  note: string;
  cat: string;
  q: string;
  auth: string;
  dur: number;
  pop: boolean;
  az: boolean;
  err: string;
}

/** Fee lines of an estimate with honest status: our fee, discount, government fee (at cost, status badge) and the total only when nothing is to be confirmed. */
function FeeBox({ est, qty }: { est: Estimate; qty: number }) {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  const ourNet = est.fee_minor - est.discount_minor;
  const govLines = est.lines.flatMap((l) => l.lines);
  const govStatus = govLines.every((l) => l.price_status === "verified") ? "verified" : govLines.every((l) => l.price_status === "to_confirm") ? "to_confirm" : "indicative";
  return (
    <div className="fee">
      <div>
        <span>
          {t("ourFee")}
          {qty > 1 ? <small>{f.num(qty)} × {f.money(Math.round(est.fee_minor / qty))}</small> : null}
        </span>
        {est.fee_to_confirm ? <span className="small">{t("requestQuote")}</span> : <span className="num">{f.money(est.fee_minor)}</span>}
      </div>
      {est.discount_minor ? (
        <div>
          <span>{t("discount")}</span>
          <span className="num" style={{ color: "var(--ok)" }}>
            <bdi dir="ltr">−{f.money(est.discount_minor)}</bdi>
          </span>
        </div>
      ) : null}
      <div>
        <span>
          {t("govFee")}
          <small>{t("govFeeSub")}</small>
        </span>
        <PriceTag amountMinor={est.gov_fee_to_confirm ? null : est.gov_fee_minor} status={govStatus} compact />
      </div>
      <div className="t">
        <span>{est.gov_fee_to_confirm || est.fee_to_confirm ? t("totalSoFar") : t("total")}</span>
        <span className="num">{f.money(ourNet + (est.gov_fee_to_confirm ? 0 : est.gov_fee_minor))}</span>
      </div>
    </div>
  );
}

export function NewRequest() {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  const can = useCan();
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();
  const company = useCompanyInfo();
  const cat = useCatalogue({ audience: "company" });
  const employees = useEmployeesLite();
  const profile = useBusinessProfile();
  const [w, setW] = useState<Wiz>({ step: 0, mode: "svc", svc: null, bundle: null, emps: new Set(), hire: "", units: 3, note: "", cat: "all", q: "", auth: "", dur: 0, pop: false, az: false, err: "" });
  const [created, setCreated] = useState<ServiceRequest | null>(null);
  const [paid, setPaid] = useState<PaymentResult | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const idem = useRef(newKey());
  const prefilled = useRef(false);

  // Prefill from links: ?service=rp-renew&employee=1,2 or ?bundle=hire
  useEffect(() => {
    if (prefilled.current || !cat.catalogue || !employees.isSuccess) return;
    prefilled.current = true;
    const svc = params.get("service") ?? params.get("svc");
    const bnd = params.get("bundle");
    const emp = (params.get("employee") ?? params.get("emp") ?? "").split(",").map(Number).filter((n) => Number.isFinite(n) && n > 0);
    setW((s) => {
      const next = { ...s, emps: new Set(emp.filter((id) => (employees.data ?? []).some((e) => e.id === id))) };
      if (bnd && cat.catalogue?.bundles.some((b) => b.id === bnd)) return { ...next, mode: "bundle", bundle: bnd, step: 1 };
      if (svc && cat.byId.get(svc)) return { ...next, svc, step: next.emps.size ? 3 : 1 };
      return next;
    });
  }, [cat.catalogue, cat.byId, employees.isSuccess, employees.data, params]);

  const service = w.mode === "svc" && w.svc ? cat.byId.get(w.svc) : undefined;
  const bundle: Bundle | undefined = w.mode === "bundle" && w.bundle ? cat.catalogue?.bundles.find((b) => b.id === w.bundle) : undefined;
  const itemIds = bundle ? bundle.items : service ? [service.id] : [];
  const details = useQueries({ queries: itemIds.map((id) => ({ queryKey: ["company", "service-detail", id], queryFn: ({ signal }: { signal?: AbortSignal }) => getServiceDetail(id, signal), staleTime: 10 * 60_000 })) });
  // The backend prices a bundle once (only the fleet bundle scales, by units), so a bundle never asks "who": hire has its own step, fleet asks for units.
  const perEmp = bundle ? false : !!details[0]?.data?.per_subject;
  const isHire = bundle?.id === "hire";
  const isFleet = bundle?.id === "fleet";
  const qty = isFleet ? w.units : perEmp ? Math.max(1, w.emps.size) : 1;
  const ready = !!service || !!bundle;
  const est = useQuery({
    queryKey: ["company", "estimate", w.mode, w.svc, w.bundle, qty],
    queryFn: ({ signal }) => estimate(bundle ? { bundle: bundle.id, quantity: isFleet ? w.units : undefined } : { service: service?.id }, qty, signal),
    enabled: ready,
  });
  const threshold = company.data?.approval.required ? company.data.approval.threshold_minor : null;
  const totalKnown = est.data ? est.data.fee_minor - est.data.discount_minor + (est.data.gov_fee_to_confirm ? 0 : est.data.gov_fee_minor) : 0;
  const needsApproval = threshold != null && totalKnown > threshold;
  const willWait = needsApproval && !can("requests.approve");

  const docsQ = useQuery({ queryKey: ["company", "vault-lite"], queryFn: ({ signal }) => api<Page<VaultLite> | VaultLite[]>("/documents/", { query: { page_size: 200 }, signal }).then((d) => results(d)), enabled: w.step >= 2 });
  const requiredDocs = useMemo(() => {
    const seen = new Map<string, { type: string; name: { en: string; ar: string }; required: boolean }>();
    for (const d of details) for (const x of d.data?.documents ?? []) if (!seen.has(x.document_type)) seen.set(x.document_type, { type: x.document_type, name: x.name, required: x.required });
    return [...seen.values()];
  }, [details]);
  const onFile = (type: string): boolean => {
    const rows = docsQ.data ?? [];
    if (!rows.length) return false;
    const subjects = perEmp ? [...w.emps] : [null];
    return subjects.length > 0 && subjects.every((id) => rows.some((r) => r.document_type === type && r.employee_id === id && r.current_file));
  };

  const input = (): NewRequestInput => {
    const body: NewRequestInput = bundle ? { bundle: bundle.id } : { service: service?.id };
    if (isHire) body.new_hire_name = w.hire.trim();
    else if (isFleet) body.quantity = w.units;
    else if (perEmp) body.employee_ids = [...w.emps];
    if (w.note.trim()) body.note = w.note.trim();
    return body;
  };
  const submit = useMutation({
    mutationFn: () => createCompanyRequest(input()),
    onSuccess: (r) => {
      setCreated(r);
      setSlots(r.documents ?? []);
      setW((s) => ({ ...s, step: 5 }));
      void qc.invalidateQueries({ queryKey: ["company"] });
      toast.success(t("created", { ref: r.ref }));
      window.scrollTo(0, 0);
    },
    onError: (e) => {
      const code = isApiError(e) ? e.code : "";
      setW((s) => ({ ...s, err: code === "quote_required" ? t("quoteRequired") : isApiError(e) ? e.message : t("failed") }));
    },
  });

  const set = (p: Partial<Wiz>) => setW((s) => ({ ...s, ...p, err: "" }));
  const next = () => {
    if (w.step === 0 && !ready) return toast.push({ tone: "warn", title: t("pickService") });
    if (w.step === 1) {
      if (isHire && w.hire.trim().length < 3) return set({ err: t("errHire") });
      if (isFleet && !(w.units >= 1)) return set({ err: t("errUnits") });
      if (perEmp && w.emps.size === 0) return set({ err: t("errEmployees") });
    }
    if (w.step === 3 && est.data && est.data.fee_to_confirm) return set({ err: t("quoteRequired") });
    if (w.step === 4 && !created) {
      submit.mutate();
      return;
    }
    set({ step: w.step + 1 });
    window.scrollTo(0, 0);
  };
  const back = () => w.step > 0 && set({ step: w.step - 1 });

  if (cat.isLoading || company.isLoading) return <LoadingBlock rows={4} />;
  if (cat.isError) return <ErrorBlock onRetry={() => void cat.refetch()} />;
  if (!can("requests.create")) return null;

  const summary = (
    <div className="card sum" aria-label={t("summary")}>
      <div className="card-b">
        <div className="sec-t">{t("summary")}</div>
        {!ready ? (
          <p className="muted small">{t("summaryEmpty")}</p>
        ) : (
          <>
            <b style={{ fontSize: 15, lineHeight: 1.35, display: "block" }}>{f.L(bundle?.name ?? service?.name)}</b>
            <div className="small muted" style={{ margin: "4px 0 14px" }}>
              {service ? service.authority.code : ""}
              {service && service.days.min != null ? ` · ${f.num(service.days.min)}–${f.num(service.days.max ?? service.days.min)} ${t("daysIndicative")}` : ""}
              {qty > 1 ? ` · ×${f.num(qty)}` : ""}
            </div>
            {bundle ? (
              <ul className="small" style={{ margin: "0 0 14px", paddingInlineStart: 18, display: "grid", gap: 3 }}>
                {bundle.items.map((id) => (
                  <li key={id}>{f.L(cat.byId.get(id)?.name) || id}</li>
                ))}
              </ul>
            ) : null}
            {est.isLoading ? <p role="status" className="small muted">{t("estimating")}</p> : null}
            {est.isError ? <p role="alert" className="small" style={{ color: "var(--bad)" }}>{t("estimateFailed")}</p> : null}
            {est.data ? <FeeBox est={est.data} qty={qty} /> : null}
            <p className="tiny muted" style={{ marginTop: 10 }}>{est.data?.fee_to_confirm ? t("quoteNote") : t("feesNote")}</p>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      <PageHead title={t("title")} sub={t("sub", { count: cat.catalogue?.services.filter((s) => s.co && s.active).length ?? 0 })}>
        <Link className="btn ghost" href="/company/requests">{t("cancel")}</Link>
      </PageHead>
      <ol className="wz" aria-label={t("steps")}>
        {STEPS.map((id, i) => (
          <li key={id} className={i < w.step ? "done" : i === w.step ? "now" : ""} aria-current={i === w.step ? "step" : undefined}>
            {i < w.step && w.step < 5 ? (
              <button type="button" className="linkbtn" style={{ display: "contents", color: "inherit" }} onClick={() => set({ step: i })}>
                <span className="n"><Icon name="check" size={13} /></span>
                {t(`step.${id}`)}
              </button>
            ) : (
              <>
                <span className="n">{i < w.step ? <Icon name="check" size={13} /> : f.num(i + 1)}</span>
                {t(`step.${id}`)}
              </>
            )}
          </li>
        ))}
      </ol>

      {w.step === 5 && created ? (
        <Done created={created} paid={paid} slots={slots} setSlots={setSlots} setPaid={setPaid} wait={created.approval.status === "pending"} onAgain={() => { setCreated(null); setPaid(null); idem.current = newKey(); setW({ ...w, step: 0, svc: null, bundle: null, emps: new Set(), hire: "", err: "" }); }} onOpen={() => router.push(`/company/requests/${created.ref}`)} />
      ) : (
        <div className={w.step === 0 ? "" : "g12"}>
          <div className={w.step === 0 ? "" : "s8"}>
            <div className="card pad">
              {w.err ? (
                <div className="note bad" role="alert" style={{ marginBottom: 12 }}>
                  <Icon name="alert" size={18} />
                  <div>{w.err}</div>
                </div>
              ) : null}
              {w.step === 0 ? <StepService w={w} set={set} cat={cat} /> : null}
              {w.step === 1 ? <StepWho w={w} set={set} perEmp={perEmp} isHire={isHire} isFleet={isFleet} bundleName={f.L(bundle?.name)} employees={employees} companyName={f.L(company.data?.name)} /> : null}
              {w.step === 2 ? <StepDocs docs={requiredDocs} loading={details.some((d) => d.isLoading)} onFile={onFile} /> : null}
              {w.step === 3 ? <StepReview service={service} bundle={bundle} est={est.data} who={whoLine()} qty={qty} needsApproval={needsApproval} willWait={willWait} threshold={threshold} note={w.note} setNote={(note) => set({ note })} /> : null}
              {w.step === 4 ? (
                <StepPay est={est.data} needsApproval={needsApproval} willWait={willWait} bank={profile.data?.bank_details ?? null} />
              ) : null}
              <div className="wz-foot">
                <button type="button" className="btn ghost" onClick={back} disabled={w.step === 0} style={w.step === 0 ? { visibility: "hidden" } : undefined}>
                  <span className="ico" style={{ transform: f.ar ? "scaleX(1)" : "scaleX(-1)" }}><Icon name="arrow" size={16} /></span>
                  {t("back")}
                </button>
                <div className="row" style={{ gap: 14 }}>
                  {w.step === 0 && ready ? <span className="small muted">{f.L(bundle?.name ?? service?.name)}</span> : null}
                  <button type="button" className="btn primary lg" onClick={next} disabled={submit.isPending || (w.step === 3 && !!est.data?.fee_to_confirm)} data-testid="wizard-next">
                    {w.step === 4 ? (submit.isPending ? t("sending") : willWait ? t("sendForApproval") : t("confirm")) : t("continue")}
                    {w.step === 4 ? null : <span className="ico mir"><Icon name="arrow" size={18} /></span>}
                  </button>
                </div>
              </div>
            </div>
          </div>
          {w.step === 0 ? null : <aside className="s4">{summary}</aside>}
        </div>
      )}
    </>
  );

  function whoLine(): string {
    if (isHire) return w.hire;
    if (isFleet) return t("vehicles", { count: w.units });
    if (perEmp) return (employees.data ?? []).filter((e) => w.emps.has(e.id)).map((e) => f.L(e.name)).join(f.ar ? "، " : ", ");
    return f.L(company.data?.name);
  }
}

type CatalogueHook = ReturnType<typeof useCatalogue>;

function StepService({ w, set, cat }: { w: Wiz; set: (p: Partial<Wiz>) => void; cat: CatalogueHook }) {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  const catalogue = cat.catalogue;
  const services = useMemo(() => (catalogue?.services ?? []).filter((s) => s.co && s.active), [catalogue]);
  const list = useMemo(() => {
    let l = services;
    const needle = w.q.trim().toLowerCase();
    if (w.cat === "fav") l = l.filter((s) => cat.favouriteSet.has(s.id));
    else if (w.cat === "recent") l = cat.recent.map((id) => cat.byId.get(id)).filter((s): s is Service => !!s && s.co);
    else if (w.cat !== "all" && w.cat !== "bundles") l = l.filter((s) => s.category === w.cat);
    if (needle) l = l.filter((s) => `${s.name.en} ${s.name.ar} ${s.id} ${s.authority.code} ${s.authority.en} ${s.authority.ar}`.toLowerCase().includes(needle));
    if (w.auth) l = l.filter((s) => s.authority.code === w.auth);
    if (w.pop) l = l.filter((s) => s.popular);
    if (w.dur) l = l.filter((s) => s.days.max != null && s.days.max <= w.dur);
    if (w.az) l = l.slice().sort((a, b) => f.L(a.name).localeCompare(f.L(b.name), f.ar ? "ar" : "en"));
    return l;
  }, [services, w.q, w.cat, w.auth, w.pop, w.dur, w.az, cat.favouriteSet, cat.recent, cat.byId, f]);
  if (!catalogue) return null;
  const cnt = (c: string) => services.filter((s) => s.category === c).length;
  const rail: { id: string; label: string; icon: string; n: number }[] = [
    { id: "all", label: t("rail.all"), icon: "sparkle", n: services.length },
    { id: "fav", label: t("rail.fav"), icon: "star", n: cat.favourites.length },
    { id: "recent", label: t("rail.recent"), icon: "clock", n: cat.recent.length },
    ...catalogue.categories.map((c) => ({ id: c.id, label: f.L(c.name), icon: c.icon, n: cnt(c.id) })),
    { id: "bundles", label: t("rail.bundles"), icon: "flag", n: catalogue.bundles.filter((b) => b.active).length },
  ];
  const auths = [...new Set(services.map((s) => s.authority.code))].sort();
  let lastCat = "";
  return (
    <div className="cat-wrap">
      <nav className="rail" aria-label={t("categories")}>
        {rail.map((r) => (
          <button key={r.id} type="button" aria-pressed={w.cat === r.id} onClick={() => set({ cat: r.id })}>
            <Icon name={r.icon} size={17} />
            <span className="grow">{r.label}</span>
            <span className="n">{f.num(r.n)}</span>
          </button>
        ))}
      </nav>
      <div style={{ minWidth: 0 }}>
        {w.cat === "bundles" ? (
          <>
            <p className="muted small" style={{ marginBottom: 12 }}>{t("bundleHelp")}</p>
            <div className="svc-grid">
              {catalogue.bundles.filter((b) => b.active).map((b) => (
                <button key={b.id} type="button" className="svc" aria-pressed={w.mode === "bundle" && w.bundle === b.id} onClick={() => set({ mode: "bundle", bundle: b.id, svc: null })}>
                  <div className="row" style={{ gap: 10 }}>
                    <span style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: "var(--maroon-50)", color: "var(--maroon-700)" }}>
                      <Icon name={b.icon} size={20} />
                    </span>
                    <b className="grow">{f.L(b.name)}</b>
                  </div>
                  <div className="small muted">
                    {b.items.slice(0, 4).map((i) => f.L(cat.byId.get(i)?.name) || i).join(" · ")}
                    {b.items.length > 4 ? ` +${f.num(b.items.length - 4)}` : ""}
                  </div>
                  <div className="meta">
                    <span>{t("nServices", { count: b.items.length })}</span>
                    {b.discount_pct ? <span className="chip ok sm plain">−{f.num(b.discount_pct)}%</span> : null}
                  </div>
                  <div className="small">
                    {b.estimate?.fee_to_confirm ? <span className="muted">{t("requestQuote")}</span> : b.estimate ? <><b>{f.money(b.estimate.fee_minor - b.estimate.discount_minor)}</b> <span className="muted">{b.estimate.gov_fee_to_confirm ? t("plusGovTbc") : t("plusGov")}</span></> : null}
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="row wrap" style={{ marginBottom: 12 }}>
              <div className="search grow" style={{ minWidth: 200 }}>
                <Icon name="search" size={18} />
                <input className="input" type="search" value={w.q} onChange={(e) => set({ q: e.target.value })} placeholder={t("searchPh", { count: services.length })} aria-label={t("searchLabel")} />
              </div>
              <select className="input" style={{ width: "auto" }} value={w.auth} onChange={(e) => set({ auth: e.target.value })} aria-label={t("authority")}>
                <option value="">{t("allAuthorities")}</option>
                {auths.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <select className="input" style={{ width: "auto" }} value={w.dur} onChange={(e) => set({ dur: Number(e.target.value) })} aria-label={t("duration")}>
                <option value={0}>{t("anyDuration")}</option>
                {[3, 7, 14].map((d) => <option key={d} value={d}>{t("upToDays", { count: d })}</option>)}
              </select>
              <div className="seg-f">
                <button type="button" aria-pressed={w.pop} onClick={() => set({ pop: !w.pop })}>{t("popular")}</button>
                <button type="button" aria-pressed={w.az} onClick={() => set({ az: !w.az })}>{t("az")}</button>
              </div>
            </div>
            <div className="svclist" aria-live="polite">
              {list.length === 0 ? (
                <div className="empty">
                  <h3>{t("noServices")}</h3>
                  <p>{w.cat === "fav" ? t("favHelp") : t("noServicesHelp")}</p>
                  <button type="button" className="btn soft sm" onClick={() => set({ q: "", auth: "", dur: 0, pop: false, az: false, cat: "all" })}>{t("clear")}</button>
                </div>
              ) : (
                <>
                  <div className="small muted" style={{ marginBottom: 8 }}>{t("nFound", { count: list.length })}</div>
                  {list.map((s) => {
                    const on = w.svc === s.id && w.mode === "svc";
                    const quote = s.our_fee.quote_required || s.our_fee.amount_minor == null;
                    let head: ReactNode = null;
                    if (w.cat === "all" && !w.az && !w.q && s.category !== lastCat) {
                      lastCat = s.category;
                      const c = catalogue.categories.find((x) => x.id === s.category);
                      head = (
                        <div className="sgrp">
                          <Icon name={c?.icon ?? "file"} size={16} />
                          {f.L(c?.name)}
                        </div>
                      );
                    }
                    return (
                      <div key={s.id}>
                        {head}
                        <div className={`srow${on ? " on" : ""}`} data-testid={`svc-${s.id}`}>
                          <button type="button" className={`fav${cat.favouriteSet.has(s.id) ? " on" : ""}`} aria-pressed={cat.favouriteSet.has(s.id)} aria-label={t("favourite")} onClick={() => cat.toggleFavourite(s.id)}>
                            <Icon name="star" size={18} />
                          </button>
                          <button type="button" className="pick" aria-pressed={on} onClick={() => { set({ mode: "svc", svc: s.id, bundle: null }); cat.markUsed(s.id); }}>
                            <span className="grow">
                              <b>{f.L(s.name)}</b>
                              {s.popular ? <span className="chip gold sm plain"> {t("popularChip")}</span> : null}
                            </span>
                            <span className="chip sm plain info">{s.authority.code}</span>
                            <span className="dur">{s.days.min != null && s.days.max != null ? `${f.num(s.days.min)}–${f.num(s.days.max)} ${t("dShort")}` : t("daysTbc")}</span>
                            <span className="from">{quote ? t("requestQuote") : `${t("from")} ${f.money(s.our_fee.amount_minor as number)}`}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StepWho({ w, set, perEmp, isHire, isFleet, bundleName, employees, companyName }: { w: Wiz; set: (p: Partial<Wiz>) => void; perEmp: boolean; isHire: boolean; isFleet: boolean; bundleName: string; employees: ReturnType<typeof useEmployeesLite>; companyName: string }) {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  if (isHire)
    return (
      <>
        <h2 style={{ fontSize: 20, marginBottom: 4 }}>{t("whoHire")}</h2>
        <p className="muted small" style={{ marginBottom: 14 }}>{t("hireHelp", { name: bundleName })}</p>
        <label className="field" style={{ maxWidth: 480 }}>
          <span>{t("fullName")}</span>
          <input className="input" value={w.hire} onChange={(e) => set({ hire: e.target.value })} autoComplete="off" />
        </label>
      </>
    );
  if (isFleet)
    return (
      <>
        <h2 style={{ fontSize: 20, marginBottom: 12 }}>{t("howManyVehicles")}</h2>
        <label className="field" style={{ maxWidth: 180 }}>
          <span>{t("vehiclesLabel")}</span>
          <input className="input" type="number" min={1} max={200} value={w.units} onChange={(e) => set({ units: Math.max(1, Number(e.target.value) || 1) })} />
        </label>
      </>
    );
  if (!perEmp)
    return (
      <>
        <h2 style={{ fontSize: 20, marginBottom: 12 }}>{t("forCompany")}</h2>
        <div className="note">
          <Icon name="building" size={20} />
          <div><b>{companyName}</b></div>
        </div>
      </>
    );
  const list = employees.data ?? [];
  const all = list.length > 0 && list.every((e) => w.emps.has(e.id));
  const toggle = (id: number) => {
    const n = new Set(w.emps);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    set({ emps: n });
  };
  return (
    <>
      <div className="row wrap" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <div>
          <h2 style={{ fontSize: 20 }}>{t("whoFor")}</h2>
          <p className="muted small">{t("whoHelp")}</p>
        </div>
        <div className="row">
          <button type="button" className="linkbtn" onClick={() => set({ emps: all ? new Set() : new Set(list.map((e) => e.id)) })}>{all ? t("clearAll") : t("selectAll")}</button>
          <button type="button" className="linkbtn" onClick={() => set({ emps: new Set(list.filter((e) => e.next_expiry_days != null && e.next_expiry_days <= 30).map((e) => e.id)) })}>{t("selectExpiring")}</button>
        </div>
      </div>
      {employees.isLoading ? <p role="status">{t("loading")}</p> : null}
      {employees.isSuccess && list.length === 0 ? (
        <div className="empty">
          <h3>{t("noEmployees")}</h3>
          <p>{t("noEmployeesHelp")}</p>
          <Link className="btn primary sm" href="/company/employees?add=1">{t("addEmployee")}</Link>
        </div>
      ) : null}
      <div className="emp-pick">
        {list.map((e) => {
          const d = e.next_expiry_days;
          return (
            <label key={e.id} className="ep">
              <input type="checkbox" className="cb" checked={w.emps.has(e.id)} onChange={() => toggle(e.id)} />
              <Av name={f.L(e.name)} />
              <div className="grow">
                <b>{f.L(e.name)}</b>
                <br />
                <span className="small muted">{e.job_title}</span>
              </div>
              <div style={{ textAlign: "end" }} className="small">
                {d != null ? <DaysChip days={d} sm /> : null}
                {e.qid.expiry_date ? <div className="muted tiny" style={{ marginTop: 3 }}>{t("qidExpiry", { date: f.date(e.qid.expiry_date) })}</div> : null}
              </div>
            </label>
          );
        })}
      </div>
    </>
  );
}

function StepDocs({ docs, loading, onFile }: { docs: { type: string; name: { en: string; ar: string }; required: boolean }[]; loading: boolean; onFile: (type: string) => boolean }) {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  return (
    <>
      <h2 style={{ fontSize: 20, marginBottom: 4 }}>{t("docsTitle")}</h2>
      <p className="muted small" style={{ marginBottom: 14 }}>{t("docsHelp")}</p>
      {loading ? <p role="status">{t("loading")}</p> : null}
      <div className="docs-need">
        {docs.map((d) => {
          const ok = onFile(d.type);
          return (
            <div key={d.type} className={`upl ${ok ? "ok" : ""}`}>
              <span style={{ color: ok ? "var(--ok)" : "var(--ink-3)" }}>
                <Icon name={ok ? "check-circle" : "upload"} size={22} />
              </span>
              <div className="grow">
                <b>{f.L(d.name)}</b>
                <br />
                <span className="small muted">{ok ? t("onFile") : t("uploadAfter")}</span>
              </div>
              <span className={`chip sm ${d.required ? "info" : "plain"}`}>{d.required ? t("required") : t("optional")}</span>
            </div>
          );
        })}
        {!loading && docs.length === 0 ? (
          <div className="note">
            <Icon name="check-circle" size={18} />
            <div>{t("noDocs")}</div>
          </div>
        ) : null}
      </div>
    </>
  );
}

function StepReview({ service, bundle, est, who, qty, needsApproval, willWait, threshold, note, setNote }: { service?: Service; bundle?: Bundle; est?: Estimate; who: string; qty: number; needsApproval: boolean; willWait: boolean; threshold: number | null; note: string; setNote: (s: string) => void }) {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  return (
    <>
      <h2 style={{ fontSize: 20, marginBottom: 14 }}>{t("reviewTitle")}</h2>
      <dl className="kv" style={{ marginBottom: 18 }}>
        <dt>{t("service")}</dt>
        <dd>{f.L(bundle?.name ?? service?.name)}</dd>
        {service ? (
          <>
            <dt>{t("authority")}</dt>
            <dd>{f.L({ en: service.authority.en, ar: service.authority.ar })}</dd>
          </>
        ) : null}
        <dt>{t("for")}</dt>
        <dd>{who}</dd>
        <dt>{t("expected")}</dt>
        <dd>{service && service.days.min != null ? `${f.num(service.days.min)}–${f.num(service.days.max ?? service.days.min)} ${t("daysIndicative")}` : t("daysTbc")}</dd>
      </dl>
      {est ? <FeeBox est={est} qty={qty} /> : null}
      <label className="field" style={{ marginTop: 14 }}>
        <span>{t("noteLabel")}</span>
        <textarea className="input" rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </label>
      {needsApproval && threshold != null ? (
        <div className="note warn" style={{ marginTop: 12 }}>
          <Icon name="shield" size={18} />
          <div>
            <b>{t("needsApproval")}</b>
            {willWait ? t("approvalWait", { amount: f.money(threshold) }) : t("approvalSelf", { amount: f.money(threshold) })}
          </div>
        </div>
      ) : null}
      <div className="note" style={{ marginTop: 14 }}>
        <Icon name="shield" size={18} />
        <div>{t("behalfNote")}</div>
      </div>
    </>
  );
}

function StepPay({ est, needsApproval, willWait, bank }: { est?: Estimate; needsApproval: boolean; willWait: boolean; bank: unknown }) {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  const methods = useQuery({ queryKey: ["company", "pay-methods-preview"], queryFn: ({ signal }) => requestsApi.getPaymentMethods(undefined, signal) });
  const wallet = useQuery({ queryKey: ["company", "wallet"], queryFn: ({ signal }) => requestsApi.getWallet(signal), enabled: !!methods.data?.methods.includes("wallet") });
  return (
    <>
      <h2 style={{ fontSize: 20, marginBottom: 14 }}>{t("payTitle")}</h2>
      {willWait ? (
        <div className="note">
          <Icon name="clock" size={18} />
          <div>{t("noPayYet")}</div>
        </div>
      ) : (
        <div className="stack">
          <p className="muted small">{t("payAfter")}</p>
          <ul className="stack" style={{ gap: 6 }}>
            {(methods.data?.methods ?? []).includes("wallet") ? <li className="payopt"><div className="grow"><b>{t("m.wallet")}</b><small>{wallet.data ? t("m.balance", { balance: f.money(wallet.data.balance_minor) }) : ""}</small></div></li> : null}
            {(methods.data?.methods ?? []).includes("bank_transfer") ? <li className="payopt"><div className="grow"><b>{t("m.bank")}</b><small>{bank ? t("m.bankHint") : t("m.bankMissing")}</small></div></li> : null}
            {(methods.data?.methods ?? []).includes("card") && methods.data?.card_configured ? <li className="payopt"><div className="grow"><b>{t("m.card")}</b><small>{t("m.cardHint")}</small></div></li> : null}
          </ul>
          {methods.isSuccess && !methods.data?.card_configured ? (
            <div className="note">
              <Icon name="alert" size={18} />
              <div>{t("noCard")}</div>
            </div>
          ) : null}
          {needsApproval ? (
            <div className="note">
              <Icon name="shield" size={18} />
              <div>{t("approvedByYou")}</div>
            </div>
          ) : null}
          {est?.gov_fee_to_confirm ? (
            <div className="note warn">
              <Icon name="alert" size={18} />
              <div>{t("govTbcNote")}</div>
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

function Done({ created, paid, slots, setSlots, setPaid, wait, onAgain, onOpen }: { created: ServiceRequest; paid: PaymentResult | null; slots: Slot[]; setSlots: (s: Slot[]) => void; setPaid: (p: PaymentResult | null) => void; wait: boolean; onAgain: () => void; onOpen: () => void }) {
  const t = useTranslations("company.core.wizard");
  const f = useFmt();
  const [paying, setPaying] = useState(false);
  const inv = created.invoices?.[0];
  const isPaid = paid?.invoice.status === "paid" || inv?.status === "paid";
  const pendingProof = paid && paid.payment.status === "pending";
  return (
    <div className="card pad">
      <div className="done-hero">
        <svg className="stamp-ok" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="38" fill="var(--ok-bg)" stroke="var(--ok)" strokeWidth="3" />
          <circle cx="42" cy="42" r="30" fill="none" stroke="var(--ok)" strokeWidth="1.5" strokeDasharray="3 4" />
          <path d="m28 43 10 10 19-21" fill="none" stroke="var(--ok)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h2 data-testid="wizard-done">{wait ? t("sentForApproval") : t("requestSent")}</h2>
        <p className="muted" style={{ maxWidth: 480 }}>
          {t("yourReference")} <b className="mono" style={{ color: "var(--ink)" }} data-testid="wizard-ref">{created.ref}</b>. {wait ? t("startsAfterApproval") : t("weWillCheck")}
        </p>
        <div className="row wrap" style={{ justifyContent: "center" }}>
          {wait ? <span className="chip warn">{t("awaitingApproval")} · {f.money(created.fees.total_minor)}</span> : isPaid ? <span className="chip ok">{t("paid")} · {f.money(created.fees.total_minor)}</span> : pendingProof ? <span className="chip info">{t("transferPending")}</span> : inv ? <span className="chip warn">{t("unpaid")} · {f.money(inv.total_minor)}</span> : null}
          {created.eta_date ? <span className="chip info">{t("expectedOn", { date: f.date(created.eta_date) })}</span> : null}
        </div>
        {!wait && inv && !isPaid && !pendingProof ? (
          <div style={{ width: "min(560px, 100%)", textAlign: "start" }}>
            {paying ? (
              <PayPanel invoiceNumber={inv.number} onCancel={() => setPaying(false)} onPaid={(r) => { setPaid(r); setPaying(false); }} />
            ) : (
              <div className="row wrap" style={{ justifyContent: "center" }}>
                <button type="button" className="btn primary" onClick={() => setPaying(true)}>{t("payNow")}</button>
                <span className="small muted">{t("payLaterHint")}</span>
              </div>
            )}
          </div>
        ) : null}
        {slots.length > 0 ? (
          <div style={{ width: "min(560px, 100%)", textAlign: "start" }}>
            <div className="sec-t">{t("uploadNowTitle")}</div>
            <div className="stack">
              {slots.map((s) => (
                <DocumentSlot key={s.id} doc={s} onChanged={(up) => setSlots(slots.map((x) => (x.id === up.id ? up : x)))} />
              ))}
            </div>
          </div>
        ) : null}
        <div className="row wrap" style={{ justifyContent: "center", marginTop: 8 }}>
          <button type="button" className="btn primary" onClick={onOpen}>{t("track")}</button>
          <button type="button" className="btn ghost" onClick={onAgain}>{t("another")}</button>
          <Link className="btn soft" href="/company/overview">{t("backOverview")}</Link>
        </div>
      </div>
    </div>
  );
}

