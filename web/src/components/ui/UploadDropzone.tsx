"use client";
import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { UPLOAD_RULES, type Tone, type UploadState } from "@/config/constants";
import type { UploadEntry } from "@/hooks/useUpload";
import { formatFileSize } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";
import { Badge } from "./Badge";
import { Button, IconButton } from "./Button";
import { Icon } from "./icons";
import { ProgressBar } from "./Progress";
import s from "./UploadDropzone.module.css";

const TONE: Record<UploadState, Tone> = { queued: "neutral", uploading: "info", checking: "info", accepted: "ok", rejected: "bad", failed: "bad" };

export interface UploadDropzoneProps {
  /** Visible name of the slot, e.g. "Passport copy". Also names the control for assistive tech. */
  label: string;
  entries: UploadEntry[];
  onFiles: (files: File[]) => void;
  onRetry?: (id: string) => void;
  onRemove?: (id: string) => void;
  multiple?: boolean;
  disabled?: boolean;
  /** Hide the "take a photo" button even on touch devices. */
  noCamera?: boolean;
}

export function UploadDropzone({ label, entries, onFiles, onRetry, onRemove, multiple = true, disabled, noCamera }: UploadDropzoneProps) {
  const t = useTranslations("upload");
  const locale = useLocale() as Locale;
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const hintId = useId();
  const take = (list: FileList | null) => {
    if (list && list.length) onFiles(Array.from(list));
  };
  const reasonText = (e: UploadEntry): string | null => {
    if (!e.reason) return null;
    const r = e.reason;
    if (r.code === "server") return r.message ?? t("reason.server");
    if (r.code === "unknown" && typeof r.message === "string") return r.message;
    return t(`reason.${r.code}`);
  };
  return (
    <div
      className={cx(s.zone, over && s.over, disabled && s.disabled)}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) take(e.dataTransfer.files);
      }}
    >
      <div className={s.top}>
        <span className={s.ic}>
          <Icon name="upload" size={22} />
        </span>
        <div className={s.txt}>
          <b>{label}</b>
          <span id={hintId}>{t("hint", { size: formatFileSize(UPLOAD_RULES.maxBytes, locale) })}</span>
        </div>
        <div className={s.actions}>
          <Button variant="soft" size="sm" icon="upload" onClick={() => input.current?.click()} disabled={disabled} aria-describedby={hintId}>
            {t("choose")}
          </Button>
          {!noCamera ? (
            <Button variant="ghost" size="sm" icon="eye" className={s.camera} onClick={() => camera.current?.click()} disabled={disabled}>
              {t("camera")}
            </Button>
          ) : null}
        </div>
        <input ref={input} type="file" hidden multiple={multiple} accept={UPLOAD_RULES.accept} aria-label={label} data-testid="file-input" onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
        <input ref={camera} type="file" hidden accept="image/*" capture="environment" aria-label={t("camera")} onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
      </div>
      {entries.length > 0 ? (
        <ul className={s.files} aria-live="polite">
          {entries.map((e) => {
            const reason = reasonText(e);
            const busy = e.state === "uploading" || e.state === "checking" || e.state === "queued";
            return (
              <li key={e.id} className={s.file}>
                <Icon name="file" size={20} />
                <span className={s.name} title={e.name}>
                  {e.name}
                </span>
                <span className={s.rowActs}>
                  {e.state === "failed" && onRetry ? (
                    <Button variant="ghost" size="sm" icon="refresh" onClick={() => onRetry(e.id)}>
                      {t("retry")}
                    </Button>
                  ) : null}
                  {onRemove ? <IconButton icon="x" label={t("remove", { name: e.name })} onClick={() => onRemove(e.id)} size={16} /> : null}
                </span>
                <span className={s.meta}>
                  <Badge tone={TONE[e.state]}>{t(`state.${e.state}`)}</Badge>
                  <span className="num">{formatFileSize(e.size, locale)}</span>
                  {reason ? <span className={s.reason}>{reason}</span> : null}
                </span>
                {busy ? <ProgressBar className={s.bar} value={e.state === "checking" ? 100 : e.progress * 100} label={t("progress", { name: e.name })} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
