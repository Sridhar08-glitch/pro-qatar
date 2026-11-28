"use client";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import { Icon } from "@/components/ui/icons";
import { REQUEST_STATUS_TONE } from "@/config/constants";
import { isApiError } from "@/lib/api/errors";
import type { TrackResult } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { track } from "./api";
import { Steps } from "./parts";

/** Result of POST /public/track/: reference, service, six stages, status, ETA and whether the client must act. */
export function TrackResultCard({ r }: { r: TrackResult }) {
  const t = useTranslations("site.track");
  const ts = useTranslations("status.request");
  const locale = useLocale() as Locale;
  const tone = REQUEST_STATUS_TONE[r.status];
  const done = r.status === "done";
  return (
    <div className="trk">
      <div className="trk-head">
        <div>
          <span className="mono trk-ref">{r.reference}</span>
          <h3>{pick(r.service, locale)}</h3>
          <p className="muted">{t("opened", { date: formatDate(r.opened_at, locale) })}</p>
        </div>
        <div className="trk-meta">
          <span className={`chip ${tone === "neutral" || tone === "gold" ? "" : tone}`}>{ts(r.status)}</span>
          <span className="small">{done ? t("completed") : r.eta_date ? t("expected", { date: formatDate(r.eta_date, locale) }) : t("etaUnknown")}</span>
        </div>
      </div>
      <Steps labels={r.stages.map((s) => pick(s.label, locale))} now={done ? r.stages.length + 1 : r.stage} />
      {r.needs_action ? (
        <div className="banner warn">
          <Icon name="alert" size={20} />
          <div>
            <b>{t("actionNeeded")}</b>
            <p>{t("actionText")}</p>
          </div>
          <Link className="btn primary sm" href="/login">
            <Icon name="upload" size={16} />
            {t("signInToUpload")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

/** Section 2: "Where is my request?". Reference + the last digits of the phone (or the e-mail) on the account, as the API requires. */
export function TrackWidget({ heading = "h2" }: { heading?: "h1" | "h2" }) {
  const t = useTranslations("site.track");
  const uid = useId();
  const [ref, setRef] = useState("");
  const [contact, setContact] = useState("");
  const [errors, setErrors] = useState<{ ref?: string; contact?: string }>({});
  const m = useMutation({ mutationFn: (v: { reference: string; contact: string }) => track(v) });
  const H = heading;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const reference = ref.trim().toUpperCase().replace(/\s+/g, "");
    const c = contact.trim();
    const next: typeof errors = {};
    if (!reference) next.ref = t("refRequired");
    if (c.length < 4) next.contact = t("contactRequired");
    setErrors(next);
    if (next.ref || next.contact) {
      document.getElementById(next.ref ? `${uid}-ref` : `${uid}-contact`)?.focus();
      return;
    }
    setRef(reference);
    m.mutate({ reference, contact: c });
  };
  const err = m.error;
  return (
    <div className="wrap">
      <div className="card raised track-card rv">
        <div className="track-head">
          <div>
            <p className="eyebrow">{t("eyebrow")}</p>
            <H className="h2 display">{t("title")}</H>
            <p className="muted">{t("lead")}</p>
          </div>
          <form className="track-form" id="trackForm" onSubmit={submit} noValidate>
            <div className="field">
              <span>
                <label htmlFor={`${uid}-ref`}>{t("reference")}</label>
              </span>
              <input className="input mono" id={`${uid}-ref`} value={ref} onChange={(e) => setRef(e.target.value)} autoComplete="off" placeholder="PQ-24817" aria-invalid={errors.ref ? true : undefined} aria-describedby={`${uid}-ref-e`} dir="ltr" />
              <span className="err" id={`${uid}-ref-e`} role="alert">
                {errors.ref ?? ""}
              </span>
            </div>
            <div className="field">
              <span>
                <label htmlFor={`${uid}-contact`}>{t("contact")}</label>
              </span>
              <span className="input-btn">
                <input className="input t-contact" id={`${uid}-contact`} value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" placeholder={t("contactPlaceholder")} aria-invalid={errors.contact ? true : undefined} aria-describedby={`${uid}-contact-e ${uid}-hint`} dir="ltr" />
                <button className="btn primary" type="submit" disabled={m.isPending}>
                  <Icon name="search" size={18} />
                  {m.isPending ? t("tracking") : t("submit")}
                </button>
              </span>
              <span className="err" id={`${uid}-contact-e`} role="alert">
                {errors.contact ?? ""}
              </span>
              <small className="muted" id={`${uid}-hint`}>
                {t("contactHint")}
              </small>
            </div>
          </form>
        </div>
        <div className="track-out" id="trackOut" aria-live="polite">
          {m.data ? (
            <TrackResultCard r={m.data} />
          ) : err ? (
            <div className="empty">
              <Icon name="search" size={28} />
              <b>{isApiError(err) && err.status === 429 ? t("throttledTitle") : isApiError(err) && err.status === 404 ? t("notFoundTitle") : t("errorTitle")}</b>
              <p>{isApiError(err) && err.status === 429 ? t("throttledText") : isApiError(err) && err.status === 404 ? t("notFoundText") : t("errorText")}</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
