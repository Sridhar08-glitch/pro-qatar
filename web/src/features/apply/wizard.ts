import type { DocumentSlot, ServiceRequest } from "@/lib/api/types";

export const STEPS = ["service", "details", "documents", "review", "pay", "done"] as const;
export type StepId = (typeof STEPS)[number];

export interface WizardState {
  step: StepId;
  serviceId: string | null;
  request: ServiceRequest | null;
}
export type WizardAction =
  | { type: "pickService"; serviceId: string }
  | { type: "requestCreated"; request: ServiceRequest }
  | { type: "requestUpdated"; request: ServiceRequest }
  | { type: "slotUpdated"; slot: DocumentSlot }
  | { type: "goto"; step: StepId }
  | { type: "reset" };

export const initialWizard: WizardState = { step: "service", serviceId: null, request: null };

export function stepIndex(step: StepId): number {
  return STEPS.indexOf(step) + 1;
}

/** Guards: documents need a created request; review/pay need it too; done needs a request. */
export function canEnter(state: WizardState, step: StepId): boolean {
  if (step === "service") return state.step !== "done";
  if (step === "details") return state.serviceId !== null && state.step !== "done";
  return state.request !== null;
}

export function wizardReducer(state: WizardState, a: WizardAction): WizardState {
  switch (a.type) {
    case "pickService":
      return { ...state, serviceId: a.serviceId, step: "details", request: state.request?.service?.id === a.serviceId ? state.request : null };
    case "requestCreated":
      return { ...state, request: a.request, serviceId: a.request.service?.id ?? null, step: "documents" };
    case "requestUpdated":
      return { ...state, request: a.request };
    case "slotUpdated": {
      if (!state.request) return state;
      const documents = (state.request.documents ?? []).map((d) => (d.id === a.slot.id ? a.slot : d));
      const open = documents.filter((d) => d.required && d.status === "requested").length;
      return { ...state, request: { ...state.request, documents, open_documents: open } };
    }
    case "goto":
      return canEnter(state, a.step) ? { ...state, step: a.step } : state;
    case "reset":
      return initialWizard;
  }
}

/** Required slots that still have no uploaded file (approved and waived slots are final). */
export function missingSlots(request: ServiceRequest) {
  return (request.documents ?? []).filter((d) => d.required && !d.current_file && d.status !== "approved" && d.status !== "waived");
}
