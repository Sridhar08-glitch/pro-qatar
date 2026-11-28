import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import s from "./EmptyState.module.css";

export function EmptyState({ icon = "file", title, text, action }: { icon?: IconName; title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      <span className={s.ic}>
        <Icon name={icon} size={26} />
      </span>
      <h3>{title}</h3>
      {text ? <p>{text}</p> : null}
      {action ? <div className={s.act}>{action}</div> : null}
    </div>
  );
}
