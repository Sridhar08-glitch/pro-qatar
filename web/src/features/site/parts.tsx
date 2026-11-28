"use client";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { useQuery } from "@tanstack/react-query";
import { systemApi } from "@/lib/api";
import type { BusinessProfile } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import type { Service } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";
import { chipOf, whatsappLink, type FeeChip } from "./lib";

/** Direction-aware arrow (mirrored in Arabic by the site stylesheet). */
export function Arrow({ size = 16 }: { size?: number }) {
  return (
    <span className="flip">
      <Icon name="arrow" size={size} />
    </span>
  );
}
export function Chevron() {
  return (
    <span className="flip">
      <Icon name="chevron-right" size={16} />
    </span>
  );
}

export function SecHead({ eyebrow, title, lead, center, as: H = "h2" }: { eyebrow?: string; title: ReactNode; lead?: ReactNode; center?: boolean; as?: "h1" | "h2" }) {
  return (
    <header className={`sec-head rv${center ? " center" : ""}`}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <H className="h2 display">{title}</H>
      {lead ? <p className="lead">{lead}</p> : null}
    </header>
  );
}

/** Status chip next to a government fee: Verified, Indicative or To be confirmed. */
export function FeeStatusChip({ kind }: { kind: FeeChip }) {
  const t = useTranslations("site.fee");
  return <span className={`fs fs-${kind}`}>{t(kind)}</span>;
}

export function AuthChip({ code, name }: { code: string; name?: string }) {
  return (
    <span className="chip auth plain" title={name}>
      {code}
    </span>
  );
}

/** Our own fee. `set` is a real price, `demo` is the showcase fee (marked as such), `unset` is "Request a quote". */
export function OurFeeText({ service, from }: { service: Pick<Service, "our_fee">; from?: boolean }) {
  const t = useTranslations("site.fee");
  const locale = useLocale() as Locale;
  const f = service.our_fee;
  if (f.amount_minor === null || f.status === "unset") return <b className="quote-tx">{t("requestQuote")}</b>;
  return (
    <>
      <b className="num">
        {from ? `${t("from")} ` : ""}
        {formatMoney(f.amount_minor, locale)}
      </b>
      {f.status === "demo" ? <span className="chip warn plain demo-fee">{t("demoFee")}</span> : null}
    </>
  );
}

/** "At cost, about QAR 100" with its status chip, or "To be confirmed" when the API gives no number. */
export function GovFeeText({ service }: { service: Pick<Service, "gov_fee"> }) {
  const t = useTranslations("site.fee");
  const locale = useLocale() as Locale;
  const g = service.gov_fee;
  const amount = g.status !== "to_confirm" && g.estimate_minor !== null ? g.estimate_minor : null;
  return (
    <>
      {amount !== null ? (g.status === "verified" ? t("atCost", { amount: formatMoney(amount, locale) }) : t("atCostAbout", { amount: formatMoney(amount, locale) })) : t("toConfirmLong")}{" "}
      <FeeStatusChip kind={chipOf(g.status)} />
    </>
  );
}

/** WhatsApp, phone, e-mail and address come from the backend BusinessProfile only; every field can be missing. */
export function useContactFacts(initial?: BusinessProfile | null) {
  const { data, isLoading } = useQuery({ queryKey: ["system", "business-profile"], queryFn: ({ signal }) => systemApi.getBusinessProfile(signal), staleTime: 5 * 60_000, initialData: initial ?? undefined });
  const locale = useLocale() as Locale;
  return {
    loading: isLoading,
    /** The profile has been received (never true on the server without initial data), so "not configured" is only shown when it is really known. */
    loaded: !!data,
    configured: !!(data && (data.phone || data.whatsapp || data.email || data.address)),
    phone: data?.phone ?? null,
    email: data?.email ?? null,
    whatsapp: whatsappLink(data?.whatsapp),
    address: data?.address ? pick(data.address, locale) : null,
    hours: data?.opening_hours ?? null,
    raw: data ?? null,
    name: data?.name ? pick(data.name, locale) : null,
  };
}

export function WhatsAppButton({ className = "btn whatsapp", size = 18, children }: { className?: string; size?: number; children?: ReactNode }) {
  const t = useTranslations("site");
  const { whatsapp } = useContactFacts();
  if (!whatsapp) return null;
  return (
    <a className={className} href={whatsapp} target="_blank" rel="noopener noreferrer">
      <Icon name="whatsapp" size={size} />
      {children ?? t("chatWhatsApp")}
    </a>
  );
}

/** Stage list: `now` is the 1-based current stage (0 = none highlighted, n+1 = all done). Labels come from the flow of the service. */
export function Steps({ labels, now, mini }: { labels: string[]; now: number; mini?: boolean }) {
  return (
    <ol className={`steps${mini ? " mini" : ""}`}>
      {labels.map((label, i) => (
        <li key={i} className={i + 1 < now ? "done" : i + 1 === now ? "now" : ""} aria-current={i + 1 === now ? "step" : undefined}>
          <i>{i + 1 < now ? <Icon name="check" size={14} /> : i + 1}</i>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}
