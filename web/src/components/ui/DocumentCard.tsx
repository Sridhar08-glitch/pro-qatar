"use client";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DOCUMENT_STATUS_TONE, type DocumentStatus } from "@/config/constants";
import { formatDate, formatFileSize } from "@/lib/format";
import { pick, type Locale, type Localized } from "@/lib/i18n/config";
import { Badge } from "./Badge";
import { Icon } from "./icons";
import s from "./DocumentCard.module.css";

export interface DocumentCardProps {
  name: Localized;
  status: DocumentStatus;
  required?: boolean;
  expiry?: string | null;
  dueDate?: string | null;
  rejectionReason?: Localized | null;
  files?: { id: string; name: string; size: number }[];
  /** Upload control, actions, etc. */
  children?: ReactNode;
}

export function DocumentCard({ name, status, required = true, expiry, dueDate, rejectionReason, files = [], children }: DocumentCardProps) {
  const t = useTranslations("status.document");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  return (
    <article className={s.card} data-status={status}>
      <div className={s.head}>
        <span className={s.ic}>
          <Icon name={status === "approved" ? "check-circle" : "file"} size={20} />
        </span>
        <div className={s.main}>
          <div className={s.name}>{pick(name, locale)}</div>
          <div className={s.meta}>
            <span>{required ? tc("required") : tc("optional")}</span>
            {expiry ? <span>{tc("expires", { date: formatDate(expiry, locale) })}</span> : null}
            {dueDate ? <span>{tc("due", { date: formatDate(dueDate, locale) })}</span> : null}
          </div>
        </div>
        <Badge tone={DOCUMENT_STATUS_TONE[status]}>{t(status)}</Badge>
      </div>
      {status === "rejected" && rejectionReason ? (
        <div className={s.reject} role="note">
          <Icon name="alert" size={18} />
          <span>{pick(rejectionReason, locale)}</span>
        </div>
      ) : null}
      {files.length ? (
        <ul className={s.files}>
          {files.map((f) => (
            <li key={f.id}>
              <Icon name="file" size={16} />
              <span>{f.name}</span>
              <span className="muted num">{formatFileSize(f.size, locale)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {children}
    </article>
  );
}
