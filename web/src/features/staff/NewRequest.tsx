"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Select, Textarea } from "@/components/ui/forms/Input";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { Callout, Seg, css as s, useCan, useLoc, useNotify } from "./kit";

/** What the dialog can be opened with: the demo's "New request" is also reached from renewal rows (client, renewal service and person pre-filled). */
export interface NewRequestPreset { company?: number | string; individual?: number | string; service?: string; employee?: number | null; documentId?: number }
interface Ctx { open: (p?: NewRequestPreset) => void; allowed: boolean }
const NewRequestContext = createContext<Ctx>({ open: () => undefined, allowed: false });
export const useNewRequest = () => useContext(NewRequestContext);

/** Provider mounted once in the staff shell: owns the dialog, so buttons, rows and the n / N shortcut all open the same one. */
export function NewRequestProvider({ children }: { children: ReactNode }) {
  const allowed = useCan("work"); // staff.requests.create: officer, senior officer, manager, admin (not finance)
  const [preset, setPreset] = useState<NewRequestPreset | null>(null);
  const [nonce, setNonce] = useState(0);
  const value = useMemo<Ctx>(() => ({ allowed, open: (p) => { if (allowed) { setPreset(p ?? {}); setNonce((n) => n + 1); } } }), [allowed]);
  return (
    <NewRequestContext.Provider value={value}>
      {children}
      {preset ? <NewRequestDialog key={nonce} preset={preset} onClose={() => setPreset(null)} /> : null}
    </NewRequestContext.Provider>
  );
}

/** Button used on the Work queue and Company 360; hidden when the role cannot create requests. */
export function NewRequestButton({ preset, variant = "soft", label, size }: { preset?: NewRequestPreset; variant?: "soft" | "ghost" | "primary"; label?: string; size?: "sm" | "md" }) {
  const t = useTranslations("staff.newRequest");
  const { open, allowed } = useNewRequest();
  if (!allowed) return null;
  return <Button variant={variant} size={size} icon="plus" onClick={() => open(preset)}>{label ?? t("button")}</Button>;
}

function NewRequestDialog({ preset, onClose }: { preset: NewRequestPreset; onClose: () => void }) {
  const t = useTranslations("staff.newRequest");
  const tc = useTranslations("staff.common");
  const router = useRouter();
  const qc = useQueryClient();
  const { bi, locale } = useLoc();
  const { ok, fail } = useNotify();
  const canAssign = useCan("assign");
  const [kind, setKind] = useState<"company" | "individual">(preset.individual ? "individual" : "company");
  const [find, setFind] = useState("");
  const [client, setClient] = useState(String(preset.company ?? preset.individual ?? ""));
  const [service, setService] = useState(preset.service ?? "");
  const [employee, setEmployee] = useState(preset.employee ? String(preset.employee) : "");
  const [officer, setOfficer] = useState("");
  const [note, setNote] = useState("");

  const companies = useQuery({ queryKey: ["staff", "newreq", "companies", find], queryFn: ({ signal }) => A.listCompanies({ q: find.trim() || undefined, page_size: 100 }, signal), enabled: kind === "company", placeholderData: (p) => p });
  const people = useQuery({ queryKey: ["staff", "newreq", "individuals", find], queryFn: ({ signal }) => A.searchIndividuals(find.trim(), signal), enabled: kind === "individual", placeholderData: (p) => p });
  const catalogue = useQuery({ queryKey: ["staff", "catalogue-services"], queryFn: ({ signal }) => A.listCatalogueServices(signal), staleTime: 300_000 });
  const company360 = useQuery({ queryKey: ["staff", "company", client], queryFn: ({ signal }) => A.getCompany(client, signal), enabled: kind === "company" && !!client });
  const team = useQuery({ queryKey: ["staff", "users-lite"], queryFn: () => A.listStaffUsers(), staleTime: 300_000, retry: false, enabled: canAssign });

  const clientOptions = kind === "company"
    ? (companies.data?.results ?? []).map((c) => ({ value: String(c.id), label: bi(c.name) }))
    : (people.data?.results ?? []).map((p) => ({ value: String(p.id), label: bi(p.name) }));
  if (client && !clientOptions.some((o) => o.value === client) && kind === "company" && company360.data) clientOptions.unshift({ value: client, label: bi(company360.data.company.name) });
  const services = (catalogue.data ?? []).filter((x) => x.active && (kind === "company" ? x.co : x.pe));
  const chosen = services.find((x) => x.id === service);
  const employees = kind === "company" ? company360.data?.employees ?? [] : [];
  const officers = (team.data ?? []).filter((u) => u.active && ["officer", "senior_officer", "manager"].includes(u.role));
  useEffect(() => { if (service && catalogue.data && !services.some((x) => x.id === service)) setService(""); }, [kind, catalogue.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const quote = chosen ? chosen.our_fee.quote_required || chosen.our_fee.amount_minor === null : false;
  const valid = !!client && !!chosen && !quote;
  const create = useMutation({
    mutationFn: async () => {
      const body: A.NewRequestBody = { service, ...(kind === "company" ? { company: Number(client) } : { individual: Number(client) }), ...(employee ? { employee_ids: [Number(employee)] } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
      // A renewal row carries its document: the backend links the new request to it (POST /expiry/{id}/renew/, staff on behalf).
      const created = preset.documentId ? await A.renewDocument(preset.documentId) : await A.createRequestForClient(body);
      if (officer) { try { await A.assign(created.ref, Number(officer)); } catch { /* the request exists; assignment can be done from its page */ } }
      return created;
    },
    onSuccess: (r) => { ok(t("created", { ref: r.ref })); void qc.invalidateQueries({ queryKey: ["staff"] }); onClose(); router.push(`/staff/requests/${r.ref}`); },
    onError: fail,
  });
  const days = chosen?.days;
  const money = (v: number | null | undefined) => (v === null || v === undefined ? null : formatMoney(v, locale));

  return (
    <Dialog open onClose={onClose} title={t("title")} description={t("help")} wide
      footer={<><Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button loading={create.isPending} disabled={!valid} onClick={() => create.mutate()}>{t("create")}</Button></>}>
      <div className={s.form}>
        <Seg label={t("clientType")} value={kind} onChange={(v) => { setKind(v); setClient(""); setEmployee(""); setFind(""); }} options={[["company", t("company")], ["individual", t("individual")]]} />
        <Input label={t("find")} type="search" icon="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={kind === "company" ? t("findCompany") : t("findIndividual")} />
        <Select label={kind === "company" ? t("company") : t("individual")} value={client} onChange={(e) => { setClient(e.target.value); setEmployee(""); }} placeholder={tc("choose")} options={clientOptions} required />
        <Select label={t("service")} value={service} onChange={(e) => setService(e.target.value)} placeholder={tc("choose")} required disabled={!!preset.documentId}
          options={services.map((x) => ({ value: x.id, label: `${bi(x.name)} (${x.authority.code})` }))} />
        {kind === "company" ? (
          <Select label={t("forEmployee")} hint={t("forEmployeeHint")} value={employee} onChange={(e) => setEmployee(e.target.value)} disabled={!client || !!preset.documentId}
            options={[{ value: "", label: t("companyLevel") }, ...employees.map((e) => ({ value: String(e.id), label: bi(e.name) }))]} />
        ) : <p className={`${s.small} ${s.muted}`}>{t("individualNote")}</p>}
        {canAssign ? <Select label={t("assignTo")} value={officer} onChange={(e) => setOfficer(e.target.value)} options={[{ value: "", label: t("autoAssign") }, ...officers.map((u) => ({ value: String(u.id), label: bi(u.name) }))]} /> : null}
        <Textarea label={t("note")} value={note} onChange={(e) => setNote(e.target.value)} rows={2} optional />
        {chosen ? (
          <div className={s.feebox} aria-live="polite">
            <div className={s.row}><span className={s.grow}>{t("ourFee")}</span><b className={s.num}>{money(chosen.our_fee.amount_minor) ?? t("quote")}</b></div>
            <div className={s.row}><span className={s.grow}>{t("govFee")} <small className={s.muted}>({t("govAtCost")})</small></span><b className={s.num}>{chosen.gov_fee.to_be_confirmed || chosen.gov_fee.estimate_minor === null ? t("tbc") : money(chosen.gov_fee.estimate_minor)}</b></div>
            {days && (days.min !== null || days.max !== null) ? <div className={`${s.row} ${s.small} ${s.muted}`}><span className={s.grow}>{t("time")}</span><span>{t("days", { min: days.min ?? days.max ?? 0, max: days.max ?? days.min ?? 0 })}</span></div> : null}
          </div>
        ) : null}
        {quote ? <Callout tone="warn">{t("quoteRequired")}</Callout> : null}
      </div>
    </Dialog>
  );
}
