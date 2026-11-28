"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button } from "@/components/ui/Button";
import { DocumentCard } from "@/components/ui/DocumentCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/forms/Input";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Skeleton";
import { Table, useGridState, type Column } from "@/components/ui";
import { Tracker } from "@/components/ui/Stepper";
import { staffApi } from "@/lib/api";
import { requestTitle, type ServiceRequest } from "@/lib/api/types";
import { formatDate, formatMoney } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { RequestStatusBadge } from "./StatusBadge";
import s from "./RequestView.module.css";

const ACCESSORS = {
  ref: (r: ServiceRequest) => r.ref,
  service: (r: ServiceRequest) => requestTitle(r).en,
  stage: (r: ServiceRequest) => r.stage,
  opened: (r: ServiceRequest) => r.opened_at,
};

/** Staff work queue: every request the officer may work on. Real kanban, filters and bulk actions come with the staff port. */
export function WorkQueue() {
  const t = useTranslations("staffRequests");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [search, setSearch] = useState("");
  const q = useQuery({ queryKey: ["staff", "requests", search], queryFn: ({ signal }) => staffApi.listStaffRequests({ q: search.trim() || undefined, page_size: 100 }, signal), placeholderData: (prev) => prev });
  const grid = useGridState(q.data ?? [], { accessors: ACCESSORS, getId: (r) => r.ref, pageSize: 12, initialSort: { key: "opened", dir: "desc" } });
  const cols: Column<ServiceRequest>[] = [
    { key: "ref", header: t("ref"), sortable: true, cell: (r) => <span className="mono">{r.ref}</span> },
    { key: "service", header: t("service"), sortable: true, cell: (r) => pick(requestTitle(r), locale) },
    { key: "owner", header: t("client"), cell: (r) => r.owner.name },
    { key: "stage", header: t("stage"), sortable: true, cell: (r) => `${r.stage} / 6` },
    { key: "status", header: t("status"), cell: (r) => <RequestStatusBadge status={r.status} /> },
    { key: "opened", header: t("opened"), sortable: true, cell: (r) => formatDate(r.opened_at, locale) },
  ];
  return (
    <div className={s.page}>
      <h1 style={{ fontSize: 26 }}>{t("queueTitle")}</h1>
      <Input label={t("search")} type="search" icon="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchPlaceholder")} />
      {q.isLoading ? <SkeletonList rows={5} label={t("loading")} /> : null}
      {q.isError ? <EmptyState icon="alert" title={t("errorTitle")} text={t("errorText")} /> : null}
      {q.data && q.data.length === 0 ? <EmptyState icon="file" title={t("emptyTitle")} text={t("emptyText")} /> : null}
      {q.data && q.data.length > 0 ? (
        <>
          <Table caption={t("queueTitle")} columns={cols} rows={grid.visible} getId={(r) => r.ref} sort={grid.sort} onSort={grid.toggleSort} onRowClick={(r) => router.push(`/staff/requests/${r.ref}`)} />
          <Pagination page={grid.page} pages={grid.pages} onChange={grid.setPage} total={grid.total} />
        </>
      ) : null}
    </div>
  );
}

/** Staff request detail: tracker, who it is for, fees and every document with its uploaded file (opened through a short-lived signed URL). */
export function StaffRequestDetail({ reference }: { reference: string }) {
  const t = useTranslations("staffRequests");
  const locale = useLocale() as Locale;
  const q = useQuery({ queryKey: ["staff", "request", reference], queryFn: ({ signal }) => staffApi.getStaffRequest(reference, signal) });
  if (q.isLoading) return <SkeletonList rows={4} label={t("loading")} />;
  if (q.isError || !q.data) return <EmptyState icon="alert" title={t("notFoundTitle")} text={t("notFoundText")} action={<Button href="/staff/work-queue" variant="soft">{t("back")}</Button>} />;
  const r = q.data;
  const open = async (fileId: number) => {
    const { url } = await staffApi.getStaffFileUrl(fileId);
    window.open(url, "_blank", "noopener,noreferrer");
  };
  return (
    <div className={s.page}>
      <Breadcrumbs label={t("breadcrumbs")} items={[{ label: t("queueTitle"), href: "/staff/work-queue" }, { label: r.ref }]} />
      <div className={s.head}>
        <div>
          <h1>{pick(requestTitle(r), locale)}</h1>
          <div className={s.ref}>
            {r.ref} · {r.owner.name}
          </div>
        </div>
        <RequestStatusBadge status={r.status} />
      </div>
      <section className={s.sec} aria-labelledby="st-tr">
        <h2 id="st-tr">{t("progress")}</h2>
        <Tracker stages={r.stages} stage={r.stage} done={r.status === "done"} />
      </section>
      <section className={s.sec} aria-labelledby="st-docs">
        <h2 id="st-docs">{t("documents")}</h2>
        <div className={s.docs}>
          {(r.documents ?? []).map((d) => (
            <DocumentCard key={d.id} name={d.name} status={d.status} required={d.required} files={d.current_file ? [{ id: String(d.current_file.id), name: d.current_file.name, size: d.current_file.size }] : []}>
              {d.current_file ? (
                <Button variant="soft" size="sm" icon="eye" onClick={() => void open(d.current_file!.id)}>
                  {t("viewFile")}
                </Button>
              ) : null}
            </DocumentCard>
          ))}
        </div>
      </section>
      <section className={s.sec}>
        <h2>{t("fees")}</h2>
        <p>
          {t("feesLine", { our: formatMoney(r.fees.fee_minor, locale), gov: formatMoney(r.fees.gov_fee_minor, locale), total: formatMoney(r.fees.total_minor, locale) })}
        </p>
      </section>
    </div>
  );
}
