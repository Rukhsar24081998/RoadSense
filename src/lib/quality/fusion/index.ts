export {
  getSourcePrior,
  createFusionConfig,
  DEFAULT_SOURCE_TRUST_PRIORS,
  FUSION_MODEL_VERSION,
  DEFAULT_FUSION_CONFIG,
} from "@/lib/quality/fusion/sourcePriors";
export { freshnessFactor, isNearExpiredFreshness } from "@/lib/quality/fusion/freshness";
export {
  normalizeObservationsForSegment,
  polarityForKind,
  extractIndependenceIds,
} from "@/lib/quality/fusion/normalizeObservations";
export { groupIndependentEvidence } from "@/lib/quality/fusion/groupIndependentEvidence";
export {
  weightEvidenceUnits,
  softOrStrength,
  countIndependentJourneys,
} from "@/lib/quality/fusion/weightEvidence";
export { fuseSegmentAssessment } from "@/lib/quality/fusion/fuseSegmentAssessment";
export { fuseRouteAssessments } from "@/lib/quality/fusion/fuseRouteAssessments";
