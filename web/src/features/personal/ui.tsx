"use client";
/** Small presentation primitives of the individual app (the demo's chips, sheets, day badges, avatars). Styling lives in personal.css (scoped under .pe). */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icons";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useScrollLock } from "@/hooks/useScrollLock";
import { formatNumber, hueOf, initialsOf } from "@/lib/format";
import type { PriceStatus } from "@/lib/api/types";
import { pick, type Locale, type Localized } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";

export type Tone = "ok" | "warn" | "bad" | "info" | "gold" | "plain" | "";

export function Ico({ name, tone = "", size = 20 }: { name: IconName | string; tone?: string; size?: number }) {
  return (
    <span className={cx("ico", tone)} aria-hidden="true">
      <Icon name={name} size={size} />
    </span>
  );
}

export function Chip({ tone = "", plain, children, className }: { tone?: Tone; plain?: boolean; children: ReactNode; className?: string }) {
  return <span className={cx("chip", tone, plain && "plain", className)}>{children}</span>;
}

export function Avatar({ name, hue, size = "" }: { name: string; hue?: number; size?: "lg" | "" }) {
  return (
    <span className={cx("avatar", size)} style={{ ["--h" as string]: hue ?? hueOf(name) }} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}

export function PageHead({ title, lead }: { title: string; lead?: string }) {
  return (
    <div className="page-h">
      <h1>{title}</h1>
      {lead ? <p>{lead}</p> : null}
    </div>
  );
}

export function Banner({ tone = "", icon = "alert", title, text, action, href, role }: { tone?: "" | "ok" | "info" | "bad"; icon?: IconName; title: ReactNode; text?: ReactNode; action?: ReactNode; href?: string; role?: string }) {
  const inner = (
    <>
      <span className="ic">
        <Icon name={icon} size={22} />
      </span>
      <div className="grow">
        <b>{title}</b>
        {text ? <span>{text}</span> : null}
      </div>
      {action}
    </>
  );
  return (
    <div className={cx("banner", tone)} role={role}>
      {inner}
      {href ? <span className="sr-only">{href}</span> : null}
    </div>
  );
}

/** Segmented control: tabs (role=tab, aria-selected) or toggles (aria-pressed). */
export function Seg<T extends string>({ value, options, onChange, label, tabs = false }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; tabs?: boolean }) {
  return (
    <div className="seg" role={tabs ? "tablist" : "group"} aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" {...(tabs ? { role: "tab", "aria-selected": value === o.value } : { "aria-pressed": value === o.value })} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Urgency of an expiry by days left: matches the demo's colours (bad <= 7, warn <= 30, info <= 90, ok later). */
export function urgOf(days: number): { k: "bad" | "warn" | "info" | "ok"; c: string } {
  if (days <= 7) return { k: "bad", c: "u-bad" };
  if (days <= 30) return { k: "warn", c: "u-warn" };
  if (days <= 90) return { k: "info", c: "u-info" };
  return { k: "ok", c: "u-ok" };
}

export function DaysBadge({ days }: { days: number }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const u = urgOf(days);
  return (
    <span className={cx("days", u.c)}>
      <b>{days < 0 ? "!" : formatNumber(days, locale)}</b>
      <span>{days < 0 ? t("days.expired") : days === 0 ? t("days.today") : t("days.unit")}</span>
    </span>
  );
}

/** Government fee status tag: Verified / Indicative / To be confirmed (from the API, never invented). */
export function GovTag({ status }: { status: PriceStatus | null | undefined }) {
  const t = useTranslations("personal");
  const s = status ?? "to_confirm";
  return <span className={cx("gtag", s === "verified" ? "v" : s === "to_confirm" ? "t" : "i")}>{t(`fee.status.${s}`)}</span>;
}

export function Foot() {
  const t = useTranslations("personal");
  return (
    <footer className="foot">
      <div className="row">
        <Icon name="shield" size={16} />
        <span>{t("foot.privacy")}</span>
      </div>
      {t("foot.disclaimer")}
    </footer>
  );
}

export function SkeletonView({ label }: { label: string }) {
  return (
    <div className="stack" aria-busy="true" role="status" aria-label={label} style={{ marginTop: 12 }}>
      <div className="sk" style={{ height: 56 }} />
      <div className="sk" style={{ height: 190, borderRadius: 28 }} />
      <div className="sk" style={{ height: 110 }} />
      <div className="sk" style={{ height: 110 }} />
    </div>
  );
}

export function EmptyBlock({ icon = "file", tone = "", title, text, action }: { icon?: IconName; tone?: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty card">
      <Ico name={icon} tone={tone} size={28} />
      <h3>{title}</h3>
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}

export function ErrorBlock({ title, text, onRetry }: { title: string; text: string; onRetry?: () => void }) {
  const t = useTranslations("personal");
  return (
    <div className="empty card" role="alert">
      <Ico name="alert" tone="bad" size={28} />
      <h3>{title}</h3>
      <p>{text}</p>
      {onRetry ? (
        <button type="button" className="btn soft" onClick={onRetry}>
          {t("common.retry")}
        </button>
      ) : null}
    </div>
  );
}

/** Bottom sheet on phones, centred dialog from 640px. Portal into body under a .pe wrapper so the scoped styles apply. */
export function Sheet({ title, onClose, children, size }: { title: string; onClose: () => void; children: ReactNode; size?: "wide" }) {
  const t = useTranslations("personal");
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useScrollLock(true);
  useFocusTrap(ref, mounted, onClose);
  // Escape must close the sheet even when focus was lost (the focused button was replaced while the sheet changed step)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!mounted) return null;
  return createPortal(
    <div className="pe">
      <div
        className="ov"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} style={size === "wide" ? { maxWidth: 640 } : undefined}>
          <div className="grab" />
          <div className="sheet-h">
            <h2>{title}</h2>
            <button type="button" className="ibtn" onClick={onClose} aria-label={t("common.close")} data-autofocus>
              <Icon name="x" size={20} />
            </button>
          </div>
          <div className="sheet-b">{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function ownerName(value: string | Localized | null | undefined, locale: Locale): string {
  if (!value) return "";
  return typeof value === "string" ? value : pick(value, locale);
}

/** Days from an ISO date, tolerant to null. */
export function dueText(days: number, t: (k: string, v?: Record<string, string | number>) => string, locale: Locale): string {
  if (days < 0) return t("due.overdue", { n: formatNumber(-days, locale) });
  if (days === 0) return t("due.today");
  return t("due.in", { n: formatNumber(days, locale) });
}

/** Document kinds shown as small ID cards (colour + icon), keyed by the catalogue document type. */
export function docKind(type: string): { cls: string; icon: IconName } {
  if (type === "qid" || type.startsWith("qid")) return { cls: "k-qid", icon: "id" };
  if (type === "health-card" || type.includes("health")) return { cls: "k-health", icon: "heart" };
  if (type === "passport" || type.startsWith("passport")) return { cls: "k-passport", icon: "globe" };
  if (type === "licence" || type.includes("licen") || type.includes("driving")) return { cls: "k-dl", icon: "car" };
  if (type.includes("istimara") || type.includes("vehicle") || type.includes("registration")) return { cls: "k-istimara", icon: "truck" };
  return { cls: "k-qid", icon: "file" };
}
export function IdCard({ type }: { type: string }) {
  const k = docKind(type);
  return (
    <span className={cx("idc", k.cls)} aria-hidden="true">
      <Icon name={k.icon} size={18} />
    </span>
  );
}
