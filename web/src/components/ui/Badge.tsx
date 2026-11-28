import type { ReactNode } from "react";
import type { Tone } from "@/config/constants";
import { cx } from "@/lib/util/cx";
import { Icon, type IconName } from "./icons";
import s from "./Badge.module.css";

export interface BadgeProps {
  tone?: Tone;
  /** Show the status dot (default true). Chips always carry text: never information by colour alone. */
  dot?: boolean;
  icon?: IconName;
  size?: "md" | "lg";
  outline?: boolean;
  children: ReactNode;
  className?: string;
  title?: string;
}

export function Badge({ tone = "neutral", dot = true, icon, size = "md", outline, children, className, title }: BadgeProps) {
  return (
    <span className={cx(s.chip, tone !== "neutral" && s[tone], dot && !icon && s.dotted, outline && s.outline, size === "lg" && s.lg, className)} title={title}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </span>
  );
}
export { Badge as Chip };
