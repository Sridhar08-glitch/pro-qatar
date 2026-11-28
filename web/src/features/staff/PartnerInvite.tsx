"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/forms/Input";
import * as A from "./api";
import { Bubble, Callout, css as s, useLoc, useNotify } from "./kit";

/** Invite or remind a partner (API_CONTRACT 17.11) and copy the referral link or the invitation text (each copy is recorded). `delivery: logged` means nothing left the server. */
export function PartnerInviteDialog({ partner, onClose }: { partner: A.Partner; onClose: () => void }) {
  const t = useTranslations("staff.partnerInvite");
  const tc = useTranslations("staff.common");
  const qc = useQueryClient();
  const { bi, d, n } = useLoc();
  const { ok, fail } = useNotify();
  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [result, setResult] = useState<{ kind: string; delivery: string } | null>(null);
  const [live, setLive] = useState<A.Partner>(partner);
  const text = live.invite_text ? bi(live.invite_text) : "";
  const link = live.referral_url ?? "";
  const copy = useMutation({
    mutationFn: async (what: "link" | "text") => { await navigator.clipboard?.writeText(what === "link" ? link : text); return A.partnerCopied(partner.id, what); },
    onSuccess: (_r, what) => { ok(what === "link" ? t("linkCopied") : t("textCopied")); void qc.invalidateQueries({ queryKey: ["staff", "partners"] }); },
    onError: fail,
  });
  const send = useMutation({
    mutationFn: () => A.remindPartner(partner.id, channel),
    onSuccess: (r) => { setResult({ kind: r.kind, delivery: r.delivery }); setLive(r.partner); void qc.invalidateQueries({ queryKey: ["staff", "partners"] }); },
    onError: fail,
  });
  const first = !(live.invites_sent ?? 0);
  return (
    <Dialog open onClose={onClose} title={t("title", { name: bi(partner.name) })} description={t("help")} wide footer={<Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>}>
      <div className={s.form}>
        {text ? <Bubble channel="email" text={text} /> : <Callout tone="warn">{t("noText")}</Callout>}
        <dl className={s.dl}>
          <dt>{t("link")}</dt><dd dir="ltr">{link || "-"}</dd>
          <dt>{t("sent")}</dt><dd>{t("counts", { i: n(live.invites_sent ?? 0), r: n(live.reminders_sent ?? 0) })}{live.last_invited_at || live.last_reminded_at ? ` · ${d(live.last_reminded_at ?? live.last_invited_at)}` : ""}</dd>
          <dt>{t("copies")}</dt><dd>{t("copyCounts", { l: n(live.link_copies ?? 0), t: n(live.text_copies ?? 0) })}</dd>
        </dl>
        <div className={`${s.row} ${s.wrap}`}>
          <Button size="sm" variant="soft" icon="file" disabled={!link} loading={copy.isPending && copy.variables === "link"} onClick={() => copy.mutate("link")}>{t("copyLink")}</Button>
          <Button size="sm" variant="soft" icon="file" disabled={!text} loading={copy.isPending && copy.variables === "text"} onClick={() => copy.mutate("text")}>{t("copyText")}</Button>
        </div>
        <div className={`${s.row} ${s.wrap}`} style={{ alignItems: "flex-end" }}>
          <Select label={t("channel")} value={channel} onChange={(e) => setChannel(e.target.value as "email" | "whatsapp")} options={[{ value: "email", label: t("email") }, { value: "whatsapp", label: "WhatsApp" }]} />
          <Button icon="mail" loading={send.isPending} onClick={() => send.mutate()}>{first ? t("sendInvite") : t("sendReminder")}</Button>
        </div>
        {result ? (
          <div aria-live="polite">
            <Callout tone={result.delivery === "sent" ? "ok" : result.delivery === "failed" ? "bad" : "warn"} icon={result.delivery === "sent" ? "check-circle" : "alert"}>
              {result.delivery === "sent" ? t("deliverySent") : result.delivery === "logged" ? t("deliveryLogged") : t("deliveryFailed")}
            </Callout>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
