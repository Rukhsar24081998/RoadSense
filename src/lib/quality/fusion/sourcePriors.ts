import type { EvidenceSourceKind } from "@/types/roadQuality";
import {
  DEFAULT_FUSION_CONFIG,
  DEFAULT_SOURCE_TRUST_PRIORS,
  FUSION_MODEL_VERSION,
  type FusionConfig,
} from "@/types/evidenceFusion";

/**
 * Centralized, versioned source-trust priors for evidence fusion.
 * prototype ≪ sensor < community < vision < dataset
 */
export function getSourcePrior(
  sourceKind: EvidenceSourceKind,
  config: FusionConfig = DEFAULT_FUSION_CONFIG,
): number {
  return config.sourcePriors[sourceKind] ?? DEFAULT_SOURCE_TRUST_PRIORS[sourceKind] ?? 0;
}

export function createFusionConfig(overrides: Partial<FusionConfig> = {}): FusionConfig {
  return {
    ...DEFAULT_FUSION_CONFIG,
    ...overrides,
    sourcePriors: {
      ...DEFAULT_FUSION_CONFIG.sourcePriors,
      ...(overrides.sourcePriors ?? {}),
    },
    freshnessWindowsDays: {
      ...DEFAULT_FUSION_CONFIG.freshnessWindowsDays,
      ...(overrides.freshnessWindowsDays ?? {}),
    },
    freshnessFactors: {
      ...DEFAULT_FUSION_CONFIG.freshnessFactors,
      ...(overrides.freshnessFactors ?? {}),
    },
  };
}

export { DEFAULT_SOURCE_TRUST_PRIORS, FUSION_MODEL_VERSION, DEFAULT_FUSION_CONFIG };
