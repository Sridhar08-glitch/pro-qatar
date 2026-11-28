"use client";
import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { UPLOAD_RULES } from "@/config/constants";
import { useUpload } from "@/hooks/useUpload";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { DocumentSlot } from "@/lib/api/types";
import { formatFileSize, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { Ico, Sheet } from "./ui";

export function typesOf(slot: DocumentSlot): string {
  const list = slot.accepted_types?.length ? slot.accepted_types : ["pdf", "jpg", "png"];
  return list.map((x) => x.toUpperCase()).join(", ");
}
export function acceptOf(slot: DocumentSlot): string {
  const list = slot.accepted_types?.length ? slot.accepted_types : ["pdf", "jpg", "png"];
  return list.flatMap((x) => (x === "jpg" ? [".jpg", ".jpeg", "image/jpeg"] : x === "png" ? [".png", "image/png"] : x === "pdf" ? [".pdf", "application/pdf"] : [])).join(",") || UPLOAD_RULES.accept;
}

/**
 * Upload one requested document: camera capture on phones, file picker everywhere, PDF/JPG/PNG up to 10 MB (checked here and again by the
 * server by real content), live progress, a "checking" step while the server validates, and a clear reason with a retry on failure.
 */
export function UploadSheet({ slot, forLabel, onClose, transport }: { slot: DocumentSlot; forLabel?: string; onClose: () => void; transport?: UploadTransport }) {
  const t = useTranslations("personal");
  const tu = useTranslations("upload");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const cam = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const onAccepted = useCallback(() => {
    toast.success(t("req.received"));
    for (const k of ["slots", "requests", "request", "updates", "vault"]) void qc.invalidateQueries({ queryKey: [k] });
    window.setTimeout(onClose, 700);
  }, [qc, toast, t, onClose]);
  const up = useUpload({ slotId: slot.id, transport, onAccepted, multiple: false });
  const entry = up.entries[up.entries.length - 1];
  const busy = !!entry && (entry.state === "queued" || entry.state === "uploading" || entry.state === "checking");
  const pct = entry ? Math.round(entry.progress * 100) : 0;
  const [typeError, setTypeError] = useState("");
  const pick1 = (list: FileList | null) => {
    const f = list?.[0];
    if (!f) return;
    const ext = /.([a-z0-9]+)$/i.exec(f.name)?.[1]?.toLowerCase().replace("jpeg", "jpg") ?? "";
    const allowed = (slot.accepted_types?.length ? slot.accepted_types : ["pdf", "jpg", "png"]);
    if (!allowed.includes(ext)) {
      setTypeError(t("req.typeNotAccepted", { types: typesOf(slot) }));
      return;
    }
    setTypeError("");
    void up.addFiles([f]);
  };
  const reasonText = entry?.reason ? (entry.reason.code === "server" || entry.reason.code === "unknown" ? (entry.reason.message ?? t("req.uploadFailed")) : entry.reason.code === "network" ? t("req.networkError") : tu(`reason.${entry.reason.code}`)) : "";
  return (
    <Sheet title={t("req.sheetTitle")} onClose={onClose}>
      <div className="row">
        <Ico name="file" tone="warn" />
        <div className="grow">
          <b>{pick(slot.name, locale)}</b>
          {forLabel ? <div className="small muted">{forLabel}</div> : null}
        </div>
      </div>
      <div className="hintbox">
        <Icon name="eye" size={18} />
        <span>{t("req.hint", { types: typesOf(slot), mb: formatNumber(slot.max_size_mb || 10, locale) })}</span>
      </div>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} aria-hidden="true" data-testid="camera-input" onChange={(e) => { pick1(e.target.files); e.target.value = ""; }} />
      <input ref={file} type="file" accept={acceptOf(slot)} hidden tabIndex={-1} aria-hidden="true" data-testid="file-input" onChange={(e) => { pick1(e.target.files); e.target.value = ""; }} />
      {entry && entry.state !== "rejected" && entry.state !== "failed" ? (
        <div className="stack" role="status" aria-live="polite">
          <div className="row">
            <Ico name="file" tone="info" />
            <div className="grow">
              <div className="small" dir="auto" style={{ overflowWrap: "anywhere", fontWeight: 600 }}>
                {entry.name} · {formatFileSize(entry.size, locale)}
              </div>
            </div>
          </div>
          <div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("req.progress")}>
            <i style={{ width: `${entry.state === "checking" || entry.state === "accepted" ? 100 : Math.max(pct, 5)}%` }} />
          </div>
          <div className="small">
            {entry.state === "checking" ? (
              <>
                <span className="spin dark" aria-hidden="true" /> {t("req.checking")}
              </>
            ) : entry.state === "accepted" ? (
              t("req.received")
            ) : (
              t("req.uploading", { pct: formatNumber(pct, locale) })
            )}
          </div>
        </div>
      ) : null}
      {typeError ? (
        <div className="banner bad" role="alert" style={{ margin: 0 }}>
          <span className="ic">
            <Icon name="alert" size={20} />
          </span>
          <div className="grow">
            <b>{t("req.uploadFailed")}</b>
            <span>{typeError}</span>
          </div>
        </div>
      ) : null}
      {entry && (entry.state === "rejected" || entry.state === "failed") ? (
        <div className="banner bad" role="alert" style={{ margin: 0 }}>
          <span className="ic">
            <Icon name="alert" size={20} />
          </span>
          <div className="grow">
            <b>{t("req.uploadFailed")}</b>
            <span>{reasonText}</span>
          </div>
        </div>
      ) : null}
      <div className="actions">
        <button type="button" className="btn primary" disabled={busy} onClick={() => cam.current?.click()}>
          <Icon name="upload" size={18} /> {t("req.takePhoto")}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => file.current?.click()}>
          <Icon name="file" size={18} /> {t("req.chooseFile")}
        </button>
      </div>
      {entry && entry.state === "failed" ? (
        <button type="button" className="linkish" onClick={() => up.retry(entry.id)}>
          {t("req.retry")}
        </button>
      ) : null}
    </Sheet>
  );
}
