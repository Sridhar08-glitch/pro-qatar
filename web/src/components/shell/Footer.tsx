"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useBusinessProfile } from "@/hooks/useSystem";
import { pick, type Locale } from "@/lib/i18n/config";
import { Logo } from "./Logo";
import s from "./shell.module.css";

/**
 * Footer with the legal disclaimer. Business facts (name, phone, WhatsApp, e-mail, address) come from the backend BusinessProfile;
 * anything missing is simply not shown (never a made-up value).
 */
export function Footer({ variant }: { variant: "site" | "app" }) {
  const t = useTranslations("footer");
  const locale = useLocale() as Locale;
  const { data } = useBusinessProfile();
  const name = data?.name ? pick(data.name, locale) : undefined;
  const contact = (
    <ul className={s.contactList}>
      {data?.phone ? <li><a href={`tel:${data.phone.replace(/\s/g, "")}`} className="bidi-ltr">{data.phone}</a></li> : null}
      {data?.whatsapp ? <li><a href={`https://wa.me/${data.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">{t("whatsapp")}</a></li> : null}
      {data?.email ? <li><a href={`mailto:${data.email}`}>{data.email}</a></li> : null}
      {data?.address ? <li>{pick(data.address, locale)}</li> : null}
    </ul>
  );
  if (variant === "app") {
    return (
      <footer className={s.appFooter}>
        <p>{t("disclaimer")}</p>
        {data?.configured === false ? <p className="muted">{t("notConfigured")}</p> : null}
      </footer>
    );
  }
  return (
    <footer className={s.siteFooter}>
      <div className={s.footInner}>
        <div className={s.footBrand}>
          <Logo name={name} />
          <p className={s.disclaimer}>{t("disclaimer")}</p>
        </div>
        <nav aria-label={t("links")} className={s.footLinks}>
          <Link href="/services">{t("services")}</Link>
          <Link href="/pricing">{t("pricing")}</Link>
          <Link href="/track">{t("track")}</Link>
          <Link href="/trust">{t("trust")}</Link>
          <Link href="/faq">{t("faq")}</Link>
          <Link href="/contact">{t("contact")}</Link>
        </nav>
        <div>{contact}{data && !data.configured ? <p className="muted small">{t("notConfigured")}</p> : null}</div>
      </div>
    </footer>
  );
}
