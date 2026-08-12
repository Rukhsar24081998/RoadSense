import type { FusionConfig } from "@/types/evidenceFusion";
import { DEFAULT_FUSION_CONFIG } from "@/types/evidenceFusion";

/**
 * Freshness factor for evidence weight — does NOT multiply into journey score.
 * Deterministic given asOfMs and observedAtMs (no wall clock inside callers that pass asOf).
 */
export function freshnessFactor(
  observedAtMs: number,
  asOfMs: number,
  config: FusionConfig = DEFAULT_FUSION_CONFIG,
): number {
  if (!Number.isFinite(observedAtMs) || !Number.isFinite(asOfMs)) {
    return config.freshnessFactors.expired;
  }

  const ageDays = Math.max(0, (asOfMs - observedAtMs) / (1000 * 60 * 60 * 24));
  const { fresh, recent, aging } = config.freshnessWindowsDays;
  const factors = config.freshnessFactors;

  if (ageDays <= fresh) {
    return factors.fresh;
  }
  if (ageDays <= recent) {
    return factors.recent;
  }
  if (ageDays <= aging) {
    return factors.aging;
  }
  return factors.expired;
}

export function isNearExpiredFreshness(
  factor: number,
  config: FusionConfig = DEFAULT_FUSION_CONFIG,
): boolean {
  return factor <= config.freshnessFactors.expired;
}
