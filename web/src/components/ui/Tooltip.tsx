"use client";
import { cloneElement, useId, useState, type ReactElement } from "react";
import { cx } from "@/lib/util/cx";
import s from "./Tooltip.module.css";

/** Shows on hover and keyboard focus; the trigger is described by the tooltip text. Esc hides it. */
export function Tooltip({ text, children, below }: { text: string; children: ReactElement<Record<string, unknown>>; below?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className={s.wrap} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      {cloneElement(children, { "aria-describedby": open ? id : undefined })}
      {open ? (
        <span id={id} role="tooltip" className={cx(s.tip, below && s.below)}>
          {text}
        </span>
      ) : null}
    </span>
  );
}
