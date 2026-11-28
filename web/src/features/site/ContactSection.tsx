"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { BusinessProfile } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";
import { EnquiryForm } from "./EnquiryForm";
import type { Topic } from "./topics";
import { Arrow, SecHead, WhatsAppButton, useContactFacts } from "./parts";
import { useQuote } from "./quote";
import { DOORS } from "./SiteChrome";

/** Section 16: contact. Every business fact comes from GET /public/business/; missing facts show a "not configured" state. The form posts to POST /public/contact/. */
export function ContactSection({ initialBusiness, standalone, topic }: { initialBusiness: BusinessProfile | null; standalone?: boolean; topic?: Topic }) {
  const t = useTranslations("site.contact");
  const locale = useLocale() as Locale;
  const facts = useContactFacts(initialBusiness);
  const [sent, setSent] = useState(false);
  const hours = facts.hours;
  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      <div className="ct-grid">
        <div className="ct-side rv">
          <WhatsAppButton className="btn whatsapp lg" size={20} />
          <ul className="ct-list">
            {facts.phone ? (
              <li>
                <Icon name="phone" size={18} />
                <a href={`tel:${facts.phone.replace(/\s/g, "")}`} dir="ltr">
                  {facts.phone}
                </a>
              </li>
            ) : null}
            {facts.email ? (
              <li>
                <Icon name="mail" size={18} />
                <a href={`mailto:${facts.email}`} dir="ltr">
                  {facts.email}
                </a>
              </li>
            ) : null}
            {facts.address ? (
              <li>
                <Icon name="pin" size={18} />
                <span>{facts.address}</span>
              </li>
            ) : null}
            {hours?.map((h, i) => (
              <li key={i}>
                <Icon name="clock" size={18} />
                <span>
                  {pick(h.days, locale)}, <span dir="ltr">{h.from} - {h.to}</span>
                </span>
              </li>
            ))}
          </ul>
          {facts.loaded && !facts.configured ? (
            <div className="banner info" role="status">
              <Icon name="alert" size={20} />
              <div>
                <b>{t("notConfiguredTitle")}</b>
                <p>{t("notConfiguredText")}</p>
              </div>
            </div>
          ) : null}
        </div>
        <div className="card pad ct-form rv" id="ctForm">
          {sent ? (
            <div className="done" role="status">
              <span className="done-ic">
                <Icon name="check-circle" size={44} />
              </span>
              <h3>{t("doneTitle")}</h3>
              <p className="muted">{t("doneText")}</p>
              <div className="row center">
                <button className="btn ghost" type="button" onClick={() => setSent(false)}>
                  {t("another")}
                </button>
              </div>
            </div>
          ) : (
            <EnquiryForm topic={topic ?? "other"} showTopic messageRequired messageLabel={`${t("message")} *`} note={t("formNote")} submitLabel={t("send")} submitClass="btn primary lg" onDone={() => setSent(true)} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Section 17: sign-in doors and the closing call to action. */
export function SigninSection() {
  const t = useTranslations("site.signin");
  const td = useTranslations("site.doors");
  const quote = useQuote();
  return (
    <div className="wrap">
      <SecHead center eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      <ul className="door-grid">
        {DOORS.map((d) => (
          <li className="rv" key={d.key}>
            <Link className="door" href={d.href}>
              <span className="mod-ic">
                <Icon name={d.icon} size={24} />
              </span>
              <h3>{td(`${d.key}.t`)}</h3>
              <p>{td(`${d.key}.d`)}</p>
              <span className="door-go">
                {t("open")}
                <Arrow />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="cta-band rv">
        <div>
          <h2 className="display">{t("ctaTitle")}</h2>
          <p>{t("ctaText")}</p>
        </div>
        <div className="row wrap">
          <button className="btn gold lg" type="button" onClick={() => quote.openQuote()}>
            {t("getQuote")}
          </button>
          <WhatsAppButton className="btn whatsapp lg" size={18}>
            WhatsApp
          </WhatsAppButton>
        </div>
      </div>
    </div>
  );
}
