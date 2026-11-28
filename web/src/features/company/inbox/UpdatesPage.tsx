"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import type { DocumentSlot } from "@/lib/api/types";
import { CDrawer, Chip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Seg, useFmt } from "../kit";
import { useDismissUpdate, useMarkUpdateRead, useRejectionReasons, useSlots, useUpdate, useUpdates, type GovUpdate } from "./api";
import { groupAuthorities, isTodo, updateTone } from "./logic";
import { DueChip, SlotRow, UploadDialog } from "./RequestedDocs";

function SeverityChip({ severity, sm }: { severity: string; sm?: boolean }) {
  const t = useTranslations("company.inbox.updates.severity");
  return (
    <Chip tone={updateTone(severity)} sm={sm}>
      {t(["info", "important", "critical"].includes(severity) ? severity : "info")}
    </Chip>
  );
}

function UpdateDrawer({ id, onClose, onUpload, onDismiss }: { id: number; onClose: () => void; onUpload: (d: DocumentSlot) => void; onDismiss: (id: number, title: string, undo: boolean) => void }) {
  const t = useTranslations("company.inbox.updates");
  const f = useFmt();
  const q = useUpdate(id);
  const slots = useSlots();
  const reasons = useRejectionReasons();
  const mark = useMarkUpdateRead();
  const u = q.data;
  const mine = (slots.data ?? []).filter((s) => s.update_id === id);
  const open = mine.filter(isTodo);
  const markRead = mark.mutate;
  useEffect(() => {
    if (u && !u.read) markRead(id);
  }, [u, id, markRead]);
  const reasonName = (code: string) => f.L(reasons.data?.find((r) => r.code === code)?.name) || code;
  return (
    <CDrawer
      open
      onClose={onClose}
      title={u ? f.L(u.title) : t("loading")}
      footer={
        <>
          {u ? (
            <Button variant="ghost" icon={u.dismissed ? "refresh" : "x"} onClick={() => onDismiss(id, f.L(u.title), !!u.dismissed)} data-testid="update-dismiss">
              {u.dismissed ? t("restore") : t("dismiss")}
            </Button>
          ) : null}
          <Button href="/company/messages" variant="ghost" icon="chat">
            {t("ask")}
          </Button>
          <Button icon="upload" disabled={open.length === 0} onClick={() => open[0] && onUpload(open[0])}>
            {t("uploadNow")}
          </Button>
        </>
      }
    >
      {q.isLoading ? <LoadingBlock rows={3} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {u ? (
        <div className="dr-b" data-testid="update-drawer">
          <p className="muted small" style={{ marginBottom: 10 }}>
            {f.L(u.authority.name)} <SeverityChip severity={u.severity} />
          </p>
          <dl className="kv">
            <dt>{t("authority")}</dt>
            <dd>{u.authority.code}</dd>
            <dt>{t("effective")}</dt>
            <dd>{u.effective_date ? f.date(u.effective_date) : t("none")}</dd>
            <dt>{t("deadline")}</dt>
            <dd>{u.client_deadline ? f.date(u.client_deadline) : t("none")}</dd>
            {u.reference_no ? (
              <>
                <dt>{t("reference")}</dt>
                <dd dir="ltr">{u.reference_no}</dd>
              </>
            ) : null}
          </dl>
          <div>
            <div className="sec-t">{t("changed")}</div>
            <p style={{ lineHeight: 1.65 }}>{f.L(u.body)}</p>
            {u.changes && u.changes.length ? (
              <ul className="chg">
                {u.changes.flatMap((c, i) => [
                  ...c.documents.map((d, j) => (
                    <li key={`${i}d${j}`}>
                      {d.action === "add" ? t("docAdded", { name: d.document_type }) : t("docRemoved", { name: d.document_type })}
                      {f.L(d.instructions) ? ` ${f.L(d.instructions)}` : ""}
                    </li>
                  )),
                  ...(c.extra_step && f.L(c.extra_step) ? [<li key={`${i}s`}>{f.L(c.extra_step)}</li>] : []),
                  ...(c.suspended ? [<li key={`${i}x`}>{t("suspended", { service: c.service })}</li>] : []),
                  ...(c.fee_minor !== null ? [<li key={`${i}f`}>{t("feeChanged", { service: c.service, amount: f.money(c.fee_minor) })}</li>] : []),
                ])}
              </ul>
            ) : null}
          </div>
          {u.reasons && u.reasons.length ? (
            <div className={`note ${u.severity === "critical" ? "warn" : ""}`}>
              <Icon name="sparkle" size={18} />
              <div>
                <b>{t("impact")}</b>
                {u.reasons.map((r) => (t.has(`reason.${r}`) ? t(`reason.${r}`) : r)).join(" · ")}
              </div>
            </div>
          ) : null}
          <div>
            <div className="sec-t">
              <span>{t("newDocs")}</span>
              <Chip tone={open.length ? "warn" : "ok"} sm>
                {open.length ? t("toUpload", { count: open.length }) : t("allSent")}
              </Chip>
            </div>
            {mine.length ? mine.map((d) => <SlotRow key={d.id} d={d} onUpload={onUpload} reasonName={reasonName} />) : <p className="muted small">{t("noDocs")}</p>}
          </div>
          <div className="row wrap">
            {u.services.length === 1 ? (
              <Button href={`/company/requests/new?service=${encodeURIComponent(u.services[0] ?? "")}`} variant="soft" size="sm" icon="plus">
                {t("startRequest")}
              </Button>
            ) : null}
            {u.source_url ? (
              <Button href={u.source_url} target="_blank" variant="ghost" size="sm" icon="link">
                {t("source")}
              </Button>
            ) : null}
            {u.attachment_url ? (
              <Button href={u.attachment_url} target="_blank" variant="ghost" size="sm" icon="download">
                {t("circular")}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </CDrawer>
  );
}

export function UpdatesPage() {
  const t = useTranslations("company.inbox.updates");
  const f = useFmt();
  const toast = useToast();
  const params = useSearchParams();
  const [auth, setAuth] = useState("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const [up, setUp] = useState<DocumentSlot | null>(null);
  const [showDismissed, setShowDismissed] = useState(false);
  const [undo, setUndo] = useState<{ id: number; title: string; undo: boolean } | null>(null);
  const dismiss = useDismissUpdate();
  const all = useUpdates(undefined, showDismissed);
  const slots = useSlots();
  const mark = useMarkUpdateRead();
  useEffect(() => {
    const o = Number(params.get("open"));
    if (o) setOpenId(o);
  }, [params]);
  const list = (all.data ?? []).filter((u) => auth === "all" || u.authority.code === auth).sort((a, b) => ((a.effective_date ?? a.published_at ?? "") < (b.effective_date ?? b.published_at ?? "") ? 1 : -1));
  const auths = groupAuthorities(all.data ?? []);
  const openDocs = (u: GovUpdate) => (slots.data ?? []).filter((s) => s.update_id === u.id && isTodo(s)).length;
  const doDismiss = (id: number, title: string, wasDismissed: boolean) => {
    dismiss.mutate(
      { id, undo: wasDismissed },
      {
        onSuccess: () => {
          setUndo({ id, title, undo: !wasDismissed });
          setOpenId(null);
        },
        onError: () => toast.error(t("dismissFailed")),
      },
    );
  };
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 12_000);
    return () => clearTimeout(timer);
  }, [undo]);
  const markAll = async () => {
    const unread = (all.data ?? []).filter((u) => !u.read);
    await Promise.all(unread.map((u) => mark.mutateAsync(u.id)));
    toast.success(t("allRead"));
  };
  return (
    <>
      <PageHead title={t("title")} sub={t("sub")}>
        <Button variant="ghost" icon="check" onClick={() => void markAll()} disabled={!(all.data ?? []).some((u) => !u.read)}>
          {t("markAll")}
        </Button>
        <Button href="/company/requested-documents" icon="upload">
          {t("toDocs")}
        </Button>
      </PageHead>
      {all.isLoading ? <LoadingBlock rows={3} /> : null}
      {all.isError ? <ErrorBlock onRetry={() => void all.refetch()} /> : null}
      {undo ? (
        <div className="note" role="status" aria-live="polite" style={{ marginBottom: 12 }} data-testid="update-undo">
          <span className="ico"><Icon name="check-circle" size={18} /></span>
          <div className="grow">{undo.undo ? t("dismissedMsg", { title: undo.title }) : t("restoredMsg", { title: undo.title })}</div>
          <Button variant="soft" size="sm" onClick={() => { dismiss.mutate({ id: undo.id, undo: undo.undo }); setUndo(null); }} data-testid="update-undo-btn">{t("undo")}</Button>
        </div>
      ) : null}
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <Seg value={showDismissed ? "dismissed" : "active"} onChange={(v) => setShowDismissed(v === "dismissed")} label={t("view")} options={[{ id: "active", label: t("viewActive") }, { id: "dismissed", label: t("viewDismissed") }]} />
      </div>
      {all.data && all.data.length === 0 ? <EmptyBlock icon="globe" title={showDismissed ? t("dismissedEmptyTitle") : t("emptyTitle")} text={showDismissed ? t("dismissedEmptyText") : t("emptyText")} /> : null}
      {all.data && all.data.length > 0 ? (
        <div className="card">
          <div className="toolbar">
            <Seg value={auth} onChange={setAuth} label={t("authority")} options={[{ id: "all", label: t("allAuthorities"), n: all.data.length }, ...auths.map((a) => ({ id: a.code, label: a.code, n: a.n }))]} />
          </div>
          <div>
            {list.map((u) => {
              const n = openDocs(u);
              return (
                <div key={u.id} style={{ display: "flex", alignItems: "stretch" }}>
                <button type="button" className={`upd${u.read ? "" : " unread"}`} style={{ flex: 1, minWidth: 0 }} onClick={() => setOpenId(u.id)} data-testid={`update-${u.id}`}>
                  <span className="udot" aria-hidden="true" />
                  <span className="ubody">
                    <span className="utop">
                      <Chip tone="info" sm>
                        {u.authority.code}
                      </Chip>
                      <SeverityChip severity={u.severity} sm />
                      {u.read ? null : (
                        <Chip tone="gold" sm>
                          {t("new")}
                        </Chip>
                      )}
                    </span>
                    <b>{f.L(u.title)}</b>
                    <span className="usum">{f.L(u.body)}</span>
                    <span className="umeta">
                      {u.effective_date ? t("effectiveOn", { date: f.date(u.effective_date) }) : ""}
                      {u.client_deadline ? ` · ${t("deadlineOn", { date: f.date(u.client_deadline) })}` : ""}
                      {n ? (
                        <>
                          {" · "}
                          <b className="need">{t("docsNeeded", { count: n })}</b>
                        </>
                      ) : null}
                    </span>
                  </span>
                  {u.client_deadline ? <DueChip iso={u.client_deadline} /> : null}
                  <Icon name="chevron-right" size={16} flip />
                </button>
                <button type="button" className="btn ghost icon" style={{ alignSelf: "center", minWidth: 44, minHeight: 44 }} onClick={() => doDismiss(u.id, f.L(u.title), !!u.dismissed)} aria-label={(u.dismissed ? t("restoreFor", { title: f.L(u.title) }) : t("dismissFor", { title: f.L(u.title) }))} data-testid={`update-dismiss-${u.id}`}>
                  <Icon name={u.dismissed ? "refresh" : "x"} size={16} />
                </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
      {openId !== null ? <UpdateDrawer id={openId} onClose={() => setOpenId(null)} onUpload={(d) => setUp(d)} onDismiss={doDismiss} /> : null}
      <UploadDialog slot={up} onClose={() => setUp(null)} />
      <p className="muted small" style={{ marginTop: 12 }}>
        <Link href="/company/requested-documents">{t("toDocs")}</Link>
      </p>
    </>
  );
}
