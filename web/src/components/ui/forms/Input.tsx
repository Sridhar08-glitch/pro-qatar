"use client";
import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/util/cx";
import { Icon, type IconName } from "../icons";
import { FieldShell, fieldStyles as s, useFieldIds, type FieldMeta } from "./Field";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "children">, FieldMeta {
  icon?: IconName;
}
export function Input({ label, hint, error, required, optional, icon, id, className, ...rest }: InputProps) {
  const ids = useFieldIds(id, { hint, error });
  const control = <input {...rest} id={ids.id} required={required} className={cx(s.input, className)} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy} />;
  return (
    <FieldShell meta={{ label, hint, error, required, optional }} ids={ids}>
      {icon ? (
        <div className={s.affix}>
          <Icon name={icon} size={18} />
          {control}
        </div>
      ) : (
        control
      )}
    </FieldShell>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldMeta {}
export function Textarea({ label, hint, error, required, optional, id, className, ...rest }: TextareaProps) {
  const ids = useFieldIds(id, { hint, error });
  return (
    <FieldShell meta={{ label, hint, error, required, optional }} ids={ids}>
      <textarea {...rest} id={ids.id} required={required} className={cx(s.input, className)} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy} />
    </FieldShell>
  );
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children">, FieldMeta {
  options: { value: string; label: string; disabled?: boolean }[];
  placeholder?: string;
}
export function Select({ label, hint, error, required, optional, id, className, options, placeholder, ...rest }: SelectProps) {
  const ids = useFieldIds(id, { hint, error });
  return (
    <FieldShell meta={{ label, hint, error, required, optional }} ids={ids}>
      <select {...rest} id={ids.id} required={required} className={cx(s.input, className)} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy}>
        {placeholder ? (
          <option value="" disabled={required}>
            {placeholder}
          </option>
        ) : null}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
}
export function Checkbox({ label, hint, error, id, className, ...rest }: CheckboxProps) {
  const ids = useFieldIds(id, { hint, error });
  return (
    <div className={s.field}>
      <label className={cx(s.check, className)} htmlFor={ids.id}>
        <input {...rest} type="checkbox" id={ids.id} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy} />
        <span className={s.t}>
          <b>{label}</b>
          {hint ? (
            <span id={ids.hintId} className={s.hint}>
              {hint}
            </span>
          ) : null}
        </span>
      </label>
      {error ? (
        <span id={ids.errorId} className={s.error} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children" | "role"> {
  label: ReactNode;
  hint?: ReactNode;
}
export function Switch({ label, hint, id, ...rest }: SwitchProps) {
  const ids = useFieldIds(id, { hint });
  return (
    <label className={s.switch} htmlFor={ids.id}>
      <span className={s.t} style={{ display: "grid", gap: 2 }}>
        <b style={{ fontSize: 14, fontWeight: 600 }}>{label}</b>
        {hint ? (
          <span id={ids.hintId} className={s.hint}>
            {hint}
          </span>
        ) : null}
      </span>
      <span className={s.swwrap}>
        <input {...rest} type="checkbox" role="switch" id={ids.id} className={s.sw} aria-describedby={ids.describedBy} />
        <span className={s.track} aria-hidden="true" />
      </span>
    </label>
  );
}

export interface RadioOption {
  value: string;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}
export function RadioGroup({ legend, name, options, value, onChange, error }: { legend: ReactNode; name: string; options: RadioOption[]; value: string; onChange: (v: string) => void; error?: string | null }) {
  return (
    <fieldset className={s.radios} aria-invalid={error ? true : undefined}>
      <legend className={s.legend}>{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className={s.radio}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
          <span className={s.t}>
            <b>{o.label}</b>
            {o.hint ? <span className={s.hint}>{o.hint}</span> : null}
          </span>
        </label>
      ))}
      {error ? (
        <span className={s.error} role="alert">
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}
