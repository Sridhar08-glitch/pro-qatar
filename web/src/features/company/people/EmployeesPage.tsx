"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { isApiError } from "@/lib/api/errors";
import { Av, CDialog, CDrawer, Chip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Seg, useFmt } from "../kit";
import { useCan } from "../CompanyProvider";
import { RequirePerm } from "../Guard";
import { renewMany, useEmployees, useInvalidateEmployees, type BulkOutcome, type Employee } from "./api";
import { AddEmployeeDialog, ImportDialog } from "./dialogs";
import { DocCell, EmployeePanel, PermitChip } from "./EmployeePanel";
import { FILTERS, sortEmployees, type EmpFilter, type EmpSort } from "./logic";

export function EmployeesPage() {
  return (
    <RequirePerm any={["employees.view"]}>
      <Employees />
    </RequirePerm>
  );
}

function Employees() {
  const t = useTranslations("company.people");
  const f = useFmt();
  const can = useCan();
  const toast = useToast();
  const inv = useInvalidateEmployees();
  const manage = can("employees.manage");
  const [filter, setFilter] = useState<EmpFilter>("all");
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [dept, setDept] = useState("");
  const [sort, setSort] = useState<EmpSort>("next");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<Employee | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("add")) setAdding(true);
    if (p.get("import")) setImporting(true);
  }, []);
  const [bulk, setBulk] = useState<{ kinds: ("qid" | "health")[] } | null>(null);
  const [outcome, setOutcome] = useState<BulkOutcome[] | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const h = setTimeout(() => setDq(q), 250);
    return () => clearTimeout(h);
  }, [q]);

  // everything (counts, departments, nationalities) and the API filtered list (search, department, expiry window)
  const all = useEmployees({ ordering: "next_expiry" });
  const within = filter === "30" || filter === "60" || filter === "90" ? Number(filter) : undefined;
  const filteredQ = useEmployees({ ordering: "next_expiry", q: dq || undefined, department: dept || undefined, expiring_within: within });
  const allList = useMemo(() => all.data ?? [], [all.data]);
  const departments = useMemo(() => [...new Set(allList.map((e) => e.department).filter(Boolean))].sort(), [allList]);
  const nationalities = useMemo(() => [...new Set(allList.map((e) => e.nationality).filter(Boolean))].sort(), [allList]);
  const qids = useMemo(() => new Set(allList.map((e) => e.qid_number).filter(Boolean)), [allList]);
  const rows = useMemo(() => sortEmployees((filteredQ.data ?? []).filter(FILTERS[filter]), sort, f.locale), [filteredQ.data, filter, sort, f.locale]);
  const counts = useMemo(() => Object.fromEntries((Object.keys(FILTERS) as EmpFilter[]).map((k) => [k, allList.filter(FILTERS[k]).length])) as Record<EmpFilter, number>, [allList]);

  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allSelected = rows.length > 0 && rows.every((e) => sel.has(e.id));
  const selected = allList.filter((e) => sel.has(e.id));

  const run = async () => {
    if (!bulk) return;
    setRunning(true);
    const res = await renewMany(selected, bulk.kinds, (e) => (isApiError(e) ? e.message : t("bulk.failed")));
    setRunning(false);
    setOutcome(res);
    inv();
    const ok = res.filter((r) => r.ok).length;
    if (ok) toast.success(t("bulk.created", { count: ok }));
    if (ok === res.length) setSel(new Set());
  };
  const closeBulk = () => {
    setBulk(null);
    setOutcome(null);
  };

  const sortTh = (k: EmpSort, label: string) => (
    <th scope="col" className="sortable" aria-sort={sort === k ? "ascending" : "none"}>
      <button type="button" className="linkbtn" style={{ color: "inherit", padding: 0, fontWeight: "inherit", textTransform: "inherit", letterSpacing: "inherit" }} onClick={() => setSort(k)}>
        {label}
        {sort === k ? " ↑" : ""}
      </button>
    </th>
  );
  const noEmployees = all.isSuccess && allList.length === 0;

  return (
    <div>
      <PageHead title={t("title")} sub={t("sub")}>
        {manage ? (
          <>
            <button type="button" className="btn ghost" onClick={() => setImporting(true)} data-testid="import-csv">
              <Icon name="upload" size={16} />
              {t("import")}
            </button>
            <button type="button" className="btn primary" onClick={() => setAdding(true)} data-testid="add-employee">
              <Icon name="plus" size={16} />
              {t("addEmployee")}
            </button>
          </>
        ) : null}
      </PageHead>

      {all.isLoading ? <LoadingBlock rows={4} /> : null}
      {all.isError ? <ErrorBlock onRetry={() => void all.refetch()} /> : null}
      {noEmployees ? (
        <EmptyBlock
          icon="users"
          title={t("emptyTitle")}
          text={manage ? t("emptyText") : t("emptyTextView")}
          action={
            manage ? (
              <div className="row wrap">
                <Button icon="plus" onClick={() => setAdding(true)}>{t("addEmployee")}</Button>
                <Button variant="ghost" icon="upload" onClick={() => setImporting(true)}>{t("import")}</Button>
              </div>
            ) : undefined
          }
        />
      ) : null}

      {all.isSuccess && !noEmployees ? (
        <div className="card">
          <div className="toolbar">
            <div className="search">
              <Icon name="search" size={18} />
              <input className="input" type="search" placeholder={t("searchPlaceholder")} aria-label={t("searchLabel")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Seg
              value={filter}
              onChange={setFilter}
              label={t("expiryFilter")}
              options={(["all", "exp", "30", "60", "90"] as EmpFilter[]).map((k) => ({ id: k, label: t(`filter.${k}`), n: counts[k] }))}
            />
            <select className="input" style={{ width: "auto", minHeight: 40 }} aria-label={t("department")} value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="">{t("allDepartments")}</option>
              {departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div aria-live="polite">
            {filteredQ.isLoading ? <div className="card-b"><LoadingBlock rows={2} /></div> : null}
            {filteredQ.isError ? <ErrorBlock onRetry={() => void filteredQ.refetch()} /> : null}
            {filteredQ.isSuccess && rows.length === 0 ? (
              <div className="empty">
                <h3>{t("noMatchTitle")}</h3>
                <p>{t("noMatchText")}</p>
                {manage ? <Button size="sm" onClick={() => setAdding(true)}>{t("addEmployee")}</Button> : null}
              </div>
            ) : null}
            {rows.length > 0 ? (
              <div className="table-wrap">
                <table className="table rt" data-testid="employees-table">
                  <caption className="sr-only">{t("title")}</caption>
                  <thead>
                    <tr>
                      {manage ? (
                        <th style={{ width: 44 }}>
                          <input type="checkbox" className="cb" aria-label={t("selectAll")} checked={allSelected} onChange={() => setSel(allSelected ? new Set() : new Set(rows.map((e) => e.id)))} />
                        </th>
                      ) : null}
                      {sortTh("name", t("col.employee"))}
                      <th scope="col">{t("col.nationality")}</th>
                      {sortTh("qid", t("col.qid"))}
                      <th scope="col">{t("col.passport")}</th>
                      {sortTh("health", t("col.health"))}
                      <th scope="col">{t("col.permit")}</th>
                      <th scope="col"><span className="sr-only">{t("col.actions")}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((e) => (
                      <tr key={e.id} className={sel.has(e.id) ? "sel" : ""} data-testid={`employee-${e.id}`}>
                        {manage ? (
                          <td className="full">
                            <input type="checkbox" className="cb" aria-label={f.L(e.name)} checked={sel.has(e.id)} onChange={() => toggle(e.id)} />
                          </td>
                        ) : null}
                        <td className="full">
                          <button type="button" className="who linkbtn" style={{ color: "inherit", textAlign: "start", padding: 0 }} onClick={() => setOpen(e)}>
                            <Av name={f.L(e.name)} />
                            <div>
                              <b>{f.L(e.name)}</b>
                              <span>{[e.job_title, e.department].filter(Boolean).join(" · ")}</span>
                            </div>
                          </button>
                        </td>
                        <td data-l={t("col.nationality")}>{e.nationality}</td>
                        <td data-l="QID"><DocCell d={e.qid} /></td>
                        <td data-l={t("col.passport")}><DocCell d={e.passport} /></td>
                        <td data-l={t("col.health")}><DocCell d={e.health_card} /></td>
                        <td data-l={t("col.permit")}><PermitChip status={e.work_permit_status} /></td>
                        <td className="full" style={{ textAlign: "end" }}>
                          {manage ? (
                            <Link className="btn soft sm" href={`/company/requests/new?svc=rp-renew&emp=${e.id}`}>
                              {t("renew")}
                            </Link>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {manage && sel.size > 0 ? (
        <div className="bulk" role="region" aria-label={t("bulk.label")}>
          <div>
            <b>{f.num(sel.size)}</b> {t("bulk.selected")}
            <span className="sep" />
            <button type="button" className="btn gold sm" onClick={() => setBulk({ kinds: ["qid"] })}><Icon name="id" size={15} />{t("bulk.qid")}</button>
            <button type="button" className="btn gold sm" onClick={() => setBulk({ kinds: ["health"] })}><Icon name="heart" size={15} />{t("bulk.health")}</button>
            <button type="button" className="btn ghost sm" onClick={() => setBulk({ kinds: ["qid", "health"] })}><Icon name="refresh" size={15} />{t("bulk.pack")}</button>
            <button type="button" className="btn ghost sm" onClick={() => setSel(new Set())}>{t("bulk.clear")}</button>
          </div>
        </div>
      ) : null}

      <CDrawer open={!!open} onClose={() => setOpen(null)} title={open ? f.L(open.name) : ""}>
        {open ? (
          <>
            <div className="row wrap" style={{ padding: "0 24px", marginTop: -6 }}>
              <span className="muted small">{[open.job_title, open.department, open.nationality].filter(Boolean).join(" · ")}</span>
              <PermitChip status={open.work_permit_status} />
              <Link className="linkbtn" href={`/company/employees/${open.id}`}>{t("openPage")}</Link>
            </div>
            <EmployeePanel id={open.id} />
          </>
        ) : null}
      </CDrawer>

      <AddEmployeeDialog open={adding} onClose={() => setAdding(false)} nationalities={nationalities} departments={departments} />
      <ImportDialog open={importing} onClose={() => setImporting(false)} existingQids={qids} />

      <CDialog
        open={!!bulk}
        onClose={closeBulk}
        title={t("bulk.title")}
        footer={
          outcome ? (
            <Button onClick={closeBulk}>{t("done")}</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={closeBulk}>{t("cancel")}</Button>
              <Button onClick={() => void run()} loading={running} data-testid="bulk-confirm">{t("bulk.confirm", { count: selected.length * (bulk?.kinds.length ?? 1) })}</Button>
            </>
          )
        }
      >
        {outcome ? (
          <ul className="stack" role="status" data-testid="bulk-result">
            {outcome.map((o) => (
              <li key={`${o.employee.id}-${o.kind}`} className="nx">
                <span className={`ib ${o.ok ? "ok" : "bad"}`}><Icon name={o.ok ? "check-circle" : "alert"} size={18} /></span>
                <div className="t">
                  <b>{f.L(o.employee.name)}</b>
                  <small>{t(o.kind === "qid" ? "doc.qid" : "doc.health")} · {o.ok ? t("bulk.okRow", { ref: o.ref ?? "" }) : o.error === "missing" ? t("bulk.noDoc") : o.error}</small>
                </div>
                {o.ok && o.ref ? <Link className="btn soft sm" href={`/company/requests/${o.ref}`}>{o.ref}</Link> : <Chip tone="bad" sm>{t("bulk.notCreated")}</Chip>}
              </li>
            ))}
          </ul>
        ) : (
          <div>
            <p className="muted">{t("bulk.intro")}</p>
            <ul className="stack" style={{ marginTop: 10 }}>
              {selected.map((e) => (
                <li key={e.id} className="who"><Av name={f.L(e.name)} /><div><b>{f.L(e.name)}</b></div></li>
              ))}
            </ul>
          </div>
        )}
      </CDialog>
    </div>
  );
}
