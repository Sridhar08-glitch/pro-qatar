"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/icons";
import { pick, type Locale } from "@/lib/i18n/config";
import { getPartner } from "./api";
import { EnquiryForm } from "./EnquiryForm";
import { SecHead } from "./parts";

/** Section 14: partner programme. No commission figures are published (they are agreed per partner); `?ref=CODE` shows who referred the visitor. */
export function PartnersSection({ refCode, standalone, compact }: { refCode?: string; standalone?: boolean; compact?: boolean }) {
  const t = useTranslations("site.partners");
  const locale = useLocale() as Locale;
  const nameRef = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState(false);
  const partner = useQuery({ queryKey: ["site", "partner", refCode], queryFn: ({ signal }) => getPartner(refCode as string, signal), enabled: !!refCode, retry: false });
  return (
    <div className="wrap part-grid">
      <div className="rv">
        <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
        {partner.data ? (
          <div className="banner info" role="status">
            <Icon name="link" size={20} />
            <div>
              <b>{t("referredBy", { name: pick(partner.data.name, locale) })}</b>
              <p>{t("referredText")}</p>
            </div>
          </div>
        ) : null}
        <ul className="ticks">
          {(["tick1", "tick2", "tick3"] as const).map((k) => (
            <li key={k}>
              <Icon name="check-circle" size={18} />
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>
        <p className="muted small">{t("whoFor")}</p>
        {compact ? (
          <Link className="btn primary lg" href={refCode ? `/partners?ref=${encodeURIComponent(refCode)}` : "/partners"}>
            {t("become")}
          </Link>
        ) : (
          <button className="btn primary lg" type="button" onClick={() => nameRef.current?.focus()}>
            {t("become")}
          </button>
        )}
      </div>
      {compact ? null : (
      <div className="card raised pad rv" id="partner-form">
        <span className="eyebrow">{t("formTitle")}</span>
        {sent ? (
          <div className="done" role="status">
            <span className="done-ic">
              <Icon name="check-circle" size={40} />
            </span>
            <h3>{t("doneTitle")}</h3>
            <p className="muted">{t("doneText")}</p>
          </div>
        ) : (
          <EnquiryForm topic="partner" messageRequired messageLabel={t("message")} partnerCode={refCode} note={t("formNote")} submitLabel={t("send")} nameRef={nameRef} onDone={() => setSent(true)} />
        )}
      </div>
      )}
    </div>
  );
}
