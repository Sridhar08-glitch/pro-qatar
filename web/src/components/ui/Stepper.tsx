"use client";
import { useLocale, useTranslations } from "next-intl";
import { STAGE_COUNT } from "@/config/constants";
import type { FlowStage } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";
import s from "./Stepper.module.css";

export interface StepItem {
  id: string | number;
  label: string;
  sub?: string;
}
export interface StepperProps {
  steps: StepItem[];
  /** 1-based index of the current step. Steps before it are done. Use steps.length + 1 for all done. */
  current: number;
  label: string;
  vertical?: boolean;
}
/** Generic stepper (wizards) and the base of the request tracker. */
export function Stepper({ steps, current, label, vertical }: StepperProps) {
  const t = useTranslations("common");
  return (
    <ol className={cx(s.list, vertical && s.vertical)} aria-label={label}>
      {steps.map((st, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "now" : "todo";
        return (
          <li key={st.id} className={cx(s.step, state === "done" && s.done, state === "now" && s.now)} aria-current={state === "now" ? "step" : undefined}>
            <span className="sr-only">{state === "done" ? t("stepDone") : state === "now" ? t("stepCurrent") : t("stepTodo")}: </span>
            {st.label}
            {st.sub ? <span className={s.sub}>{st.sub}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

export interface TrackerProps {
  /** Six service-specific stage labels from the flow (flows[service.flow].stages). */
  stages: FlowStage[];
  stage: number;
  label?: string;
  vertical?: boolean;
  /** Complete the last stage visually when the request is done. */
  done?: boolean;
  eta?: string | null;
}
/** The six-stage request tracker with service-specific labels. */
export function Tracker({ stages, stage, label, vertical, done, eta }: TrackerProps) {
  const t = useTranslations("tracker");
  const locale = useLocale() as Locale;
  const six = stages.slice(0, STAGE_COUNT);
  return (
    <Stepper
      steps={six.map((st) => ({ id: st.n, label: pick(st.label, locale), sub: eta && st.n === stage && !done ? t("eta", { date: eta }) : undefined }))}
      current={done ? six.length + 1 : stage}
      label={label ?? t("label")}
      vertical={vertical}
    />
  );
}
