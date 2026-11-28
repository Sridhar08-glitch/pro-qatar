"use client";
import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { cx } from "@/lib/util/cx";
import { Icon, type IconName } from "./icons";
import s from "./Popover.module.css";

export interface PopoverProps {
  /** Renders the trigger; spread `triggerProps` on a button. */
  trigger: (p: { onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "dialog" | "menu"; "aria-controls": string }) => ReactElement;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: "end" | "start";
  up?: boolean;
  role?: "dialog" | "menu";
  label: string;
  className?: string;
}

/** Click-outside + Esc dismissable popover. Esc returns focus to the trigger. */
export function Popover({ trigger, children, align = "end", up, role = "dialog", label, className }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        wrap.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const close = () => setOpen(false);
  return (
    <div className={cx(s.wrap, className)} ref={wrap}>
      {trigger({ onClick: () => setOpen((o) => !o), "aria-expanded": open, "aria-haspopup": role, "aria-controls": id })}
      {open ? (
        <div id={id} className={cx(s.pop, align === "start" && s.start, up && s.up)} role={role} aria-label={label}>
          {typeof children === "function" ? children(close) : children}
        </div>
      ) : null}
    </div>
  );
}

export interface MenuItem {
  id: string;
  label: string;
  icon?: IconName;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect: () => void;
}
export function Menu({ trigger, items, label, align, up }: { trigger: PopoverProps["trigger"]; items: MenuItem[]; label: string; align?: "end" | "start"; up?: boolean }) {
  return (
    <Popover trigger={trigger} role="menu" label={label} align={align} up={up}>
      {(close) => <MenuList items={items} close={close} />}
    </Popover>
  );
}

function MenuList({ items, close }: { items: MenuItem[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    const els = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? []);
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      els[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      els[els.length - 1]?.focus();
    } else if (e.key === "Tab") close();
  };
  return (
    <div ref={ref} className={s.menu} onKeyDown={onKey}>
      {items.map((it) => (
        <div key={it.id}>
          {it.separatorBefore ? <hr className={s.sep} /> : null}
          <button
            type="button"
            role="menuitem"
            className={cx(s.item, it.danger && s.danger)}
            aria-disabled={it.disabled || undefined}
            onClick={() => {
              close();
              it.onSelect();
            }}
          >
            {it.icon ? <Icon name={it.icon} size={18} /> : null}
            {it.label}
          </button>
        </div>
      ))}
    </div>
  );
}
export { s as popoverStyles };
