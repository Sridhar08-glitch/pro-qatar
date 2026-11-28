"use client";
/**
 * Small building blocks shared by every company screen. They output the demo's markup/classes (scoped under `.cd`, see company.css and
 * company-base.css), so screens look like the demo. Use these instead of re-writing .ph / .chip / .avatar / .seg-f markup.
 */
import type { CSSProperties, ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { addDays, daysLeft, formatDate, formatMoney, formatNumber, hueOf, initialsOf, type DateStyle } from "@/lib/format";
import { pick, type Locale, type Localized } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";

export type ChipTone = "ok" | "warn" | "bad" | "info" | "gold" | "plain";

/** Locale-bound formatters. money() takes MINOR units (API amounts). */
export function useFmt() {
  const locale = useLocale() as Locale;
  const ar = locale === "ar";
  const t = useTranslations("company.fmt");
  return {
    locale,
    ar,
    money: (minor: number) => formatMoney(minor, locale),
    /** Whole QAR (major units) for UI inputs. */
    qar: (major: number) => formatMoney(Math.round(major * 100), locale),
    num: (n: number, o?: Intl.NumberFormatOptions) => formatNumber(n, locale, o),
    date: (iso: string | null | undefined, style: DateStyle = "short") => formatDate(iso, locale, style),
    L: (v: Localized | string | null | undefined): string => (typeof v === "string" ? v : pick(v ?? undefined, locale)),
    daysLeft,
    addDays,
    /** "9 days" / "1 day" / "Expired 6 days ago" */
    dword: (n: number) => t("days", { count: n }),
    whenTxt: (d: number) => (d < 0 ? t("expiredAgo", { count: -d }) : d === 0 ? t("expiresToday") : t("inDays", { count: d })),
  };
}

/** Urgency tone from days left (demo thresholds 7/30/90). */
export function dayTone(d: number): "bad" | "warn" | "info" | "ok" {
  return d <= 7 ? "bad" : d <= 30 ? "warn" : d <= 90 ? "info" : "ok";
}
export function dayUrg(d: number): "crit" | "soon" | "watch" | "ok" {
  return d <= 7 ? "crit" : d <= 30 ? "soon" : d <= 90 ? "watch" : "ok";
}

export function Chip({ tone, sm, children, title }: { tone?: ChipTone; sm?: boolean; children: ReactNode; title?: string }) {
  return (
    <span className={cx("chip", tone, sm && "sm")} title={title}>
      {children}
    </span>
  );
}
export function DaysChip({ days, sm }: { days: number; sm?: boolean }) {
  const f = useFmt();
  const t = useTranslations("company.fmt");
  return (
    <Chip tone={dayTone(days)} sm={sm}>
      {days < 0 ? t("expired") : f.dword(days)}
    </Chip>
  );
}

export function Av({ name, className, size }: { name: string; className?: string; size?: number }) {
  const style = { ["--h" as string]: hueOf(name), ...(size ? { width: size, height: size } : {}) } as CSSProperties;
  return (
    <span className={cx("avatar", className)} style={style} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}

/** Page heading (demo .ph): title, one line of help, actions on the right. */
export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ph">
      <div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {children ? <div className="acts">{children}</div> : null}
    </div>
  );
}

/** Card with the demo's header (.card-h) and body (.card-b). */
export function Panel({ title, sub, actions, children, className, flush, id }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; flush?: boolean; id?: string }) {
  return (
    <section className={cx("card", className)} id={id}>
      {title ? (
        <div className="card-h">
          <div>
            <h2>{title}</h2>
            {sub ? <div className="sub">{sub}</div> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {flush ? children : <div className="card-b">{children}</div>}
    </section>
  );
}

/** Segmented filter (demo .seg-f). */
export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: string; n?: number }[]; label: string }) {
  return (
    <div className="seg-f" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
          {o.n !== undefined ? <span className="n">{o.n}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function LoadingBlock({ rows = 3, label }: { rows?: number; label?: string }) {
  const t = useTranslations("common");
  return (
    <div className="card card-b" role="status" aria-busy="true" style={{ display: "grid", gap: 10 }}>
      <span className="sr-only">{label ?? t("loading")}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={i === 0 ? 24 : 44} width={i === 0 ? "40%" : undefined} />
      ))}
    </div>
  );
}
export function ErrorBlock({ onRetry, text }: { onRetry?: () => void; text?: string }) {
  const t = useTranslations("company.state");
  return (
    <div className="card" role="alert">
      <EmptyState icon="alert" title={t("errorTitle")} text={text ?? t("errorText")} action={onRetry ? <Button variant="soft" onClick={onRetry}>{t("retry")}</Button> : undefined} />
    </div>
  );
}
/** Honest empty state with a next action (never demo data). */
export function EmptyBlock({ icon = "file", title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="card">
      <EmptyState icon={icon as never} title={title} text={text ?? ""} action={action} />
    </div>
  );
}

/** Dialog/Drawer portal to <body>, outside the `.cd` scope: these wrappers put the content back inside it so demo classes apply. */
import { Dialog, Drawer, type DialogProps, type DrawerProps } from "@/components/ui/Dialog";
export function CDialog({ children, footer, ...p }: DialogProps) {
  return (
    <Dialog {...p} footer={footer ? <div className="cd">{footer}</div> : undefined}>
      <div className="cd">{children}</div>
    </Dialog>
  );
}
export function CDrawer({ children, footer, ...p }: DrawerProps) {
  return (
    <Drawer {...p} footer={footer ? <div className="cd">{footer}</div> : undefined}>
      <div className="cd">{children}</div>
    </Drawer>
  );
}
