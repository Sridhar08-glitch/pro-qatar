"use client";
import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "../icons";
import s from "./Field.module.css";

export interface FieldMeta {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  optional?: boolean;
}
export interface FieldIds {
  id: string;
  hintId: string;
  errorId: string;
  describedBy: string | undefined;
}

export function useFieldIds(idProp: string | undefined, meta: Pick<FieldMeta, "hint" | "error">): FieldIds {
  const auto = useId();
  const id = idProp ?? auto;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const ids = [meta.hint ? hintId : null, meta.error ? errorId : null].filter(Boolean).join(" ");
  return { id, hintId, errorId, describedBy: ids || undefined };
}

export function FieldShell({ meta, ids, children }: { meta: FieldMeta; ids: FieldIds; children: ReactNode }) {
  const t = useTranslations("form");
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={ids.id}>
        {meta.label}
        {meta.required ? (
          <span className={s.req} aria-hidden="true">
            *
          </span>
        ) : null}
        {meta.optional ? <span className={s.opt}>{t("optional")}</span> : null}
      </label>
      {children}
      {meta.hint ? (
        <span id={ids.hintId} className={s.hint}>
          {meta.hint}
        </span>
      ) : null}
      {meta.error ? (
        <span id={ids.errorId} className={s.error} role="alert">
          <Icon name="alert" size={16} />
          {meta.error}
        </span>
      ) : null}
    </div>
  );
}
export { s as fieldStyles };
