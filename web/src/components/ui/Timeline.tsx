import type { ReactNode } from "react";
import type { Tone } from "@/config/constants";
import { cx } from "@/lib/util/cx";
import { Icon, type IconName } from "./icons";
import s from "./Timeline.module.css";

export interface TimelineEvent {
  id: string;
  title: ReactNode;
  text?: ReactNode;
  when?: string;
  tone?: Exclude<Tone, "neutral" | "gold">;
  icon?: IconName;
}
export function Timeline({ events, label }: { events: TimelineEvent[]; label: string }) {
  return (
    <ol className={s.list} aria-label={label}>
      {events.map((e) => (
        <li key={e.id} className={cx(s.item, e.tone && s[e.tone])}>
          <span className={s.dot}>
            <Icon name={e.icon ?? "clock"} size={16} />
          </span>
          <div>
            <div className={s.title}>{e.title}</div>
            {e.text ? <div className={s.text}>{e.text}</div> : null}
            {e.when ? <div className={s.when}>{e.when}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
