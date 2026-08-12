import { freshnessFactor, isNearExpiredFreshness } from "@/lib/quality/fusion/freshness";
import { getSourcePrior } from "@/lib/quality/fusion/sourcePriors";
import type { FusionConfig, IndependentEvidenceGroup } from "@/types/evidenceFusion";
import { DEFAULT_FUSION_CONFIG } from "@/types/evidenceFusion";

export type WeightedEvidenceUnit = {
  group: IndependentEvidenceGroup;
  sourcePrior: number;
  observationTrust: number;
  freshness: number;
  spatialShare: number;
  corroboration: number;
  /** Bounded contribution w ∈ [0, maxObservationContribution]. */
  weight: number;
  nearExpired: boolean;
};

/**
 * w = prior × observation.trust × freshnessFactor × spatialShare × (1 + small corroboration)
 * capped at maxObservationContribution.
 *
 * Documents the three-factor model: source trust + observation confidence + freshness.
 */
export function weightEvidenceUnits(
  groups: IndependentEvidenceGroup[],
  asOfMs: number,
  config: FusionConfig = DEFAULT_FUSION_CONFIG,
): WeightedEvidenceUnit[] {
  return groups.map((group) => {
    const sourcePrior = getSourcePrior(group.sourceKind, config);
    const observationTrust = group.trust;
    const freshness = freshnessFactor(group.observedAtMs, asOfMs, config);
    const spatialShare = Math.min(1, Math.max(0, group.spatialShare));
    const corroboration = group.memberCount > 1 ? 1 + config.withinGroupCorroborationBonus : 1;

    const raw = sourcePrior * observationTrust * freshness * spatialShare * corroboration;
    const weight = Math.min(config.maxObservationContribution, Math.max(0, raw));

    return {
      group,
      sourcePrior,
      observationTrust,
      freshness,
      spatialShare,
      corroboration,
      weight,
      nearExpired: isNearExpiredFreshness(freshness, config),
    };
  });
}

/**
 * Soft-OR evidence strength: 1 − Π(1 − wᵢ), result in [0, 1].
 */
export function softOrStrength(weights: number[]): number {
  let product = 1;
  for (const weight of weights) {
    const w = Math.min(1, Math.max(0, weight));
    product *= 1 - w;
  }
  const strength = 1 - product;
  return Math.min(1, Math.max(0, strength));
}

export function countIndependentJourneys(units: WeightedEvidenceUnit[]): number {
  return new Set(units.map((unit) => unit.group.journeyKey)).size;
}
