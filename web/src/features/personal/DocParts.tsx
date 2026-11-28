"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import type { ServiceRequest } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import * as p from "./api";
import type { RadarItem } from "./api";
import { DaysBadge, IdCard, Sheet, urgOf } from "./ui";

/** Whole-day text such as "20 days left" / "Expired 3 days ago" / "Expires today". */
export function useDaysText() {
  const t = useTranslations("personal");
  return (d: number) => (d < 0 ? t("days.expiredAgo", { n: -d }) : d === 0 ? t("days.expiresToday") : t("days.left", { n: d }));
}

/** A renewal is in progress when an open request for the renewal service concerns the same person. */
export function renewalInProgress(item: RadarItem, requests: ServiceRequest[] | undefined, myName: string): boolean {
  if (!item.renewal_service) return false;
  return (requests ?? []).some((r) => r.stage < 6 && r.status !== "done" && r.service?.id === item.renewal_service && (r.subjects[0]?.name ?? myName) === item.owner);
}

export function DocRow({ item, withOwner, active, onOpen }: { item: RadarItem; withOwner?: boolean; active?: boolean; onOpen: (i: RadarItem) => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const daysText = useDaysText();
  const u = urgOf(item.days_left);
  const pct = Math.max(4, Math.min(100, 100 - (Math.min(Math.max(item.days_left, 0), 365) / 365) * 100));
  return (
    <button type="button" className={`drow ${u.c}`} onClick={() => onOpen(item)}>
      <IdCard type={item.document_type} />
      <div className="grow">
        <div className="t">{pick(item.name, locale)}</div>
        <div className="s">
          {withOwner ? `${item.owner} · ` : ""}
          {daysText(item.days_left)} · {formatDate(item.expiry_date, locale)}
        </div>
        {active ? <div className="s" style={{ color: "var(--info)", fontWeight: 600 }}>{t("docs.renewalInProgress")}</div> : <div className="bar-u"><i style={{ width: `${pct}%` }} /></div>}
      </div>
      <DaysBadge days={item.days_left} />
    </button>
  );
}

/** Document detail sheet: expiry, renew (opens the apply flow for the renewal service) or track the renewal, and reminder alerts. */
export function DocSheet({ item, active, activeRef, onClose }: { item: RadarItem; active: boolean; activeRef?: string; onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const daysText = useDaysText();
  const u = urgOf(item.days_left);
  const remind = useMutation({
    mutationFn: () => p.putDocReminder(item.document_id, { enabled: true }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["reminders"] });
      toast.success(r.next_reminder ? t("rem.next", { date: formatDate(r.next_reminder.date, locale) }) : t("rem.saved"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  const renew = () => {
    onClose();
    if (!item.renewal_service) return;
    router.push(`/me/apply?service=${item.renewal_service}${item.family_member_id ? `&for=${item.family_member_id}` : ""}`);
  };
  return (
    <Sheet title={pick(item.name, locale)} onClose={onClose}>
      <div className="row">
        <IdCard type={item.document_type} />
        <div className="grow">
          <b>{item.owner}</b>
        </div>
        <DaysBadge days={item.days_left} />
      </div>
      <div className={`banner ${u.k === "ok" ? "ok" : u.k === "info" ? "info" : u.k === "bad" ? "bad" : ""}`} style={{ margin: 0 }}>
        <span className="ic">
          <Icon name={u.k === "ok" ? "check-circle" : "alert"} size={22} />
        </span>
        <div className="grow">
          <b>{daysText(item.days_left)}</b>
          <span>{t("docs.expires", { date: formatDate(item.expiry_date, locale) })}</span>
        </div>
      </div>
      <div className="actions">
        {active && activeRef ? (
          <Link className="btn soft" href={`/me/applications/${activeRef}`} onClick={onClose}>
            {t("docs.trackRenewal")}
          </Link>
        ) : item.renewable && item.renewal_service ? (
          <button type="button" className="btn primary" onClick={renew}>
            <Icon name="refresh" size={18} /> {t("docs.renewNow")}
          </button>
        ) : (
          <Link className="btn primary" href="/me/messages" onClick={onClose}>
            <Icon name="chat" size={18} /> {t("docs.askRenew")}
          </Link>
        )}
        <button type="button" className="btn ghost" onClick={() => remind.mutate()} disabled={remind.isPending}>
          <Icon name="bell" size={18} /> {t("docs.remindMe")}
        </button>
      </div>
    </Sheet>
  );
}
