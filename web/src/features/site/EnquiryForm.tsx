"use client";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { useToast } from "@/components/ui/Toast";
import { sendContact } from "./api";
import { TOPICS, type Topic } from "./topics";


const PHONE = /^\+?[\d\s()-]{7,}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props {
  topic?: Topic | "quote";
  /** Show the topic selector (contact page). The quote dialog sends topic "quote". */
  showTopic?: boolean;
  messageRequired: boolean;
  messageLabel: string;
  initialMessage?: string;
  /** Text appended to the message (the quote lines), never shown in the field. */
  appendix?: string;
  partnerCode?: string;
  note: ReactNode;
  submitLabel: string;
  submitClass?: string;
  onDone: () => void;
  /** Extra buttons placed before the submit button (Cancel). */
  extra?: ReactNode;
  autoFocusName?: boolean;
  nameRef?: React.Ref<HTMLInputElement>;
}

/** Name, phone, optional e-mail, optional topic and message. Posts to POST /public/contact/ (the real enquiry endpoint). */
export function EnquiryForm({ topic = "other", showTopic, messageRequired, messageLabel, initialMessage = "", appendix, partnerCode, note, submitLabel, submitClass = "btn primary", onDone, extra, autoFocusName, nameRef }: Props) {
  const t = useTranslations("site.form");
  const tv = useTranslations("validation");
  const toast = useToast();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [chosen, setChosen] = useState<string>(topic);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: (v: { name: string; phone: string; email: string; message: string }) =>
      sendContact({ name: v.name, phone: v.phone || undefined, email: v.email || undefined, message: [v.message, appendix].filter(Boolean).join("\n\n"), topic: chosen, partner_code: partnerCode }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget as HTMLFormElement);
    const v = { name: String(f.get("name") ?? "").trim(), phone: String(f.get("phone") ?? "").trim(), email: String(f.get("email") ?? "").trim(), message: String(f.get("message") ?? "").trim() };
    const errs: Record<string, string> = {};
    if (!v.name) errs.name = tv("required");
    if (!v.phone) errs.phone = tv("required");
    else if (!PHONE.test(v.phone)) errs.phone = t("phoneInvalid");
    if (v.email && !EMAIL.test(v.email)) errs.email = tv("email");
    if (messageRequired && !v.message) errs.message = tv("required");
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    m.mutate(v, {
      onSuccess: () => {
        formRef.current?.reset();
        onDone();
      },
      onError: (err) => {
        const fe = fieldErrors(err);
        if (Object.keys(fe).length) {
          setErrors({ ...fe, phone: fe.phone ?? fe.email ?? "" });
          toast.error(t("checkFields"));
        } else toast.error(isApiError(err) && err.status === 429 ? t("throttled") : t("sendFailed"));
      },
    });
  };

  const field = (name: "name" | "phone" | "email" | "message", label: string, node: (p: Record<string, unknown>) => ReactNode) => (
    <div className="field">
      <span>
        <label htmlFor={`${uid}-${name}`}>{label}</label>
      </span>
      {node({ id: `${uid}-${name}`, name, "aria-invalid": errors[name] ? true : undefined, "aria-describedby": errors[name] ? `${uid}-${name}-e` : undefined })}
      <em className="err" id={`${uid}-${name}-e`} aria-live="polite">
        {errors[name] ?? ""}
      </em>
    </div>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <div className="f2">
        {field("name", `${t("name")} *`, (p) => (
          <input className="input" {...p} ref={nameRef} autoComplete="name" data-autofocus={autoFocusName ? "" : undefined} />
        ))}
        {field("phone", `${t("phone")} *`, (p) => (
          <input className="input" {...p} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="+974 5500 0000" />
        ))}
      </div>
      <div className="f2">
        {field("email", t("email"), (p) => (
          <input className="input" {...p} type="email" inputMode="email" autoComplete="email" dir="ltr" />
        ))}
        {showTopic ? (
          <div className="field">
            <span>
              <label htmlFor={`${uid}-topic`}>{t("topic")}</label>
            </span>
            <select className="input" id={`${uid}-topic`} value={chosen} onChange={(e) => setChosen(e.target.value)}>
              {TOPICS.map((k) => (
                <option key={k} value={k}>
                  {t(`topics.${k}`)}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {field("message", messageLabel, (p) => (
        <textarea className="input" {...p} rows={4} defaultValue={initialMessage} />
      ))}
      <div className="enq-foot">
        <small className="muted">{note}</small>
        <div className="row wrap">
          {extra}
          <button className={submitClass} type="submit" disabled={m.isPending}>
            {m.isPending ? t("sending") : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
