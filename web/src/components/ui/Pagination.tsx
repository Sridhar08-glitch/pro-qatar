"use client";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { Icon } from "./icons";
import s from "./Pagination.module.css";

/** Page list with ellipses: 1 … 4 5 6 … 20. */
export function pageWindow(page: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out: (number | "gap")[] = [1];
  const from = Math.max(2, page - 1);
  const to = Math.min(pages - 1, page + 1);
  if (from > 2) out.push("gap");
  for (let p = from; p <= to; p++) out.push(p);
  if (to < pages - 1) out.push("gap");
  out.push(pages);
  return out;
}

export function Pagination({ page, pages, onChange, total }: { page: number; pages: number; onChange: (p: number) => void; total?: number }) {
  const t = useTranslations("table");
  const locale = useLocale() as Locale;
  if (pages <= 1 && total === undefined) return null;
  return (
    <nav className={s.nav} aria-label={t("pagination")}>
      <span className="small muted">{total !== undefined ? t("total", { count: total }) : null}</span>
      <div className={s.pages}>
        <button type="button" className={`${s.pg} ${s.prev}`} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label={t("previous")}>
          <Icon name="chevron-right" size={18} />
        </button>
        {pageWindow(page, pages).map((p, i) =>
          p === "gap" ? (
            <span key={`g${i}`} className={s.gap} aria-hidden="true">
              …
            </span>
          ) : (
            <button key={p} type="button" className={s.pg} aria-current={p === page ? "page" : undefined} aria-label={t("page", { n: p })} onClick={() => onChange(p)}>
              {formatNumber(p, locale)}
            </button>
          ),
        )}
        <button type="button" className={s.pg} disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label={t("next")}>
          <Icon name="chevron-right" size={18} flip />
        </button>
      </div>
    </nav>
  );
}
