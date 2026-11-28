"use client";
import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useScrollLock } from "@/hooks/useScrollLock";

/**
 * Dialog and side drawer of the public website, styled by the demo's `.dlg-bg` / `.dlg` rules. The portal wraps its content in
 * `.pqsite` so the scoped site stylesheet still applies outside the page tree. Focus is trapped, Escape closes, focus returns.
 */
export function SiteDialog({ open, onClose, label, side, children }: { open: boolean; onClose: () => void; label: string; side?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open, onClose);
  useScrollLock(open);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="pqsite pq-portal">
      <div className={`dlg-bg on${side ? " side" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={ref} className="dlg" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function DialogClose({ onClick, autoFocus }: { onClick: () => void; autoFocus?: boolean }) {
  const t = useTranslations("common");
  return (
    <button className="btn ghost icon" type="button" onClick={onClick} aria-label={t("close")} data-autofocus={autoFocus ? "" : undefined}>
      <Icon name="x" size={20} />
    </button>
  );
}
