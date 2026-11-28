import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/util/cx";
import { Icon, type IconName } from "./icons";
import s from "./Button.module.css";

export type ButtonVariant = "primary" | "dark" | "gold" | "ghost" | "soft" | "danger" | "whatsapp" | "link";

interface Common {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  block?: boolean;
  icon?: IconName;
  iconEnd?: IconName;
  loading?: boolean;
  children?: ReactNode;
  className?: string;
}
export type ButtonProps = Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className"> & { href?: undefined };
export type LinkButtonProps = Common & { href: string; target?: string; rel?: string; "aria-label"?: string; onClick?: () => void };

function classes(p: Common): string {
  return cx(s.btn, s[p.variant ?? "primary"], p.size === "sm" && s.sm, p.size === "lg" && s.lg, p.block && s.block, p.className);
}

export function Button(props: ButtonProps | LinkButtonProps) {
  const { variant, size, block, icon, iconEnd, loading, children, className, ...rest } = props as Common & Record<string, unknown>;
  const cls = classes({ variant, size, block, className });
  const inner = (
    <>
      {loading ? <span className={s.spinner} aria-hidden="true" /> : icon ? <Icon name={icon} size={size === "sm" ? 16 : 18} /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} size={size === "sm" ? 16 : 18} flip={iconEnd === "arrow" || iconEnd === "chevron-right"} /> : null}
    </>
  );
  if (typeof rest.href === "string") {
    const { href, target, rel, onClick, "aria-label": aria } = rest as { href: string; target?: string; rel?: string; onClick?: () => void; "aria-label"?: string };
    const external = /^(https?:|mailto:|tel:)/.test(href);
    return external ? (
      <a className={cls} href={href} target={target} rel={rel ?? (target === "_blank" ? "noopener noreferrer" : undefined)} aria-label={aria} onClick={onClick}>
        {inner}
      </a>
    ) : (
      <Link className={cls} href={href} aria-label={aria} onClick={onClick}>
        {inner}
      </Link>
    );
  }
  const b = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type="button" {...b} className={cls} disabled={b.disabled || loading} aria-busy={loading || undefined}>
      {inner}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: IconName;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  bordered?: boolean;
  badge?: boolean;
  size?: number;
}
export function IconButton({ icon, label, bordered, badge, size = 20, className, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={cx(s.icon, bordered && s.bordered, className)}>
      <Icon name={icon} size={size} />
      {badge ? <span className={s.dot} aria-hidden="true" /> : null}
    </button>
  );
}
