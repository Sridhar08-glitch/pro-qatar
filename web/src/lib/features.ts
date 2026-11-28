/** Feature flags for simulated features: NEXT_PUBLIC_FEATURES="ocr,whatsapp,esign". */
export type FeatureFlag = "ocr" | "whatsapp" | "card-gateway" | "esign";
export function enabledFeatures(raw: string | undefined = process.env.NEXT_PUBLIC_FEATURES): ReadonlySet<string> {
  return new Set((raw ?? "").split(",").map((x) => x.trim()).filter(Boolean));
}
export function isFeatureEnabled(flag: FeatureFlag, raw?: string): boolean {
  return enabledFeatures(raw).has(flag);
}
