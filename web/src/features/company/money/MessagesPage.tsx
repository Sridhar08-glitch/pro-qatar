"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { useBusinessProfile } from "@/hooks/useSystem";
import { requestsApi } from "@/lib/api";
import { requestTitle, type ServiceRequest } from "@/lib/api/types";
import { formatFileSize, formatTime } from "@/lib/format";
import { validateFile } from "@/lib/upload/validate";
import { useCan, useCompany } from "../CompanyProvider";
import { Av, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, useFmt } from "../kit";
import { listMessages, postMessage } from "./api";

export function MessagesPage() {
  const t = useTranslations("company.money.messages");
  const f = useFmt();
  const can = useCan();
  const toast = useToast();
  const qc = useQueryClient();
  const { companyId } = useCompany();
  const params = useSearchParams();
  const [ref, setRef] = useState<string>(params.get("ref") ?? "");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileErr, setFileErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const profile = useBusinessProfile();
  const reqs = useQuery({ queryKey: ["company", companyId, "requests-threads"], queryFn: ({ signal }) => requestsApi.listRequests({}, signal) });
  const list: ServiceRequest[] = reqs.data ?? [];
  const active = list.find((r) => r.ref === ref) ?? list.find((r) => r.status === "needs-docs") ?? list[0];
  const msgs = useQuery({
    queryKey: ["company", companyId, "messages", active?.ref],
    queryFn: ({ signal }) => listMessages(active!.ref, signal),
    enabled: !!active,
    refetchInterval: 20_000,
  });
  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [msgs.data?.length, active?.ref]);
  const send = useMutation({
    mutationFn: () => postMessage(active!.ref, text.trim(), files),
    onSuccess: () => {
      setText("");
      setFiles([]);
      void qc.invalidateQueries({ queryKey: ["company", companyId, "messages", active?.ref] });
    },
    onError: (e) => toast.error(t("sendFailed"), e instanceof Error ? e.message : undefined),
  });
  const addFiles = async (l: FileList | null) => {
    if (!l) return;
    const ok: File[] = [];
    for (const file of Array.from(l)) {
      const v = await validateFile(file);
      if (v.ok) ok.push(file);
      else setFileErr(t("fileRejected", { name: file.name }));
    }
    if (ok.length) setFileErr("");
    setFiles((p) => [...p, ...ok].slice(0, 5));
  };
  const wa = profile.data?.whatsapp ? profile.data.whatsapp.replace(/[^\d]/g, "") : "";
  const quick = [t("qr1"), t("qr2"), t("qr3")];
  const canSend = can("messages.send") && !!active && (text.trim().length > 0 || files.length > 0);
  const titleOf = (r: ServiceRequest) => f.L(requestTitle(r));

  return (
    <>
      <PageHead title={t("title")} sub={t("sub")}>
        {wa ? (
          <a className="btn whatsapp" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" size={16} />
            {t("whatsapp")}
          </a>
        ) : null}
      </PageHead>
      {reqs.isLoading ? <LoadingBlock rows={4} /> : null}
      {reqs.isError ? <ErrorBlock onRetry={() => void reqs.refetch()} /> : null}
      {reqs.data && list.length === 0 ? <EmptyBlock icon="chat" title={t("emptyTitle")} text={t("emptyText")} action={<Button href="/company/requests/new" icon="plus">{t("newRequest")}</Button>} /> : null}
      {active ? (
        <div className="card msgr">
          <div className="thr" role="tablist" aria-label={t("threads")} aria-orientation="vertical">
            {list.map((r) => (
              <button key={r.ref} type="button" role="tab" aria-selected={r.ref === active.ref} aria-current={r.ref === active.ref} onClick={() => setRef(r.ref)} data-testid={`thread-${r.ref}`}>
                <Av name={titleOf(r)} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <b>{titleOf(r)}</b>
                  <small>{r.ref} · {r.status === "needs-docs" ? t("needsDocs") : t(`status.${r.status}` as never)}</small>
                </span>
                {r.open_documents > 0 ? <span className="chip gold sm plain">{f.num(r.open_documents)}</span> : null}
              </button>
            ))}
          </div>
          <div className="chatc">
            <div className="chat-h">
              <Av name={titleOf(active)} />
              <div className="grow">
                <b>{titleOf(active)}</b>
                <small>{active.ref}{active.officer ? ` · ${t("officer", { name: f.ar && active.officer.name_ar ? active.officer.name_ar : active.officer.name })}` : ""}</small>
              </div>
              <Link className="btn ghost sm" href={`/company/requests/${active.ref}`}>{t("openRequest")}</Link>
            </div>
            <div className="chat-body" ref={body} aria-live="polite" aria-label={t("conversation")} tabIndex={0}>
              {msgs.isLoading ? <p className="muted small">{t("loading")}</p> : null}
              {msgs.isError ? <p className="small" role="alert" style={{ color: "var(--bad)" }}>{t("loadFailed")}</p> : null}
              {msgs.data && msgs.data.length === 0 ? <div className="empty"><p>{t("noMessages")}</p></div> : null}
              {(msgs.data ?? []).map((m, i, a) => {
                const day = f.date(m.at);
                const prev = a[i - 1] ? f.date(a[i - 1]!.at) : "";
                return (
                  <div key={m.id} style={{ display: "contents" }}>
                    {day !== prev ? <span className="day-sep">{day}</span> : null}
                    {m.body ? (
                      <div className={`bub ${m.side === "client" ? "me" : ""}`} data-testid="bubble">
                        {m.body}
                        <small>{m.author ? `${m.author} · ` : ""}{formatTime(m.at, f.locale)}</small>
                      </div>
                    ) : null}
                    {m.attachments.map((a2) => (
                      <a key={a2.url} className={`bub file ${m.side === "client" ? "me" : ""}`} href={a2.url} target="_blank" rel="noopener noreferrer">
                        <Icon name="file" size={18} />
                        <span><b>{a2.name}</b><br /><small style={{ textAlign: "start" }}>{formatFileSize(a2.size, f.locale)} · {formatTime(m.at, f.locale)}</small></span>
                      </a>
                    ))}
                  </div>
                );
              })}
            </div>
            {can("messages.send") ? (
              <form className="chat-f" onSubmit={(e) => { e.preventDefault(); if (canSend) send.mutate(); }}>
                <div className="qr">
                  {quick.map((q) => <button key={q} type="button" onClick={() => setText(q)}>{q}</button>)}
                </div>
                {files.length ? (
                  <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
                    {files.map((x, i) => (
                      <span key={i} className="chip plain">{x.name}<button type="button" aria-label={t("removeFile", { name: x.name })} onClick={() => setFiles((p) => p.filter((_, k) => k !== i))} style={{ border: 0, background: "none", cursor: "pointer" }}>×</button></span>
                    ))}
                  </div>
                ) : null}
                {fileErr ? <small role="alert" style={{ color: "var(--bad)" }}>{fileErr}</small> : null}
                <div className="row" style={{ gap: 8 }}>
                  <input ref={input} type="file" hidden multiple accept="application/pdf,image/jpeg,image/png" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} data-testid="chat-file" />
                  <button type="button" className="btn ghost icon" aria-label={t("attach")} onClick={() => input.current?.click()}><Icon name="upload" size={18} /></button>
                  <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("placeholder")} aria-label={t("placeholder")} />
                  <button type="submit" className="btn primary" disabled={!canSend || send.isPending}>{t("send")}</button>
                </div>
              </form>
            ) : (
              <div className="chat-f"><p className="small muted">{t("readOnly")}</p></div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
