"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Icon, type IconName } from "./icons";
import s from "./Toast.module.css";

export type ToastTone = "ok" | "bad" | "warn" | "info";
export interface ToastInput {
  tone?: ToastTone;
  title: string;
  text?: string;
  /** ms; 0 keeps it until dismissed. Errors stay longer. */
  duration?: number;
}
interface ToastItem extends ToastInput {
  id: number;
  tone: ToastTone;
}
interface ToastApi {
  push: (t: ToastInput) => void;
  success: (title: string, text?: string) => void;
  error: (title: string, text?: string) => void;
}
const Ctx = createContext<ToastApi | null>(null);
const ICONS: Record<ToastTone, IconName> = { ok: "check-circle", bad: "alert", warn: "alert", info: "bell" };

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("common");
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (input: ToastInput) => {
      const id = ++seq.current;
      const tone = input.tone ?? "ok";
      setItems((l) => [...l.slice(-3), { ...input, id, tone }]);
      const ms = input.duration ?? (tone === "bad" ? 8000 : 4500);
      if (ms > 0) setTimeout(() => dismiss(id), ms);
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(
    () => ({ push, success: (title, text) => push({ tone: "ok", title, text }), error: (title, text) => push({ tone: "bad", title, text }) }),
    [push],
  );
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className={s.region} role="status" aria-live="polite" aria-atomic="false">
        {items.map((it) => (
          <div key={it.id} className={`${s.toast} ${s[it.tone]}`}>
            <span className={s.ic}>
              <Icon name={ICONS[it.tone]} size={20} />
            </span>
            <div className={s.txt}>
              <b>{it.title}</b>
              {it.text ? <span>{it.text}</span> : null}
            </div>
            <button type="button" className={s.x} aria-label={t("close")} onClick={() => dismiss(it.id)}>
              <Icon name="x" size={16} />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useToast must be used inside <ToastProvider>");
  return v;
}
