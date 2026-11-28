import { api } from "../client";
import { results } from "../mappers";
import type { CreateRequestInput, FamilyMember, Invoice, Page, PayInvoiceInput, PaymentMethodsInfo, PaymentResult, ServiceRequest, TrackResult, Wallet } from "../types";

export function listRequests(params: { status?: string; q?: string; open?: number } = {}, signal?: AbortSignal): Promise<ServiceRequest[]> {
  return api<Page<ServiceRequest> | ServiceRequest[]>("/requests/", { query: params, signal }).then(results);
}
export function getRequest(ref: string, signal?: AbortSignal): Promise<ServiceRequest> {
  return api<ServiceRequest>(`/requests/${encodeURIComponent(ref)}/`, { signal });
}
export function createRequest(input: CreateRequestInput): Promise<ServiceRequest> {
  return api<ServiceRequest>("/requests/", { method: "POST", body: input });
}
export function getInvoice(number: string, signal?: AbortSignal): Promise<Invoice> {
  return api<Invoice>(`/invoices/${encodeURIComponent(number)}/`, { signal });
}
/** Wallet and card are JSON; bank transfer is multipart with the `proof` file. The same idempotency key never charges twice. */
export function payInvoice(number: string, input: PayInvoiceInput): Promise<PaymentResult> {
  const path = `/invoices/${encodeURIComponent(number)}/pay/`;
  if (input.method === "bank_transfer" || input.method === "fawran") {
    const form = new FormData();
    form.append("method", input.method);
    form.append("idempotency_key", input.idempotency_key);
    if (input.reference) form.append("reference", input.reference);
    if (input.proof) form.append("proof", input.proof);
    return api<PaymentResult>(path, { method: "POST", form });
  }
  return api<PaymentResult>(path, { method: "POST", body: { method: input.method, idempotency_key: input.idempotency_key } });
}
export function getPaymentMethods(amountMinor?: number, signal?: AbortSignal): Promise<PaymentMethodsInfo> {
  return api<PaymentMethodsInfo>("/integrations/payment-methods/", { query: { amount_minor: amountMinor }, signal });
}
export function getWallet(signal?: AbortSignal): Promise<Wallet> {
  return api<Wallet>("/wallet/", { signal });
}
export function listFamily(signal?: AbortSignal): Promise<FamilyMember[]> {
  return api<Page<FamilyMember> | FamilyMember[]>("/individual/family/", { signal }).then(results);
}
export function trackRequest(reference: string, contact: string): Promise<TrackResult> {
  return api<TrackResult>("/public/track/", { method: "POST", body: { reference, contact }, anonymous: true });
}
