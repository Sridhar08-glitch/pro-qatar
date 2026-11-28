"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useScrollLock } from "@/hooks/useScrollLock";
import { Icon, type IconName } from "./icons";
import s from "./CommandPalette.module.css";

export interface Command {
  id: string;
  label: string;
  group: string;
  icon?: IconName;
  hint?: string;
  keywords?: string;
  run: () => void;
}

/** Opens on Ctrl/Cmd+K (and "/" outside inputs when `slash` is set). */
export function useCommandShortcut(onOpen: () => void, slash = false): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpen();
      } else if (slash && e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) && !(e.target as HTMLElement).isContentEditable) {
        e.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpen, slash]);
}

export function CommandPalette({ open, onClose, commands, placeholder }: { open: boolean; onClose: () => void; commands: Command[]; placeholder?: string }) {
  const t = useTranslations("palette");
  const ref = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  useFocusTrap(ref, open, onClose);
  useScrollLock(open);
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = needle ? commands.filter((c) => `${c.label} ${c.group} ${c.keywords ?? ""}`.toLowerCase().includes(needle)) : commands;
    return list.slice(0, 40);
  }, [commands, q]);
  useEffect(() => {
    if (!open) {
      setQ("");
      setActive(0);
    }
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  const run = (c: Command) => {
    onClose();
    c.run();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const c = results[active];
      if (c) run(c);
    }
  };
  let lastGroup = "";
  return createPortal(
    <div className={s.scrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={s.box} role="dialog" aria-modal="true" aria-label={t("title")} tabIndex={-1} onKeyDown={onKey}>
        <input
          className={s.input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          aria-label={t("title")}
          placeholder={placeholder ?? t("placeholder")}
          value={q}
          data-autofocus
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
        />
        <div id={listId} role="listbox" className={s.list} aria-label={t("results")}>
          {results.length === 0 ? <div className={s.empty}>{t("empty")}</div> : null}
          {results.map((c, i) => {
            const header = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {header ? (
                  <div className={s.group} role="presentation">
                    {header}
                  </div>
                ) : null}
                <div id={`${listId}-${i}`} role="option" aria-selected={i === active} className={s.item} onMouseEnter={() => setActive(i)} onClick={() => run(c)}>
                  <Icon name={c.icon ?? "arrow"} size={18} />
                  <span>{c.label}</span>
                  {c.hint ? <span className={s.hint}>{c.hint}</span> : null}
                </div>
              </div>
            );
          })}
        </div>
        <div className={s.foot}>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> {t("navigate")}
          </span>
          <span>
            <kbd>Enter</kbd> {t("select")}
          </span>
          <span>
            <kbd>Esc</kbd> {t("close")}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
