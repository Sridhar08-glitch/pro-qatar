import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/util/cx";
import s from "./Card.module.css";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "li";
  pad?: boolean;
  raised?: boolean;
  flat?: boolean;
  interactive?: boolean;
}
export function Card({ as: Tag = "div", pad, raised, flat, interactive, className, ...rest }: CardProps) {
  return <Tag className={cx(s.card, pad && s.pad, raised && s.raised, flat && s.flat, interactive && s.interactive, className)} {...rest} />;
}
export function CardHeader({ title, subtitle, action, as: H = "h3", id }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; as?: "h2" | "h3"; id?: string }) {
  return (
    <div className={s.head}>
      <div>
        <H id={id}>{title}</H>
        {subtitle ? <p className={s.sub}>{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(s.body, className)}>{children}</div>;
}
