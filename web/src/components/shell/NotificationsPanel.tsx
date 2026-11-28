"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Popover } from "@/components/ui/Popover";
import { IconButton, Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { useNotifications } from "@/hooks/useNotifications";
import { formatDate } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import s from "./shell.module.css";

/** The API sends absolute links built from FRONTEND_BASE_URL; keep only a path of this app. */
function localPath(link: string | null): string | null {
  if (!link) return null;
  try {
    const u = new URL(link, "http://local");
    return u.pathname.startsWith("/") ? u.pathname : null;
  } catch {
    return null;
  }
}

export function NotificationsPanel() {
  const t = useTranslations("shell");
  const locale = useLocale() as Locale;
  const { items, unread, markRead, markAllRead } = useNotifications();
  return (
    <Popover
      label={t("notifications")}
      trigger={(p) => <IconButton icon="bell" label={unread ? t("notificationsUnread", { count: unread }) : t("notifications")} badge={unread > 0} {...p} />}
    >
      {(close) => (
        <div className={s.notif}>
          <div className={s.notifHead}>
            <b>{t("notifications")}</b>
            {unread > 0 ? (
              <Button variant="link" size="sm" onClick={() => markAllRead()}>
                {t("markAllRead")}
              </Button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <EmptyState icon="bell" title={t("noNotifications")} text={t("noNotificationsText")} />
          ) : (
            <ul>
              {items.map((n) => {
                const href = localPath(n.link);
                const body = (
                  <>
                    <span className={`${s.ntone} ${s[n.tone]}`}>
                      <Icon name={n.tone === "ok" ? "check-circle" : n.tone === "info" ? "bell" : "alert"} size={16} />
                    </span>
                    <span className={s.ntext}>
                      <span style={{ fontWeight: n.read ? 500 : 700 }}>{pick(n.title, locale)}</span>
                      <span className="tiny muted">{formatDate(n.created_at, locale, "dayMonth")}</span>
                    </span>
                  </>
                );
                return (
                  <li key={n.id}>
                    {href ? (
                      <Link
                        href={href}
                        className={s.nitem}
                        onClick={() => {
                          markRead(n.id);
                          close();
                        }}
                      >
                        {body}
                      </Link>
                    ) : (
                      <button type="button" className={s.nitem} onClick={() => markRead(n.id)}>
                        {body}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Popover>
  );
}
