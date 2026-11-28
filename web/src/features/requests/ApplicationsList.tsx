"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { AppCard } from "@/features/personal/AppCard";
import { useRequestsList } from "@/features/personal/hooks";
import { EmptyBlock, ErrorBlock, Foot, PageHead, SkeletonView } from "@/features/personal/ui";

/** The individual's applications: every request as a card with six-segment progress, filtered All / Active / Completed. */
export function ApplicationsList() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const q = useRequestsList();
  const [f, setF] = useState<"all" | "active" | "done">("all");
  const all = q.data ?? [];
  const isDone = (r: (typeof all)[number]) => r.stage === 6 || r.status === "done";
  const list = all.filter((r) => (f === "all" ? true : f === "active" ? !isDone(r) : isDone(r)));
  const counts = { all: all.length, active: all.filter((r) => !isDone(r)).length, done: all.filter(isDone).length };
  return (
    <>
      <PageHead title={t("apps.title")} lead={t("apps.lead")} />
      <div className="seg" role="tablist" aria-label={t("common.filter")}>
        {(["all", "active", "done"] as const).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={f === k} onClick={() => setF(k)}>
            {t(`apps.filter.${k}`)} ({formatNumber(counts[k], locale)})
          </button>
        ))}
      </div>
      {q.isLoading ? <SkeletonView label={t("apps.loading")} /> : null}
      {q.isError ? <ErrorBlock title={t("apps.errorTitle")} text={t("apps.errorText")} onRetry={() => void q.refetch()} /> : null}
      {q.isSuccess ? (
        <div className="alist" style={{ marginTop: 16 }} data-testid="applications">
          {list.length ? (
            list.map((r) => <AppCard key={r.ref} r={r} />)
          ) : (
            <EmptyBlock icon="file" title={all.length ? t("apps.nothingHere") : t("apps.emptyTitle")} text={all.length ? undefined : t("apps.emptyText")} action={<Link className="btn primary" href="/me/apply">{t("apps.start")}</Link>} />
          )}
        </div>
      ) : null}
      <Foot />
    </>
  );
}
