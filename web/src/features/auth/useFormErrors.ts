"use client";
import { useTranslations } from "next-intl";

/** Turns a validation message key ("minLength:10") into a localised message. */
export function useValidationMessage() {
  const t = useTranslations("validation");
  return (key: string): string => {
    const [k, arg] = key.split(":");
    return arg ? t(k ?? "required", { n: arg }) : t(k ?? "required");
  };
}
