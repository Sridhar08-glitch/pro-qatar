import { api } from "../client";
import type { BusinessProfile, SystemStatus } from "../types";
import type { Localized } from "@/lib/i18n/config";

export function getSystemStatus(signal?: AbortSignal): Promise<SystemStatus> {
  return api<SystemStatus>("/system/status/", { anonymous: true, signal });
}

/** Shape of GET /public/business/ (contract section 12). Unset fields are null and listed in `missing`. */
export interface WireBusiness {
  legal_name?: { en: string | null; ar: string | null };
  trade_name?: { en: string | null; ar: string | null };
  address?: { en: string | null; ar: string | null };
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  opening_hours?: { days_en: string; days_ar: string; from: string; to: string }[] | string | null;
  bank?: { bank_name: string | null; account_name: string | null; iban: string | null; reference_rules?: { en: string | null; ar: string | null } } | null;
  configured?: boolean;
}

function loc(v: { en: string | null; ar: string | null } | undefined | null): Localized | null {
  if (!v || (!v.en && !v.ar)) return null;
  return { en: v.en ?? v.ar ?? "", ar: v.ar ?? v.en ?? "" };
}

export function fromWireBusiness(w: WireBusiness): BusinessProfile {
  const hours = Array.isArray(w.opening_hours) ? w.opening_hours.map((h) => ({ days: { en: h.days_en, ar: h.days_ar }, from: h.from, to: h.to })) : null;
  const bank = w.bank && w.bank.bank_name && w.bank.iban ? { bank: w.bank.bank_name, account_name: w.bank.account_name ?? "", iban: w.bank.iban, reference_rules: loc(w.bank.reference_rules) } : null;
  return { configured: !!w.configured, name: loc(w.trade_name) ?? loc(w.legal_name), phone: w.phone ?? null, whatsapp: w.whatsapp ?? null, email: w.email ?? null, address: loc(w.address), opening_hours: hours && hours.length ? hours : null, bank_details: bank };
}

export async function getBusinessProfile(signal?: AbortSignal): Promise<BusinessProfile> {
  return fromWireBusiness(await api<WireBusiness>("/public/business/", { signal }));
}
