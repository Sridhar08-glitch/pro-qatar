"use client";
import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useScrollLock } from "@/hooks/useScrollLock";
import { cx } from "@/lib/util/cx";
import { IconButton } from "./Button";
import s from "./Dialog.module.css";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Set false for confirmation dialogs that must be answered with a button. */
  dismissOnScrim?: boolean;
}

function Portal({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

export function Dialog({ open, onClose, title, description, children, footer, wide, dismissOnScrim = true }: DialogProps) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  useFocusTrap(ref, open, onClose);
  useScrollLock(open);
  if (!open) return null;
  return (
    <Portal>
      <div className={s.scrim} onMouseDown={(e) => dismissOnScrim && e.target === e.currentTarget && onClose()}>
        <div ref={ref} className={cx(s.dialog, wide && s.wide)} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descId : undefined} tabIndex={-1}>
          <div className={s.head}>
            <h2 id={titleId}>{title}</h2>
            <IconButton icon="x" label={t("close")} onClick={onClose} />
          </div>
          {description ? (
            <p id={descId} className={s.desc}>
              {description}
            </p>
          ) : null}
          <div className={s.body}>{children}</div>
          {footer ? <div className={s.foot}>{footer}</div> : null}
        </div>
      </div>
    </Portal>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Side of the reading direction: "end" (default) or "start" (navigation drawers). */
  side?: "end" | "start";
  label?: string;
}
export function Drawer({ open, onClose, title, children, footer, side = "end" }: DrawerProps) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(ref, open, onClose);
  useScrollLock(open);
  if (!open) return null;
  return (
    <Portal>
      <div className={s.drawerScrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={ref} className={cx(s.drawer, side === "start" && s.start)} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
          <div className={s.head}>
            <h2 id={titleId} style={{ fontSize: 18, flex: 1 }}>
              {title}
            </h2>
            <IconButton icon="x" label={t("close")} onClick={onClose} />
          </div>
          <div className={s.body}>{children}</div>
          {footer ? <div className={s.foot}>{footer}</div> : null}
        </div>
      </div>
    </Portal>
  );
}
