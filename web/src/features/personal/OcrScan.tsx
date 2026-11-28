"use client";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { UPLOAD_RULES } from "@/config/constants";
import { useFeature } from "@/hooks/useFeature";
import { validateFile } from "@/lib/upload/validate";
import { getOcr, type OcrResult } from "./ocr";
import { Ico } from "./ui";

/** Optional "scan your QID" helper. Hidden unless OCR is enabled; failure or no result leaves the manual form untouched. */
export function OcrScan({ onResult, className }: { onResult: (r: OcrResult) => void; className?: string }) {
  const t = useTranslations("personal");
  const enabled = useFeature("ocr");
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "scanning" | "done" | "none" | "error">("idle");
  if (!enabled) return null;
  const run = async (file: File | undefined) => {
    if (!file) return;
    const v = await validateFile(file);
    if (!v.ok) {
      setState("error");
      return;
    }
    setState("scanning");
    try {
      const r = await getOcr().read(file);
      if (r) {
        onResult(r);
        setState("done");
      } else setState("none");
    } catch {
      setState("error");
    }
  };
  return (
    <div className={`upl ${state === "done" ? "done" : ""} ${className ?? ""}`} data-testid="ocr-scan">
      {state === "scanning" ? (
        <>
          <div className="scan" role="img" aria-label={t("ocr.reading")}>
            <div className="id">
              <b>QATAR ID</b>
              <i style={{ width: "70%" }} />
              <i style={{ width: "50%" }} />
              <i style={{ width: "60%" }} />
              <div className="ph" />
            </div>
          </div>
          <div className="small" role="status">{t("ocr.reading")}</div>
        </>
      ) : (
        <>
          <div className="row">
            <Ico name={state === "done" ? "check-circle" : "sparkle"} tone={state === "done" ? "ok" : "gold"} />
            <div className="grow">
              <div className="t">{state === "done" ? t("ocr.doneTitle") : t("ocr.title")}</div>
              <div className="s" role={state === "none" || state === "error" ? "alert" : undefined}>
                {state === "done" ? t("ocr.doneText") : state === "none" ? t("ocr.none") : state === "error" ? t("ocr.error") : t("ocr.text")}
              </div>
            </div>
          </div>
          {state !== "done" ? (
            <button type="button" className="btn soft" onClick={() => input.current?.click()}>
              <Icon name="upload" size={18} /> {t("ocr.scan")}
            </button>
          ) : null}
        </>
      )}
      <input ref={input} type="file" accept={`image/*,${UPLOAD_RULES.accept}`} capture="environment" hidden tabIndex={-1} aria-hidden="true" data-testid="ocr-input" onChange={(e) => { void run(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
