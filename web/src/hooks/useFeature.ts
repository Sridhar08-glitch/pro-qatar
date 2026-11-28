import { isFeatureEnabled, type FeatureFlag } from "@/lib/features";

/** Reads a simulated-feature flag (env based, compile-time inlined). */
export function useFeature(flag: FeatureFlag): boolean {
  return isFeatureEnabled(flag);
}
