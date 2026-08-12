import type {
  AssessmentMethod,
  EvidenceSource,
  RoadQualityAssessment,
  RoadQualityBand,
  RoadQualityBandThresholds,
} from "@/types/roadQuality";

export const DEFAULT_BAND_THRESHOLDS: RoadQualityBandThresholds = {
  good: { minScore: 70, maxScore: 100 },
  moderate: { minScore: 40, maxScore: 69 },
  poor: { minScore: 0, maxScore: 39 },
};

export type AssessmentInput = {
  segmentId: string;
  score: number | null;
  band?: RoadQualityBand;
  confidence: number;
  freshness: string;
  observationIds: string[];
  sources: EvidenceSource[];
  qualityModelVersion: string;
  method: AssessmentMethod;
};

export type AssessmentValidationResult =
  { ok: true; assessment: RoadQualityAssessment } | { ok: false; reason: string };

/**
 * Validate assessment fields. Score may be null for unknown band.
 * When score is present it must be in [0, 100].
 */
export function validateAssessment(
  input: AssessmentInput,
  thresholds: RoadQualityBandThresholds = DEFAULT_BAND_THRESHOLDS,
): AssessmentValidationResult {
  if (!input.segmentId.trim()) {
    return { ok: false, reason: "Assessment segmentId is required." };
  }

  if (!Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1) {
    return { ok: false, reason: "Assessment confidence must be between 0 and 1." };
  }

  if (!input.freshness || Number.isNaN(Date.parse(input.freshness))) {
    return { ok: false, reason: "Assessment freshness must be an ISO-8601 timestamp." };
  }

  if (!input.qualityModelVersion.trim()) {
    return { ok: false, reason: "Assessment qualityModelVersion is required." };
  }

  if (input.score !== null) {
    if (!Number.isFinite(input.score) || input.score < 0 || input.score > 100) {
      return { ok: false, reason: "Assessment score must be between 0 and 100, or null." };
    }
  }

  const band = input.band ?? bandForScore(input.score, thresholds);

  return {
    ok: true,
    assessment: {
      segmentId: input.segmentId,
      score: input.score === null ? null : Math.round(input.score),
      band,
      confidence: input.confidence,
      freshness: input.freshness,
      observationIds: [...input.observationIds],
      sources: [...input.sources],
      qualityModelVersion: input.qualityModelVersion,
      method: input.method,
    },
  };
}

export function bandForScore(
  score: number | null,
  thresholds: RoadQualityBandThresholds = DEFAULT_BAND_THRESHOLDS,
): RoadQualityBand {
  if (score === null || !Number.isFinite(score)) {
    return "unknown";
  }
  if (score >= thresholds.good.minScore) {
    return "good";
  }
  if (score >= thresholds.moderate.minScore) {
    return "moderate";
  }
  return "poor";
}

/**
 * Prototype assessment model (deterministic, simple):
 * Prefer an explicit template score/band for the segment's midpoint range;
 * otherwise mark unknown. Observation ids are linked separately by overlap.
 */
export function createPrototypeAssessment(params: {
  segmentId: string;
  score: number | null;
  band?: RoadQualityBand;
  confidence: number;
  freshness: string;
  observationIds: string[];
  sources: EvidenceSource[];
  qualityModelVersion: string;
  thresholds?: RoadQualityBandThresholds;
}): RoadQualityAssessment {
  const method: AssessmentMethod = params.score === null ? "unknown" : "prototype_template";
  const result = validateAssessment(
    {
      segmentId: params.segmentId,
      score: params.score,
      band: params.band,
      confidence: params.confidence,
      freshness: params.freshness,
      observationIds: params.observationIds,
      sources: params.sources,
      qualityModelVersion: params.qualityModelVersion,
      method,
    },
    params.thresholds,
  );

  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.assessment;
}
