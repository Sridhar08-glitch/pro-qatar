"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { UPLOAD_RULES } from "@/config/constants";
import { requestTitle } from "@/lib/api/types";
import { formatDate, formatTime } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { validateFile } from "@/lib/upload/validate";
import * as p from "./api";
import { WhatsAppButton } from "./PersonalFrame";
import { useRequestsList } from "./hooks";
import { Avatar, EmptyBlock, ErrorBlock, PageHead, SkeletonView } from "./ui";

/** Messages: one thread per application with the officer who handles it. Text and one photo or PDF per message; quick questions send real messages. */
export function Messages() {
  const t = useTranslations("personal");
  const tu = useTranslations("upload");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const params = useSearchParams();
  const requests = useRequestsList();
  const [ref, setRef] = useState<string | null>(params.get("ref"));
  const [text, setText] = useState("");
  const attach = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const list = requests.data ?? [];
  const current = list.find((r) => r.ref === ref) ?? list.find((r) => r.stage < 6) ?? list[0];
  const thread = useQuery({ queryKey: ["thread", current?.ref], queryFn: ({ signal }) => p.listThread(current?.ref as string, signal), enabled: !!current, refetchInterval: 15_000 });
  const send = useMutation({
    mutationFn: (v: { body: string; file?: File }) => p.sendMessage(current?.ref as string, v.body, v.file),
    onSuccess: () => {
      setText("");
      void qc.invalidateQueries({ queryKey: ["thread", current?.ref] });
    },
    onError: () => toast.error(t("msg.sendFailed")),
  });
  useEffect(() => {
    const b = body.current;
    if (b) b.scrollTop = b.scrollHeight;
  }, [thread.data?.length, current?.ref]);
  const quick = [
    { k: "status", label: t("msg.qStatus") },
    { k: "deliver", label: t("msg.qDeliver") },
    { k: "addr", label: t("msg.qAddress") },
  ];
  const sendFile = async (f: File | undefined) => {
    if (!f) return;
    const v = await validateFile(f);
    if (!v.ok) {
      toast.error(tu(`reason.${v.code}`));
      return;
    }
    send.mutate({ body: text.trim() || f.name, file: f });
  };
  if (requests.isLoading) return <SkeletonView label={t("common.loading")} />;
  if (requests.isError) return <ErrorBlock title={t("common.loadErrorTitle")} text={t("common.loadError")} onRetry={() => void requests.refetch()} />;
  if (!current) {
    return (
      <>
        <PageHead title={t("msg.title")} />
        <EmptyBlock icon="chat" title={t("msg.emptyTitle")} text={t("msg.emptyText")} action={<Link className="btn primary" href="/me/apply">{t("home.applyService")}</Link>} />
        <div className="row" style={{ marginTop: 14, justifyContent: "center" }}><WhatsAppButton /></div>
      </>
    );
  }
  const officer = current.officer;
  const msgs = thread.data ?? [];
  let lastDay = "";
  return (
    <>
      {list.length > 1 ? (
        <div className="qr" role="group" aria-label={t("msg.threads")} style={{ marginTop: 8 }}>
          {list.slice(0, 12).map((r) => (
            <button key={r.ref} type="button" aria-pressed={r.ref === current.ref} onClick={() => setRef(r.ref)} style={r.ref === current.ref ? { borderColor: "var(--brand)", color: "var(--brand-text)" } : undefined}>
              {pick(requestTitle(r), locale)} · {r.ref}
            </button>
          ))}
        </div>
      ) : null}
      <div className="chat" style={{ marginTop: 8 }}>
        <div className="chat-h">
          <Avatar name={officer ? (locale === "ar" ? (officer.name_ar ?? officer.name) : officer.name) : "ProQatar"} />
          <div className="grow">
            <b>{officer ? (locale === "ar" ? (officer.name_ar ?? officer.name) : officer.name) : t("msg.team")}</b>
            <div className="small muted">{pick(requestTitle(current), locale)} · <span className="mono">{current.ref}</span></div>
          </div>
          <WhatsAppButton small />
        </div>
        <div className="chat-b" ref={body} tabIndex={0} role="log" aria-live="polite" aria-label={t("msg.log")} data-testid="chat-log">
          {thread.isLoading ? <div className="day">{t("common.loading")}</div> : null}
          {thread.isSuccess && msgs.length === 0 ? <div className="day">{t("msg.noMessages")}</div> : null}
          {msgs.map((m) => {
            const day = formatDate(m.at, locale);
            const sep = day !== lastDay;
            lastDay = day;
            return (
              <div key={m.id} style={{ display: "contents" }}>
                {sep ? <div className="day">{day}</div> : null}
                <div className={`msg ${m.side === "client" ? "out" : "in"}`}>
                  {m.attachments.map((a) => (
                    <a key={a.url} className="att" href={a.url} target="_blank" rel="noopener noreferrer">
                      <Icon name="file" size={18} />
                      <span>{a.name}</span>
                    </a>
                  ))}
                  {m.body}
                  <small>{formatTime(m.at, locale)}</small>
                </div>
              </div>
            );
          })}
        </div>
        <div className="chat-f">
          <div className="qr">
            {quick.map((q) => (
              <button key={q.k} type="button" disabled={send.isPending} onClick={() => send.mutate({ body: q.label })}>
                {q.label}
              </button>
            ))}
          </div>
          <form
            className="row"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) send.mutate({ body: text.trim() });
            }}
          >
            <button className="ibtn" type="button" aria-label={t("msg.attach")} onClick={() => attach.current?.click()}>
              <Icon name="upload" size={20} />
            </button>
            <input ref={attach} type="file" accept={UPLOAD_RULES.accept} hidden tabIndex={-1} aria-hidden="true" data-testid="chat-attach" onChange={(e) => { void sendFile(e.target.files?.[0]); e.target.value = ""; }} />
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("msg.placeholder")} aria-label={t("msg.message")} data-testid="chat-input" />
            <button className="btn primary icon" type="submit" aria-label={t("msg.send")} disabled={send.isPending || !text.trim()}>
              <span className="flip">
                <Icon name="arrow" size={18} />
              </span>
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
